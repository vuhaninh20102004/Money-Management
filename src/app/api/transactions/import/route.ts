import { inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { transactions } from "@/db/schema";
import { requireApiOwnerAuth } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/env";
import {
  importCsvTransactionsBatch,
  normalizeCsvRows,
} from "@/lib/ingestion/csv-importer";
import { formatVnd } from "@/lib/money";

const csvImportSchema = z.object({
  mode: z.enum(["preview", "commit"]).default("preview"),
  bankCode: z.string().trim().min(2).default("ACB"),
  bankName: z.string().trim().min(2).default("ACB ONE"),
  accountNumber: z.string().trim().min(3).default("19876543"),
  rows: z
    .array(
      z.object({
        occurredAt: z.string(),
        amount: z.union([z.string(), z.number()]).nullable().optional(),
        creditAmount: z.union([z.string(), z.number()]).nullable().optional(),
        debitAmount: z.union([z.string(), z.number()]).nullable().optional(),
        direction: z.string().nullable().optional(),
        content: z.string().default(""),
        referenceCode: z.string().nullable().optional(),
        balanceAfter: z.union([z.string(), z.number()]).nullable().optional(),
      })
    )
    .min(1, "File sao kê không có dòng dữ liệu nào")
    .max(2000, "Tối đa 2.000 dòng mỗi lần import"),
});

export async function POST(request: Request) {
  const authError = await requireApiOwnerAuth();
  if (authError) return authError;

  try {
    const rawBody = await request.json();
    const parsed = csvImportSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Dữ liệu CSV gửi lên không hợp lệ.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const { mode, bankCode, bankName, accountNumber, rows } = parsed.data;

    if (mode === "preview") {
      const normalized = normalizeCsvRows({
        bankCode,
        bankName,
        accountNumber,
        rows,
      });

      const validItems = normalized.filter((r) => r.valid && r.normalized);
      const keys = validItems.map((r) => r.normalized!.idempotencyKey);

      // Detect duplicates both WITHIN the uploaded file and AGAINST existing DB rows
      const existingDbKeys = new Set<string>();
      if (isDatabaseConfigured() && keys.length > 0) {
        const db = getDb();
        const existingRows = await db
          .select({ key: transactions.idempotencyKey })
          .from(transactions)
          .where(inArray(transactions.idempotencyKey, keys));
        for (const r of existingRows) {
          existingDbKeys.add(r.key);
        }
      }

      const seenInBatch = new Set<string>();
      let newCount = 0;
      let duplicateCount = 0;

      const previewRows = normalized.slice(0, 50).map((item) => {
        if (!item.valid || !item.normalized) {
          return {
            rowIndex: item.rowIndex,
            status: "invalid" as const,
            error: item.error,
          };
        }
        const key = item.normalized.idempotencyKey;
        const isDup = existingDbKeys.has(key) || seenInBatch.has(key);
        seenInBatch.add(key);

        return {
          rowIndex: item.rowIndex,
          status: isDup ? ("duplicate" as const) : ("new" as const),
          occurredAt: item.normalized.occurredAt.toISOString(),
          direction: item.normalized.direction,
          amountFormatted: formatVnd(item.normalized.amountVnd, {
            direction: item.normalized.direction,
            showSign: true,
          }),
          rawContent: item.normalized.rawContent,
          referenceCode: item.normalized.referenceCode,
        };
      });

      // Count across ALL rows (not just first 50 preview)
      const seenAll = new Set<string>();
      for (const item of validItems) {
        const key = item.normalized!.idempotencyKey;
        if (existingDbKeys.has(key) || seenAll.has(key)) {
          duplicateCount++;
        } else {
          newCount++;
        }
        seenAll.add(key);
      }

      return NextResponse.json({
        mode: "preview",
        totalRows: rows.length,
        newCount,
        duplicateCount,
        invalidCount: normalized.length - validItems.length,
        previewRows,
      });
    }

    // Commit mode
    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        {
          error:
            "Chưa cấu hình DATABASE_URL trong .env.local nên chưa thể ghi sao kê vào DB.",
        },
        { status: 503 }
      );
    }

    const result = await importCsvTransactionsBatch({
      bankCode,
      bankName,
      accountNumber,
      rows,
    });

    return NextResponse.json({
      mode: "commit",
      success: true,
      ...result,
    });
  } catch (err) {
    console.error("[POST /api/transactions/import] Error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Lỗi khi xử lý file sao kê CSV.",
      },
      { status: 500 }
    );
  }
}
