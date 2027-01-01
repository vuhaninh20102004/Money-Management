import type {
  IngestionStore,
  ingestNormalizedTransaction as IngestFnType,
} from "@/lib/ingestion/ingest-service";
import { ingestNormalizedTransaction } from "@/lib/ingestion/ingest-service";
import type { NormalizedTransactionInput } from "@/lib/ingestion/types";
import { absBigInt, tryParseVndToBigInt } from "@/lib/money";
import { sha256Hex } from "@/lib/security";
import { parseVnBankDateTime } from "@/lib/timezone";

export interface RawCsvRowInput {
  occurredAt: string;
  amount?: string | number | null;
  creditAmount?: string | number | null;
  debitAmount?: string | number | null;
  direction?: string | null;
  content: string;
  referenceCode?: string | null;
  balanceAfter?: string | number | null;
}

export interface NormalizedCsvRowResult {
  rowIndex: number;
  valid: boolean;
  error?: string;
  normalized?: NormalizedTransactionInput;
}

/**
 * Deterministic CSV idempotency key per Section 5 Data Integrity Rule #1:
 * `csv:{sha256(accountNumber + occurredAtISO + direction + amount + referenceCodeOrContent)}`
 */
export function buildCsvIdempotencyKey(params: {
  accountNumber: string;
  occurredAt: Date;
  direction: "in" | "out";
  amountVnd: bigint;
  referenceCode?: string | null;
  rawContent: string;
}): string {
  const refOrContent = (params.referenceCode?.trim() || params.rawContent.trim())
    .toLowerCase()
    .replace(/\s+/g, " ");

  const composite = [
    params.accountNumber.trim(),
    params.occurredAt.toISOString(),
    params.direction,
    params.amountVnd.toString(),
    refOrContent,
  ].join("|");

  return `csv:${sha256Hex(composite)}`;
}

export function normalizeCsvRows(params: {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  rows: RawCsvRowInput[];
}): NormalizedCsvRowResult[] {
  return params.rows.map((row, idx) => {
    const parsedDate = parseVnBankDateTime(String(row.occurredAt ?? ""));
    if (!parsedDate) {
      return {
        rowIndex: idx + 1,
        valid: false,
        error: `Dòng ${idx + 1}: Ngày giao dịch không hợp lệ ("${row.occurredAt}")`,
      };
    }

    let direction: "in" | "out" = "in";
    let amountVnd: bigint | null = null;

    // Support split Credit / Debit columns (typical ACB / VCB CSV statements)
    const creditBig = tryParseVndToBigInt(row.creditAmount);
    const debitBig = tryParseVndToBigInt(row.debitAmount);

    if (creditBig && absBigInt(creditBig) > 0n) {
      direction = "in";
      amountVnd = absBigInt(creditBig);
    } else if (debitBig && absBigInt(debitBig) > 0n) {
      direction = "out";
      amountVnd = absBigInt(debitBig);
    } else {
      const singleAmount = tryParseVndToBigInt(row.amount);
      if (singleAmount && singleAmount !== 0n) {
        const dirRaw = (row.direction ?? "").trim().toLowerCase();
        if (
          singleAmount < 0n ||
          dirRaw === "out" ||
          dirRaw.includes("no") ||
          dirRaw.includes("nợ") ||
          dirRaw.includes("debit") ||
          dirRaw.includes("ra") ||
          dirRaw.includes("chi") ||
          dirRaw === "-"
        ) {
          direction = "out";
        } else {
          direction = "in";
        }
        amountVnd = absBigInt(singleAmount);
      }
    }

    if (!amountVnd || amountVnd <= 0n) {
      return {
        rowIndex: idx + 1,
        valid: false,
        error: `Dòng ${idx + 1}: Số tiền bằng 0 hoặc không đọc được`,
      };
    }

    const rawContent = (row.content ?? "").trim() || "Giao dịch sao kê CSV";
    const referenceCode = row.referenceCode?.trim() || null;
    const balanceAfterVnd = tryParseVndToBigInt(row.balanceAfter);

    const idempotencyKey = buildCsvIdempotencyKey({
      accountNumber: params.accountNumber,
      occurredAt: parsedDate,
      direction,
      amountVnd,
      referenceCode,
      rawContent,
    });

    return {
      rowIndex: idx + 1,
      valid: true,
      normalized: {
        idempotencyKey,
        bankCode: params.bankCode,
        bankName: params.bankName,
        accountNumber: params.accountNumber,
        direction,
        amountVnd,
        balanceAfterVnd,
        occurredAt: parsedDate,
        rawContent,
        referenceCode,
        source: "csv_import",
      },
    };
  });
}

export async function importCsvTransactionsBatch(
  params: {
    bankCode: string;
    bankName: string;
    accountNumber: string;
    rows: RawCsvRowInput[];
  },
  store?: IngestionStore,
  ingestFn: typeof IngestFnType = ingestNormalizedTransaction
): Promise<{
  totalRows: number;
  importedCount: number;
  duplicateCount: number;
  invalidCount: number;
  errors: string[];
}> {
  const normalizedResults = normalizeCsvRows(params);
  let importedCount = 0;
  let duplicateCount = 0;
  let invalidCount = 0;
  const errors: string[] = [];

  for (const item of normalizedResults) {
    if (!item.valid || !item.normalized) {
      invalidCount++;
      if (item.error) errors.push(item.error);
      continue;
    }

    const res = await ingestFn(item.normalized, store, {
      skipWebhookLog: true,
      allowAiMetadataEnrichment: false,
    });

    if (res.duplicate) {
      duplicateCount++;
    } else {
      importedCount++;
    }
  }

  return {
    totalRows: params.rows.length,
    importedCount,
    duplicateCount,
    invalidCount,
    errors,
  };
}
