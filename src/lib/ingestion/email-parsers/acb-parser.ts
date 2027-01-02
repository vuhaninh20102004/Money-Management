import type {
  EmailBankParser,
  ParsedBankEmail,
  RawEmailWebhook,
} from "@/lib/ingestion/types";
import { absBigInt, tryParseVndToBigInt } from "@/lib/money";
import { parseVnBankDateTime } from "@/lib/timezone";

const ACB_SENDER_EMAIL = "mailalert@acb.com.vn";

export function htmlToReadableText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(td|th)>\s*<\/tr>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<\/(td|th)>/gi, " : ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/:\s*:/g, ":")
    .replace(/[ \t]+/g, " ")
    .replace(/\s+:\s*\n/g, "\n")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

function stripGmailBoldAsterisks(text: string): string {
  // Gmail getPlainBody() converts <b>value</b> to *value* (may wrap across a single newline at ~72 chars).
  // Unwrap paired bold markers without crossing blank lines or touching masked digits like `432***8037`.
  return text.replace(
    /\*(?!\s|\*)((?:(?!\n\s*\n)[^*]){1,300}?)(?<!\s|\*)\*/g,
    "$1"
  );
}

function getEffectiveEmailBody(payload: RawEmailWebhook): string {
  const plain = stripGmailBoldAsterisks(payload.textBody?.trim() ?? "");
  const htmlConverted = payload.htmlBody ? htmlToReadableText(payload.htmlBody) : "";

  if (plain) {
    return plain;
  }
  return htmlConverted;
}

function stripDiacriticsLower(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase();
}

function extractAccountNumber(body: string): string | null {
  const patterns = [
    /(?:Tài\s*khoản|Tai\s*khoan)(?:\s*thanh\s*to[aá]n)?(?:\s*\/\s*Account(?:\s*number)?)?\s*(?:số|so)?\s*[:#]?\s*([0-9*xX]{5,20})/i,
    /\b(?:STK|TK|Account(?:\s*No\.?)?)\s*[:#]?\s*([0-9*xX]{5,20})/i,
  ];
  for (const regex of patterns) {
    const m = body.match(regex);
    if (m?.[1]) {
      return m[1].trim();
    }
  }
  return null;
}

function extractAmountAndDirection(body: string): {
  amountVnd: bigint;
  direction: "in" | "out";
} | null {
  const normalized = stripDiacriticsLower(body);

  // Determine explicit transaction type cues first
  const hasCreditCue =
    /\b(ghi\s+co|credit|nhan\s+tien|tien\s+vao)\b/i.test(normalized);
  const hasDebitCue =
    /\b(ghi\s+no|trich\s+no|debit|thanh\s+toan\s+the|rut\s+tien|tien\s+ra)\b/i.test(
      normalized
    );

  // 1. Inline credit/debit pattern:
  //    "vua ghi co +500,000 VND" | "Giao dịch mới nhất:Ghi có +10,000.00 VND" | "Latest transaction: Credit +10,000.00 VND"
  const inlineMatch = body.match(
    /(?:ghi\s*c[oó]|ghi\s*n[oợ]|tr[ií]ch\s*n[oợ]|credit|debit|giao\s*d[iị]ch|ph[aá]t\s*sinh|GD)\s*[:#]?\s*([+\-])\s*([0-9][0-9.,]*)\s*(?:VND|VNĐ|đ)\b/i
  );
  if (inlineMatch) {
    const sign = inlineMatch[1];
    const parsed = tryParseVndToBigInt(inlineMatch[2]);
    if (parsed && parsed > 0n) {
      return {
        amountVnd: absBigInt(parsed),
        direction: sign === "-" ? "out" : "in",
      };
    }
  }

  // 2. Structured field: "Số tiền / Amount: +2,450,000.00 VND" or "Số tiền giao dịch: -350,000 VND" or "Amount: 2,450,000 VND"
  const labeledAmountMatch = body.match(
    /(?:S[oố]\s*ti[eề]n(?:\s*giao\s*d[iị]ch)?|Amount)(?:\s*\/\s*Amount)?\s*[:#]\s*([+\-])?\s*([0-9][0-9.,]*)\s*(?:VND|VNĐ|đ)?/i
  );
  if (labeledAmountMatch) {
    const sign = labeledAmountMatch[1];
    const parsed = tryParseVndToBigInt(labeledAmountMatch[2]);
    if (parsed && parsed > 0n) {
      let direction: "in" | "out" = "in";
      if (sign === "-") {
        direction = "out";
      } else if (sign === "+") {
        direction = "in";
      } else if (hasDebitCue && !hasCreditCue) {
        direction = "out";
      } else if (hasCreditCue) {
        direction = "in";
      }
      return {
        amountVnd: absBigInt(parsed),
        direction,
      };
    }
  }

  // 3. Any explicit signed VND amount before "So du" / "Balance"
  const beforeBalance = body.split(/(?:S[oố]\s*d[uư]|So\s*du|Available\s*balance)/i)[0] ?? body;
  const signedGenericMatch = beforeBalance.match(
    /([+\-])\s*([0-9][0-9.,]*)\s*(?:VND|VNĐ|đ)\b/i
  );
  if (signedGenericMatch) {
    const sign = signedGenericMatch[1];
    const parsed = tryParseVndToBigInt(signedGenericMatch[2]);
    if (parsed && parsed > 0n) {
      return {
        amountVnd: absBigInt(parsed),
        direction: sign === "-" ? "out" : "in",
      };
    }
  }

  // 4. Unsigned amount right after "ghi co" / "ghi no" (e.g. "vua ghi co 500,000 VND")
  const unsignedActionMatch = beforeBalance.match(
    /\b(ghi\s*c[oó]|ghi\s*n[oợ]|tr[ií]ch\s*n[oợ])\s+([0-9][0-9.,]*)\s*(?:VND|VNĐ|đ)\b/i
  );
  if (unsignedActionMatch) {
    const verb = stripDiacriticsLower(unsignedActionMatch[1]);
    const parsed = tryParseVndToBigInt(unsignedActionMatch[2]);
    if (parsed && parsed > 0n) {
      return {
        amountVnd: absBigInt(parsed),
        direction: verb.includes("no") ? "out" : "in",
      };
    }
  }

  return null;
}

function extractBalanceAfter(body: string): bigint | null {
  const balanceMatch = body.match(
    /(?:S[oố]\s*d[uư](?:\s*m[oớ]i\s*c[uủ]a\s*t[aà]i\s*kho[aả]n(?:\s*tr[eê]n)?(?:\s*l[aà])?|\s*kh[aả]\s*d[uụ]ng|\s*m[oớ]i|\s*hi[eệ]n\s*t[aạ]i)?|So\s*du(?:\s*moi\s*cua\s*tai\s*khoan(?:\s*tren)?(?:\s*la)?|\s*kha\s*dung|\s*moi)?|Updated\s*account\s*balance|Available\s*balance|New\s*balance)(?:\s*\/\s*(?:Available\s*balance|New\s*balance|Updated\s*account\s*balance))?\s*[:#]?\s*([+\-]?\s*[0-9][0-9.,]*)\s*(?:VND|VNĐ|đ)?/i
  );
  if (!balanceMatch?.[1]) return null;
  return tryParseVndToBigInt(balanceMatch[1]);
}

function extractOccurredAt(body: string, fallbackReceivedAt?: string | null): Date {
  // Real ACB ONE transaction timestamp inside description: DDMMYY-HH:mm:ss (e.g. "020127-20:17:14")
  const acbCompactMatch = body.match(
    /\b(\d{2})(\d{2})(\d{2})-(\d{2}:\d{2}:\d{2})\b/
  );
  if (acbCompactMatch) {
    const [, dd, mm, yy, timeStr] = acbCompactMatch;
    const parsedCompact = parseVnBankDateTime(`${dd}/${mm}/20${yy} ${timeStr}`);
    if (parsedCompact) return parsedCompact;
  }

  const timestampPatterns = [
    // "luc 11:08 02/07/2026" or "lúc 14:35:12 15/08/2026"
    /(?:l[uú]c|v[aà]o(?:\s*l[uú]c)?)\s+(\d{1,2}:\d{2}(?::\d{2})?\s+\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
    // "ngay 02/07/2026 12:30" or "vào 02/07/2026 12:30:11"
    /(?:ng[aà]y|v[aà]o)\s+(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)/i,
    // "Thời gian / Date time: 02/07/2026 09:15:44" or "09:15:44 02/07/2026"
    /(?:Th[oờ]i\s*gian(?:\s*giao\s*d[iị]ch)?|Date\s*(?:&|and)?\s*time)(?:\s*\/\s*Date\s*time)?\s*[:#]\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?|\d{1,2}:\d{2}(?::\d{2})?\s+\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
    // Generic inline HH:mm(:ss)? dd/MM/yyyy anywhere
    /\b(\d{1,2}:\d{2}(?::\d{2})?\s+\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4})\b/,
    // Generic inline dd/MM/yyyy HH:mm(:ss)? anywhere
    /\b(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}\s+\d{1,2}:\d{2}(?::\d{2})?)\b/,
  ];

  for (const regex of timestampPatterns) {
    const match = body.match(regex);
    if (match?.[1]) {
      const parsed = parseVnBankDateTime(match[1]);
      if (parsed) return parsed;
    }
  }

  if (fallbackReceivedAt) {
    const fallback = parseVnBankDateTime(fallbackReceivedAt);
    if (fallback) return fallback;
  }

  return new Date();
}

function extractReferenceCode(body: string): string | null {
  const labeledRef = body.match(
    /(?:M[aã]\s*giao\s*d[iị]ch|S[oố]\s*tham\s*chi[eế]u|Reference(?:\s*No\.?)?)(?:\s*\/\s*Reference)?\s*[:#]\s*([A-Z0-9.\-_]{5,40})/i
  );
  if (labeledRef?.[1]) {
    return labeledRef[1].trim();
  }
  const inlineGdRef = body.match(/\bGD\s+([A-Z0-9]{10,24})\b/i);
  if (inlineGdRef?.[1]) {
    return inlineGdRef[1].trim();
  }
  return null;
}

function extractDescription(body: string): string {
  const descMatch = body.match(
    /(?:N[oộ]i\s*dung(?:\s*giao\s*d[iị]ch)?|Di[eễ]n\s*gi[aả]i|Description|\bND)(?:\s*\/\s*Description)?\s*[:#]\s*([\s\S]+)$/i
  );

  let raw = descMatch?.[1]?.trim() ?? "";

  if (raw) {
    // Cut off standard ACB email disclaimers / footers
    const footerCutoffs = [
      /\n\s*(?:Tr[aâ]n\s*tr[oọ]ng|K[ií]nh\s*ch[aà]o|C[aả]m\s*[oơ]n\s*Qu[yý]\s*kh[aá]ch|Thank\s*you|Best\s*regards)/i,
      /\n\s*(?:L[uư]u\s*[yý]|Note|Disclaimer)\s*[:]/i,
      /\n\s*(?:Đ[aâ]y\s*l[aà]\s*email\s*t[uự]\s*đ[oộ]ng|This\s*is\s*an\s*automated)/i,
      /\s+(?:Tr[aâ]n\s*tr[oọ]ng\s*c[aả]m\s*[oơ]n|Qu[yý]\s*kh[aá]ch\s*vui\s*l[oò]ng\s*li[eê]n\s*h[eệ]\s*Contact\s*Center)/i,
      /\n\s*[-_=]{3,}/,
    ];

    for (const cutoff of footerCutoffs) {
      const idx = raw.search(cutoff);
      if (idx > 0) {
        raw = raw.slice(0, idx).trim();
      }
    }

    // Collapse internal newlines to space and trim wrapping asterisks / trailing dot
    raw = raw
      .replace(/\s+/g, " ")
      .replace(/^\*+/, "")
      .replace(/[*.]+$/, "")
      .trim();
  }

  return raw || "Giao dịch ACB ONE";
}

export const acbEmailParser: EmailBankParser = {
  bankCode: "ACB",
  bankName: "ACB ONE",

  canHandle(payload: RawEmailWebhook): boolean {
    const fromLower = payload.from.toLowerCase();
    return (
      fromLower.includes(ACB_SENDER_EMAIL) ||
      /@acb\.com\.vn\b/.test(fromLower)
    );
  },

  parse(payload: RawEmailWebhook): ParsedBankEmail | null {
    const body = getEffectiveEmailBody(payload);
    if (!body) return null;

    // Ignore non-transaction emails (OTP, login alerts, marketing) unless amount + direction exist
    const amountInfo = extractAmountAndDirection(body);
    if (!amountInfo || amountInfo.amountVnd <= 0n) {
      return null;
    }

    const accountNumber = extractAccountNumber(body) ?? "ACB-DEFAULT";
    const balanceAfterVnd = extractBalanceAfter(body);
    const occurredAt = extractOccurredAt(body, payload.receivedAt);
    const referenceCode = extractReferenceCode(body);
    const rawContent = extractDescription(body);

    return {
      bankCode: "ACB",
      bankName: "ACB ONE",
      accountNumber,
      direction: amountInfo.direction,
      amountVnd: amountInfo.amountVnd,
      balanceAfterVnd,
      occurredAt,
      rawContent,
      referenceCode,
    };
  },
};
