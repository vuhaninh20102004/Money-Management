import { createGoogle } from "@ai-sdk/google";
import { generateText, Output } from "ai";
import { z } from "zod";
import { getAiEnv, isAiConfigured } from "@/lib/env";
import { htmlToReadableText } from "@/lib/ingestion/email-parsers/acb-parser";
import type { ParsedBankEmail, RawEmailWebhook } from "@/lib/ingestion/types";
import { absBigInt, tryParseVndToBigInt } from "@/lib/money";
import { parseVnBankDateTime } from "@/lib/timezone";

const aiEmailFallbackSchema = z.object({
  isTransactionAlert: z
    .boolean()
    .describe(
      "True chỉ khi email thực sự là thông báo biến động số dư tiền vào hoặc tiền ra (không phải OTP, quảng cáo, đăng nhập)."
    ),
  bankCode: z
    .string()
    .describe("Mã ngân hàng viết hoa ngắn gọn, ví dụ: ACB, VCB, TCB, MB, VPB, TPB"),
  bankName: z.string().describe("Tên hiển thị ngân hàng, ví dụ: ACB ONE"),
  accountNumber: z
    .string()
    .describe("Số tài khoản xuất hiện trong email, hoặc UNKNOWN nếu không có"),
  direction: z
    .enum(["in", "out"])
    .describe("in nếu ghi có / tiền vào (+), out nếu ghi nợ / tiền ra (-)"),
  amountVndInteger: z
    .string()
    .describe(
      "Số tiền giao dịch theo đơn vị đồng chẵn VND chỉ gồm chữ số nguyên dương (VD: '500000'), không lấy phần thập phân .00"
    ),
  balanceAfterVndInteger: z
    .string()
    .nullable()
    .describe("Số dư khả dụng sau giao dịch dạng chuỗi số nguyên VND, hoặc null"),
  occurredAtText: z
    .string()
    .nullable()
    .describe("Chuỗi thời gian giao dịch trích nguyên văn từ email, hoặc null"),
  rawContent: z
    .string()
    .describe("Nội dung / diễn giải chuyển khoản trích từ email"),
  referenceCode: z
    .string()
    .nullable()
    .describe("Mã tham chiếu giao dịch nếu có, hoặc null"),
});

const aiMetadataEnrichmentSchema = z.object({
  counterpartyName: z
    .string()
    .nullable()
    .describe("Tên người gửi / người nhận / thương hiệu sạch, hoặc null nếu không rõ"),
  cleanContent: z
    .string()
    .describe("Nội dung giao dịch ngắn gọn đã bỏ các mã hệ thống ngân hàng"),
  categorySlug: z
    .string()
    .nullable()
    .describe("Slug danh mục phù hợp nhất từ danh sách cho sẵn"),
  isInternalTransfer: z
    .boolean()
    .describe("True nếu nội dung cho thấy tự chuyển tiền giữa các tài khoản cá nhân"),
});

/**
 * Tier-2 AI Fallback Parser for unexpected bank email template changes.
 * Wrapped in strict try/catch so missing API keys, quota errors, or timeouts never crash ingestion.
 */
export async function parseFallbackBankEmailWithAi(
  payload: RawEmailWebhook
): Promise<ParsedBankEmail | null> {
  if (!isAiConfigured()) {
    return null;
  }

  try {
    const { GOOGLE_GENERATIVE_AI_API_KEY, AI_MODEL_ID } = getAiEnv();
    const google = createGoogle({ apiKey: GOOGLE_GENERATIVE_AI_API_KEY });

    const bodyText =
      payload.textBody?.trim() ||
      (payload.htmlBody ? htmlToReadableText(payload.htmlBody) : "");

    if (!bodyText) return null;

    const { output } = await generateText({
      model: google(AI_MODEL_ID),
      output: Output.object({
        name: "BankEmailExtraction",
        description:
          "Trích xuất dữ liệu biến động số dư ngân hàng Việt Nam từ email thông báo.",
        schema: aiEmailFallbackSchema,
      }),
      abortSignal: AbortSignal.timeout(8000),
      prompt: [
        "Bạn là bộ bóc tách email biến động số dư ngân hàng Việt Nam chính xác tuyệt đối.",
        `From: ${payload.from}`,
        `Subject: ${payload.subject ?? ""}`,
        `ReceivedAt: ${payload.receivedAt ?? ""}`,
        "Body:",
        bodyText.slice(0, 4000),
      ].join("\n"),
    });

    if (!output.isTransactionAlert) {
      return null;
    }

    const parsedAmount = tryParseVndToBigInt(output.amountVndInteger);
    if (!parsedAmount || parsedAmount <= 0n) {
      return null;
    }

    const parsedBalance = output.balanceAfterVndInteger
      ? tryParseVndToBigInt(output.balanceAfterVndInteger)
      : null;

    const occurredAt =
      (output.occurredAtText ? parseVnBankDateTime(output.occurredAtText) : null) ??
      (payload.receivedAt ? parseVnBankDateTime(payload.receivedAt) : null) ??
      new Date();

    return {
      bankCode: output.bankCode.trim().toUpperCase() || "UNKNOWN",
      bankName: output.bankName.trim() || output.bankCode.trim().toUpperCase(),
      accountNumber: output.accountNumber.trim() || "UNKNOWN",
      direction: output.direction,
      amountVnd: absBigInt(parsedAmount),
      balanceAfterVnd: parsedBalance,
      occurredAt,
      rawContent: output.rawContent.trim() || "Giao dịch ngân hàng",
      referenceCode: output.referenceCode?.trim() || null,
    };
  } catch (err) {
    console.warn("[AI Enricher] Fallback email parse skipped due to error:", err);
    return null;
  }
}

export async function enrichTransactionMetadataWithAi(params: {
  rawContent: string;
  direction: "in" | "out";
  availableCategories: Array<{ slug: string; name: string; direction: string }>;
}): Promise<{
  counterpartyName: string | null;
  cleanContent: string;
  categorySlug: string | null;
  isInternalTransfer: boolean;
} | null> {
  if (!isAiConfigured()) {
    return null;
  }

  try {
    const { GOOGLE_GENERATIVE_AI_API_KEY, AI_MODEL_ID } = getAiEnv();
    const google = createGoogle({ apiKey: GOOGLE_GENERATIVE_AI_API_KEY });

    const categoryList = params.availableCategories
      .filter((c) => c.direction === "both" || c.direction === params.direction)
      .map((c) => `- ${c.slug}: ${c.name}`)
      .join("\n");

    const { output } = await generateText({
      model: google(AI_MODEL_ID),
      output: Output.object({
        name: "TransactionMetadataEnrichment",
        schema: aiMetadataEnrichmentSchema,
      }),
      abortSignal: AbortSignal.timeout(5000),
      prompt: [
        "Phân tích nội dung giao dịch chuyển khoản ngân hàng Việt Nam dưới đây:",
        `Loại giao dịch: ${params.direction === "in" ? "Tiền vào (+)" : "Tiền ra (-)"}`,
        `Nội dung gốc: "${params.rawContent}"`,
        "Danh mục hợp lệ (chỉ chọn slug trong danh sách này):",
        categoryList,
      ].join("\n"),
    });

    const validSlugs = new Set(params.availableCategories.map((c) => c.slug));
    return {
      counterpartyName: output.counterpartyName?.trim() || null,
      cleanContent: output.cleanContent.trim() || params.rawContent,
      categorySlug:
        output.categorySlug && validSlugs.has(output.categorySlug)
          ? output.categorySlug
          : null,
      isInternalTransfer: output.isInternalTransfer,
    };
  } catch {
    return null;
  }
}
