import { z } from "zod";

export const rawEmailWebhookSchema = z
  .object({
    messageId: z.string().trim().min(1).nullable().optional(),
    from: z.string().trim().min(3, "Thiếu địa chỉ người gửi (from)"),
    subject: z.string().nullable().optional(),
    receivedAt: z.string().nullable().optional(),
    textBody: z.string().nullable().optional(),
    htmlBody: z.string().nullable().optional(),
  })
  .refine(
    (data) =>
      Boolean(
        (data.textBody && data.textBody.trim().length > 0) ||
          (data.htmlBody && data.htmlBody.trim().length > 0)
      ),
    {
      message: "Payload email phải có ít nhất textBody hoặc htmlBody không rỗng",
      path: ["textBody"],
    }
  );

export type RawEmailWebhook = z.infer<typeof rawEmailWebhookSchema>;

export interface ParsedBankEmail {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  direction: "in" | "out";
  amountVnd: bigint;
  balanceAfterVnd: bigint | null;
  occurredAt: Date;
  rawContent: string;
  referenceCode: string | null;
}

export interface EmailBankParser {
  bankCode: string;
  bankName: string;
  canHandle(payload: RawEmailWebhook): boolean;
  parse(payload: RawEmailWebhook): ParsedBankEmail | null;
}

export type IngestionSource =
  | "email_webhook"
  | "csv_import"
  | "manual"
  | "dev_simulator"
  | "sepay";

export interface NormalizedTransactionInput {
  idempotencyKey: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  direction: "in" | "out";
  amountVnd: bigint;
  balanceAfterVnd?: bigint | null;
  occurredAt: Date;
  rawContent: string;
  cleanContent?: string | null;
  counterpartyRaw?: string | null;
  categorySlugHint?: string | null;
  isInternalTransferHint?: boolean;
  referenceCode?: string | null;
  externalId?: string | null;
  source: IngestionSource;
  rawPayload?: Record<string, unknown> | null;
  usedAiFallback?: boolean;
}

export interface IngestResult {
  success: boolean;
  duplicate: boolean;
  bank: string;
  transactionId: string | null;
  usedAiFallback?: boolean;
  ignoredReason?: string;
}
