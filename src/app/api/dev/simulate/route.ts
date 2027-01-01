import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { bankAccounts } from "@/db/schema";
import { requireApiOwnerAuth } from "@/lib/auth";
import { EnvConfigurationError, getAppConfig } from "@/lib/env";
import { ingestEmailWebhook } from "@/lib/ingestion/ingest-service";
import type { RawEmailWebhook } from "@/lib/ingestion/types";
import { formatVnDateTime } from "@/lib/timezone";

const simulateRequestSchema = z
  .object({
    preset: z
      .enum([
        "random_in",
        "random_out",
        "custom",
        "bilingual_html",
        "duplicate_test",
      ])
      .default("random_in"),
    direction: z.enum(["in", "out"]).optional(),
    amountVnd: z.union([z.number(), z.string()]).optional(),
    accountNumber: z.string().trim().min(4).optional(),
    senderName: z.string().trim().optional(),
    description: z.string().trim().optional(),
    messageId: z.string().trim().optional(),
  })
  .optional();

const INCOMING_SAMPLES = [
  {
    amount: 1_250_000n,
    content:
      "MBVCB.691283741.091822.NGUYEN VAN MINH chuyen tien hang dot moi.CT tu 0123456789 NGUYEN VAN MINH toi 19876543",
  },
  {
    amount: 680_000n,
    content: "IBFT TRAN THI LAN thanh toan don hang 208 - FT26199881234",
  },
  {
    amount: 2_450_000n,
    content: "GD QR NAPAS 247 882716 LE HOANG NAM ck tien coc don hang",
  },
  {
    amount: 320_000n,
    content: "CHUYEN TIEN QUA ACB ONE - PHAM QUOC BAO tra no tien an trua",
  },
];

const OUTGOING_SAMPLES = [
  {
    amount: 89_000n,
    content: "GD QR NAPAS 247 FT26227199812 HIGHLANDS COFFEE",
  },
  {
    amount: 165_000n,
    content: "Thanh toan dich vu GrabFood GD 772910",
  },
  {
    amount: 3_200_000n,
    content: "ACB ONE CK 992817 KHO SI HOANG GIA thanh toan nhap hang",
  },
  {
    amount: 450_000n,
    content: "Thanh toan hoa don SHOPEE don hang dien tu",
  },
];

let lastSimulatedPayload: RawEmailWebhook | null = null;

function formatCommaNumber(value: bigint): string {
  const neg = value < 0n;
  const abs = neg ? -value : value;
  return `${neg ? "-" : ""}${abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

export async function POST(request: Request) {
  const authError = await requireApiOwnerAuth();
  if (authError) return authError;

  const { enableDevSimulator } = getAppConfig();
  if (!enableDevSimulator) {
    return NextResponse.json(
      {
        success: false,
        error:
          "Dev Webhook Simulator đang tắt (NEXT_PUBLIC_ENABLE_DEV_SIMULATOR != true).",
      },
      { status: 403 }
    );
  }

  try {
    const rawBody = await request.json().catch(() => ({}));
    const parsed = simulateRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Tham số mô phỏng không hợp lệ.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const opts = parsed.data ?? { preset: "random_in" as const };

    if (opts.preset === "duplicate_test" && lastSimulatedPayload) {
      const replayResult = await ingestEmailWebhook(lastSimulatedPayload, {
        sourceOverride: "dev_simulator",
      });
      return NextResponse.json({
        ...replayResult,
        simulatedPayload: lastSimulatedPayload,
      });
    }

    const db = getDb();
    const existingAcb = await db
      .select()
      .from(bankAccounts)
      .where(eq(bankAccounts.bankCode, "ACB"))
      .orderBy(desc(bankAccounts.createdAt))
      .limit(1);

    const accountNumber =
      opts.accountNumber || existingAcb[0]?.accountNumber || "19876543";
    const currentBalance = existingAcb[0]?.currentBalanceVnd ?? 50_000_000n;

    const now = new Date();
    const vnTimestamp = formatVnDateTime(now, "HH:mm:ss dd/MM/yyyy");

    let direction: "in" | "out" =
      opts.direction ?? (opts.preset === "random_out" ? "out" : "in");
    let amount: bigint;
    let content: string;

    if (opts.preset === "custom" && opts.amountVnd) {
      amount = BigInt(
        String(opts.amountVnd).replace(/[^0-9]/g, "") || "500000"
      );
      const senderPart = opts.senderName?.trim()
        ? `${opts.senderName.trim().toUpperCase()} `
        : "";
      content =
        `${senderPart}${opts.description?.trim() || "chuyen tien mua hang"}`.trim();
    } else if (direction === "out") {
      const sample =
        OUTGOING_SAMPLES[Math.floor(Math.random() * OUTGOING_SAMPLES.length)];
      amount = sample.amount;
      content = sample.content;
    } else {
      direction = "in";
      const sample =
        INCOMING_SAMPLES[Math.floor(Math.random() * INCOMING_SAMPLES.length)];
      amount = sample.amount;
      content = sample.content;
    }

    const balanceAfter =
      direction === "in" ? currentBalance + amount : currentBalance - amount;

    const msgId =
      opts.messageId ||
      `sim-acb-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`;

    let payload: RawEmailWebhook;

    if (opts.preset === "bilingual_html") {
      payload = {
        messageId: msgId,
        from: "ACB MailAlert <mailalert@acb.com.vn>",
        subject: "ACB - Thong bao giao dich / Transaction Alert",
        receivedAt: now.toISOString(),
        textBody: null,
        htmlBody: `
          <div>
            <p>Kính gửi Quý khách / Dear Customer,</p>
            <table>
              <tr><td>Tài khoản / Account</td><td>${accountNumber}</td></tr>
              <tr><td>Loại giao dịch / Transaction type</td><td>${
                direction === "in" ? "Ghi có / Credit" : "Ghi nợ / Debit"
              }</td></tr>
              <tr><td>Số tiền / Amount</td><td>${
                direction === "in" ? "+" : "-"
              }${formatCommaNumber(amount)}.00 VND</td></tr>
              <tr><td>Thời gian / Date time</td><td>${formatVnDateTime(
                now,
                "dd/MM/yyyy HH:mm:ss"
              )}</td></tr>
              <tr><td>Số dư khả dụng / Available balance</td><td>${formatCommaNumber(
                balanceAfter
              )}.00 VND</td></tr>
              <tr><td>Nội dung / Description</td><td>${content}</td></tr>
            </table>
          </div>
        `,
      };
    } else {
      const actionVerb = direction === "in" ? "vua ghi co +" : "vua ghi no -";
      payload = {
        messageId: msgId,
        from: "mailalert@acb.com.vn",
        subject: "ACB - Thong bao giao dich / Transaction Alert",
        receivedAt: now.toISOString(),
        textBody: `ACB thong bao tai khoan ${accountNumber} ${actionVerb}${formatCommaNumber(
          amount
        )} VND luc ${vnTimestamp}. So du kha dung: ${formatCommaNumber(
          balanceAfter
        )} VND. Noi dung: ${content}.`,
        htmlBody: null,
      };
    }

    lastSimulatedPayload = payload;

    const result = await ingestEmailWebhook(payload, {
      sourceOverride: "dev_simulator",
    });

    return NextResponse.json({
      ...result,
      simulatedPayload: payload,
    });
  } catch (err) {
    if (err instanceof EnvConfigurationError) {
      return NextResponse.json(
        {
          success: false,
          error: err.message,
          missingVars: err.missingVars,
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "Lỗi khi mô phỏng email biến động ACB ONE.",
      },
      { status: 500 }
    );
  }
}
