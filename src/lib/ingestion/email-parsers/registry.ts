import { acbEmailParser } from "@/lib/ingestion/email-parsers/acb-parser";
import type {
  EmailBankParser,
  ParsedBankEmail,
  RawEmailWebhook,
} from "@/lib/ingestion/types";
import { sha256Hex } from "@/lib/security";

/**
 * Extensible Email Parser Registry.
 * v1 registers `acbEmailParser` (mailalert@acb.com.vn).
 * v2+ can register TPBank, VPBank, Techcombank, VIB, Timo, etc. by adding 1 entry here.
 */
const registeredParsers: EmailBankParser[] = [acbEmailParser];

export function registerEmailParser(parser: EmailBankParser): void {
  const existingIdx = registeredParsers.findIndex(
    (p) => p.bankCode === parser.bankCode
  );
  if (existingIdx >= 0) {
    registeredParsers[existingIdx] = parser;
  } else {
    registeredParsers.push(parser);
  }
}

export function listRegisteredEmailParsers(): readonly EmailBankParser[] {
  return registeredParsers;
}

export function findEmailParser(payload: RawEmailWebhook): EmailBankParser | null {
  for (const parser of registeredParsers) {
    if (parser.canHandle(payload)) {
      return parser;
    }
  }
  return null;
}

export function parseBankEmailWithRegistry(payload: RawEmailWebhook): {
  parser: EmailBankParser | null;
  parsed: ParsedBankEmail | null;
} {
  const parser = findEmailParser(payload);
  if (!parser) {
    return { parser: null, parsed: null };
  }
  return {
    parser,
    parsed: parser.parse(payload),
  };
}

/**
 * Builds deterministic idempotency key per Contract Section 7.1:
 * - Primary: `email:{messageId}` (globally unique Gmail Message ID)
 * - Fallback: `email:{sha256(from + occurredAtISO + direction + amountVnd + normalizedContent)}`
 */
export function buildEmailIdempotencyKey(
  payload: RawEmailWebhook,
  parsed: Pick<
    ParsedBankEmail,
    "occurredAt" | "direction" | "amountVnd" | "rawContent"
  >
): string {
  const messageId = payload.messageId?.trim();
  if (messageId) {
    return `email:${messageId}`;
  }

  const fromLower = payload.from.trim().toLowerCase();
  const normalizedContent = parsed.rawContent
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

  const composite = [
    fromLower,
    parsed.occurredAt.toISOString(),
    parsed.direction,
    parsed.amountVnd.toString(),
    normalizedContent,
  ].join("|");

  return `email:${sha256Hex(composite)}`;
}
