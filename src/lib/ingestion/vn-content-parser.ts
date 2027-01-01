/**
 * Tier-1 Fast Regex Parser (0ms, 0đ) for Vietnamese Bank Transfer Descriptions
 * Handles NAPAS 247, MBVCB, IBFT, QR payments, ACB ONE internal transfers, TCB, VCB, MB, VPBank, etc.
 */

export interface ParsedVnContent {
  counterpartyRaw: string | null;
  cleanContent: string;
  bankCodeHint: string | null;
  referenceCodeHint: string | null;
  isLikelyInternalTransfer: boolean;
}

const KNOWN_MERCHANTS: Array<{ pattern: RegExp; name: string }> = [
  { pattern: /\bHIGHLANDS\s*COFFEE\b/i, name: "HIGHLANDS COFFEE" },
  { pattern: /\bPHUC\s*LONG\b/i, name: "PHUC LONG" },
  { pattern: /\bSTARBUCKS\b/i, name: "STARBUCKS" },
  { pattern: /\bTHE\s*COFFEE\s*HOUSE\b/i, name: "THE COFFEE HOUSE" },
  { pattern: /\bGRABFOOD\b/i, name: "GRABFOOD" },
  { pattern: /\bGRABCAR\b|\bGRAB\b/i, name: "GRAB VIET NAM" },
  { pattern: /\bSHOPEEFOOD\b/i, name: "SHOPEEFOOD" },
  { pattern: /\bSHOPEE\b/i, name: "SHOPEE" },
  { pattern: /\bLAZADA\b/i, name: "LAZADA" },
  { pattern: /\bTIKI\b/i, name: "TIKI" },
  { pattern: /\bCIRCLE\s*K\b/i, name: "CIRCLE K" },
  { pattern: /\bBACH\s*HOA\s*XANH\b/i, name: "BACH HOA XANH" },
  { pattern: /\bWINMART\b/i, name: "WINMART" },
  { pattern: /\bEVN\b|\bDIEN\s*LUC\b/i, name: "DIEN LUC EVN" },
  { pattern: /\bVIETTEL\b/i, name: "VIETTEL" },
  { pattern: /\bVNPT\b/i, name: "VNPT" },
  { pattern: /\bFPT\s*TELECOM\b/i, name: "FPT TELECOM" },
];

const NON_PERSON_TOKENS = new Set([
  "ACB",
  "VCB",
  "TCB",
  "MB",
  "MBBANK",
  "VPB",
  "VPBANK",
  "TPB",
  "TPBANK",
  "BIDV",
  "CTG",
  "VIETINBANK",
  "VIB",
  "SACOMBANK",
  "TECHCOMBANK",
  "VIETCOMBANK",
  "ONE",
  "NAPAS",
  "IBFT",
  "MBVCB",
  "QR",
  "QRCODE",
  "GD",
  "TK",
  "STK",
  "CT",
  "TOI",
  "QUA",
  "VND",
  "CHUYEN",
  "KHOAN",
  "CK",
  "THANH",
  "TOAN",
  "REM",
  "TFR",
  "FROM",
  "ND",
]);

const ACTION_SPLIT_REGEX =
  /\b(chuyen\s+khoan|chuyen\s+tien|chuyển\s+khoản|chuyển\s+tiền|ck\b|thanh\s+toan|thanh\s+toán|tra\s+tien|trả\s+tiền|tra\s+no|trả\s+nợ|mua\s+hang|mua\s+hàng|dat\s+coc|đặt\s+cọc|tien\s+hang|tiền\s+hàng|tien\s+nha|tiền\s+nhà|nop\s+tien|nộp\s+tiền|ung\s+tien)/i;

const INTERNAL_TRANSFER_REGEX =
  /\b(chuyen\s+khoan\s+noi\s+bo|chuyển\s+khoản\s+nội\s+bộ|chuyen\s+noi\s+bo|tu\s+chuyen|tự\s+chuyển|chuyen\s+giua\s+cac\s+tk|nap\s+vi\s+momo|nap\s+vi\s+zalopay|rut\s+ve\s+tk)\b/i;

export function normalizeCounterpartyKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractReferenceCode(raw: string): string | null {
  const mbvcbMatch = raw.match(/\b(MBVCB\.\d{6,})\b/i);
  if (mbvcbMatch) return mbvcbMatch[1].toUpperCase();

  const ftMatch = raw.match(/\b(FT\d{8,}[A-Z0-9]*)\b/i);
  if (ftMatch) return ftMatch[1].toUpperCase();

  const acbRefMatch = raw.match(/\b(ACB\d{8,})\b/i);
  if (acbRefMatch) return acbRefMatch[1].toUpperCase();

  const gdRefMatch = raw.match(/\bGD\s*(?:THE\s*\/\s*QR\s*)?(\d{6,})\b/i);
  if (gdRefMatch) return `GD${gdRefMatch[1]}`;

  return null;
}

function extractBankCodeHint(raw: string): string | null {
  const bankPatterns: Array<[RegExp, string]> = [
    [/\bMBVCB\b|\bVIETCOMBANK\b|\bVCB\b/i, "VCB"],
    [/\bTECHCOMBANK\b|\btai\s+TCB\b|\bTCB\b/i, "TCB"],
    [/\bMBBANK\b|\btai\s+MB\b/i, "MB"],
    [/\bVPBANK\b|\bVPB\b/i, "VPB"],
    [/\bTPBANK\b|\bTPB\b/i, "TPB"],
    [/\bBIDV\b/i, "BIDV"],
    [/\bVIETINBANK\b|\bCTG\b/i, "CTG"],
    [/\bVIB\b/i, "VIB"],
    [/\bACB\s*ONE\b|\bACB\b/i, "ACB"],
  ];

  for (const [regex, code] of bankPatterns) {
    if (regex.test(raw)) return code;
  }
  return null;
}

function cleanCandidateName(candidate: string): string | null {
  const normalized = normalizeCounterpartyKey(candidate);
  if (!normalized) return null;

  const words = normalized.split(" ").filter(Boolean);
  // Strip leading non-person banking tokens
  while (words.length > 0 && NON_PERSON_TOKENS.has(words[0])) {
    words.shift();
  }
  // Strip trailing non-person banking tokens
  while (words.length > 0 && NON_PERSON_TOKENS.has(words[words.length - 1])) {
    words.pop();
  }

  if (words.length < 2 || words.length > 7) {
    return null;
  }

  // Must not consist purely of numbers or banking keywords
  const meaningfulWords = words.filter(
    (w) => !/^\d+$/.test(w) && !NON_PERSON_TOKENS.has(w)
  );
  if (meaningfulWords.length < 2) {
    return null;
  }

  return words.join(" ");
}

export function parseVnTransferContent(rawContent: string): ParsedVnContent {
  const original = rawContent.replace(/\s+/g, " ").trim();
  if (!original) {
    return {
      counterpartyRaw: null,
      cleanContent: "",
      bankCodeHint: null,
      referenceCodeHint: null,
      isLikelyInternalTransfer: false,
    };
  }

  const referenceCodeHint = extractReferenceCode(original);
  const bankCodeHint = extractBankCodeHint(original);
  const isLikelyInternalTransfer = INTERNAL_TRANSFER_REGEX.test(original);

  let working = original;
  let extractedName: string | null = null;

  // 1. Strip trailing Vietcombank/NAPAS ".CT tu 0123456789 NGUYEN VAN A toi 19876543..." suffix while capturing sender name
  const ctSuffixMatch = working.match(
    /\.?\s*CT\s+tu\s+\d+\s+([A-ZÀ-Ỹ\s]{4,45}?)\s+toi\s+[A-Z0-9]+.*$/i
  );
  if (ctSuffixMatch) {
    extractedName = cleanCandidateName(ctSuffixMatch[1]);
    working = working.slice(0, ctSuffixMatch.index).trim();
  }

  // 2. Strip MBVCB.<id>.<seq>. prefix
  working = working.replace(/^MBVCB\.\d+(?:\.\d+)?\./i, "").trim();

  // 3. Handle "TKThe :0988123456, tai TCB. HOANG THU TRANG chuyen tien..."
  working = working
    .replace(/^TK(?:The)?\s*:?\s*\d+\s*,?\s*tai\s+[A-Z0-9]+\.\s*/i, "")
    .trim();

  // 4. Handle "REM TFR FROM: CONG TY TNHH MINH PHAT ND: Thanh toan HD 08"
  const remFromMatch = working.match(
    /^REM\s+TFR\s+FROM:\s*(.+?)\s+(?:ND|NOI\s+DUNG):\s*(.+)$/i
  );
  if (remFromMatch) {
    const compName = normalizeCounterpartyKey(remFromMatch[1]);
    return {
      counterpartyRaw: compName || null,
      cleanContent: remFromMatch[2].trim(),
      bankCodeHint,
      referenceCodeHint,
      isLikelyInternalTransfer,
    };
  }

  // 5. Handle "CT nhanh 247 den: DOAN DUC THANG - Noi dung: thanh toan tien hang"
  const ctDenMatch = working.match(
    /^(?:CT\s+nhanh\s+247\s+den|Chuyen\s+tien\s+den|CK\s+den)\s*:?\s*([A-ZÀ-Ỹ\s]{4,45}?)\s*[-–.]\s*(?:Noi\s+dung\s*:?\s*)?(.+)$/i
  );
  if (ctDenMatch) {
    const targetName = cleanCandidateName(ctDenMatch[1]);
    return {
      counterpartyRaw: targetName,
      cleanContent: ctDenMatch[2].trim(),
      bankCodeHint,
      referenceCodeHint,
      isLikelyInternalTransfer,
    };
  }

  // 6. Strip common technical prefixes:
  // "IBFT ", "GD QR NAPAS 247 FT26227123456 ", "GD THE / QR 992817 ", "CHUYEN TIEN QUA ACB ONE - ", "QR - ", "ACB ONE CK 12345 "
  working = working
    .replace(/^GD\s+QR\s+NAPAS\s+247\s+(?:FT\d+[A-Z0-9]*|\d{5,})\s+/i, "")
    .replace(/^GD\s+THE\s*\/\s*QR\s+\d+\s+/i, "")
    .replace(/^CHUYEN\s+TIEN\s+QUA\s+ACB(?:\s+ONE)?\s*[-–:]\s*/i, "")
    .replace(/^ACB(?:\s+ONE)?\s+CK\s+[A-Z0-9]+\s+/i, "")
    .replace(/^IBFT\s+/i, "")
    .replace(/^FT\d{8,}[A-Z0-9]*\s+/i, "")
    .replace(/^QR\s*[-–:]\s*/i, "")
    .trim();

  // Strip trailing "- FT26183992011" or "GD 998172"
  working = working
    .replace(/\s*[-–]\s*FT\d{8,}[A-Z0-9]*$/i, "")
    .replace(/\s+FT\d{8,}[A-Z0-9]*$/i, "")
    .trim();

  // 7. Split "<SENDER NAME> <action phrase + clean description>"
  // Example: "NGUYEN VAN A chuyen tien mua hang"
  const actionMatch = working.match(ACTION_SPLIT_REGEX);
  if (actionMatch && actionMatch.index !== undefined && actionMatch.index > 0) {
    const beforeAction = working.slice(0, actionMatch.index).trim();
    const afterAction = working.slice(actionMatch.index).trim();
    const candidate = cleanCandidateName(beforeAction);
    if (candidate) {
      if (!extractedName) {
        extractedName = candidate;
      }
      working = afterAction;
    }
  }

  // 8. Check explicit company names ("CONG TY ...")
  if (!extractedName) {
    const companyMatch = working.match(
      /^((?:CONG\s+TY|CTY)\s+(?:TNHH\s+|CP\s+)?[A-Z0-9\s]{2,35}?)(?:\s+(?:thanh\s+toan|chuyen|ck|tra)\b|$)/i
    );
    if (companyMatch) {
      extractedName = normalizeCounterpartyKey(companyMatch[1]);
      const remainder = working.slice(companyMatch[1].length).trim();
      if (remainder) {
        working = remainder;
      }
    }
  }

  // 9. Check known merchants (Highlands, Grab, Shopee, EVN, etc.)
  if (!extractedName) {
    for (const merchant of KNOWN_MERCHANTS) {
      if (merchant.pattern.test(original)) {
        extractedName = merchant.name;
        break;
      }
    }
  }

  // 10. Check leading uppercase Vietnamese full name (2-5 uppercase words) when followed by lowercase note or standalone
  if (!extractedName) {
    const upperPrefixMatch = working.match(
      /^([A-Z]{2,}(?:\s+[A-Z]{2,}){1,4})(?:\s+(.+))?$/
    );
    if (upperPrefixMatch) {
      const candidate = cleanCandidateName(upperPrefixMatch[1]);
      if (candidate) {
        extractedName = candidate;
        if (upperPrefixMatch[2]?.trim()) {
          working = upperPrefixMatch[2].trim();
        }
      }
    }
  }

  const cleanContent = working
    .replace(/\s+GD\s+\d{5,}$/i, "")
    .replace(/[.;,\s]+$/, "")
    .trim();

  return {
    counterpartyRaw: extractedName,
    cleanContent: cleanContent || original,
    bankCodeHint,
    referenceCodeHint,
    isLikelyInternalTransfer,
  };
}
