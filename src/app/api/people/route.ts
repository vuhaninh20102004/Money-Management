import { eq, ilike, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { counterparties, transactions } from "@/db/schema";
import {
  getCounterpartyStats,
  getFilterMetadata,
} from "@/lib/analytics/queries";
import { requireApiOwnerAuth } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/env";
import { normalizeCounterpartyKey } from "@/lib/ingestion/vn-content-parser";
import { getVnPresetRange, type DatePreset } from "@/lib/timezone";

const upsertAliasSchema = z.object({
  counterpartyId: z.string().uuid().nullable().optional(),
  rawName: z.string().trim().min(1),
  displayName: z.string().trim().min(1).max(120),
  notes: z.string().max(500).nullable().optional(),
  defaultCategoryId: z.string().uuid().nullable().optional(),
});

export async function GET(request: Request) {
  const authError = await requireApiOwnerAuth();
  if (authError) return authError;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      dbConfigured: false,
      items: [],
      categories: [],
    });
  }

  const { searchParams } = new URL(request.url);
  const preset = searchParams.get("preset") as DatePreset | "all" | null;
  let dateFrom: string | null = searchParams.get("dateFrom");
  let dateTo: string | null = searchParams.get("dateTo");

  if (!dateFrom && !dateTo && preset && preset !== "all") {
    const r = getVnPresetRange(preset);
    dateFrom = r.dateFrom;
    dateTo = r.dateTo;
  }

  const dirParam = searchParams.get("direction");
  const direction =
    dirParam === "in" || dirParam === "out" ? dirParam : "all";
  const query = searchParams.get("query");

  const [items, meta] = await Promise.all([
    getCounterpartyStats({
      dateFrom,
      dateTo,
      direction,
      counterpartyQuery: query,
      limit: 100,
    }),
    getFilterMetadata(),
  ]);

  return NextResponse.json({
    dbConfigured: true,
    items,
    categories: meta.categories,
  });
}

export async function POST(request: Request) {
  const authError = await requireApiOwnerAuth();
  if (authError) return authError;

  try {
    const rawBody = await request.json();
    const parsed = upsertAliasSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dữ liệu danh bạ không hợp lệ.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const db = getDb();
    const { counterpartyId, rawName, displayName, notes, defaultCategoryId } =
      parsed.data;
    const normKey = normalizeCounterpartyKey(rawName);

    let savedId = counterpartyId ?? null;

    if (savedId) {
      await db
        .update(counterparties)
        .set({
          displayName,
          notes: notes ?? null,
          defaultCategoryId: defaultCategoryId ?? null,
        })
        .where(eq(counterparties.id, savedId));
    } else {
      const [upserted] = await db
        .insert(counterparties)
        .values({
          displayName,
          normalizedKey: normKey || displayName.toUpperCase(),
          notes: notes ?? null,
          defaultCategoryId: defaultCategoryId ?? null,
        })
        .onConflictDoUpdate({
          target: counterparties.normalizedKey,
          set: {
            displayName,
            notes: notes ?? null,
            defaultCategoryId: defaultCategoryId ?? null,
          },
        })
        .returning();
      savedId = upserted?.id ?? null;
    }

    // Backfill all transactions matching rawName or normKey
    if (savedId && normKey) {
      await db
        .update(transactions)
        .set({
          counterpartyId: savedId,
          ...(defaultCategoryId ? { categoryId: defaultCategoryId } : {}),
        })
        .where(
          or(
            eq(transactions.counterpartyRaw, rawName),
            ilike(transactions.counterpartyRaw, normKey)
          )
        );
    }

    return NextResponse.json({
      success: true,
      counterpartyId: savedId,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Lỗi khi lưu thông tin đối tác.",
      },
      { status: 500 }
    );
  }
}
