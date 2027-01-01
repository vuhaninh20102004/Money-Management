/**
 * Money utilities for Vietnamese Dong (VND).
 * STRICT FINTECH RULE: All monetary storage & arithmetic MUST use `bigint` (exact integer VND).
 * Never use float/double for aggregating currency values.
 */

export function parseVndToBigInt(input: bigint | number | string): bigint {
  if (typeof input === "bigint") {
    return input;
  }

  if (typeof input === "number") {
    if (!Number.isFinite(input)) {
      throw new Error(`Invalid numeric money value: ${input}`);
    }
    return BigInt(Math.trunc(input));
  }

  const raw = input.trim();
  if (!raw) {
    throw new Error("Cannot parse empty money string");
  }

  // Detect sign
  const isNegative = raw.includes("-") || /^\(.*\)$/.test(raw);

  // Strip currency symbols, letters, spaces, parentheses, plus/minus signs
  let cleaned = raw
    .replace(/VND|VNĐ|đ|₫/gi, "")
    .replace(/[+\-()\s]/g, "")
    .trim();

  if (!cleaned) {
    throw new Error(`Cannot parse money string: "${input}"`);
  }

  // Handle decimal suffixes common in bank statements & ACB emails:
  // Case 1: Both comma and dot exist -> last separator is decimal if followed by 1-2 digits
  // e.g., "1,250,000.00" -> "1,250,000" | "1.250.000,00" -> "1.250.000"
  if (cleaned.includes(",") && cleaned.includes(".")) {
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastDot > lastComma) {
      // English format: 1,250,000.00
      const [intPart] = cleaned.split(".");
      cleaned = intPart.replace(/,/g, "");
    } else {
      // Vietnamese format: 1.250.000,00
      const [intPart] = cleaned.split(",");
      cleaned = intPart.replace(/\./g, "");
    }
  } else if (cleaned.includes(".")) {
    // Only dots exist:
    // If multiple dots -> thousand separators ("1.250.000")
    // If single dot -> if 1 or 2 digits after dot ("500000.00" or "500000.0"), it's decimal fractional VND -> strip decimal!
    // If 3 digits after dot ("500.000"), in VND that is 500,000 VND (thousand separator).
    const parts = cleaned.split(".");
    if (parts.length === 2 && parts[1].length <= 2) {
      cleaned = parts[0];
    } else {
      cleaned = cleaned.replace(/\./g, "");
    }
  } else if (cleaned.includes(",")) {
    // Only commas exist:
    const parts = cleaned.split(",");
    if (parts.length === 2 && parts[1].length <= 2) {
      cleaned = parts[0];
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  }

  if (!/^\d+$/.test(cleaned)) {
    throw new Error(`Invalid VND amount format: "${input}"`);
  }

  const value = BigInt(cleaned);
  return isNegative && value !== 0n ? -value : value;
}

export function tryParseVndToBigInt(input: bigint | number | string | null | undefined): bigint | null {
  if (input === null || input === undefined) return null;
  try {
    return parseVndToBigInt(input);
  } catch {
    return null;
  }
}

export function absBigInt(value: bigint): bigint {
  return value < 0n ? -value : value;
}

export interface FormatVndOptions {
  showSign?: boolean;
  direction?: "in" | "out";
  compact?: boolean;
}

export function formatVnd(
  amount: bigint | number | string,
  options: FormatVndOptions = {}
): string {
  let value = typeof amount === "bigint" ? amount : parseVndToBigInt(amount);

  if (options.direction === "out" && value > 0n) {
    value = -value;
  } else if (options.direction === "in" && value < 0n) {
    value = -value;
  }

  const isNeg = value < 0n;
  const abs = isNeg ? -value : value;

  let signPrefix = "";
  if (isNeg) {
    signPrefix = "-";
  } else if (options.showSign && abs > 0n) {
    signPrefix = "+";
  }

  if (options.compact) {
    if (abs >= 1_000_000_000n) {
      const billions = Number(abs) / 1_000_000_000;
      return `${signPrefix}${billions.toLocaleString("vi-VN", {
        maximumFractionDigits: 2,
      })} tỷ`;
    }
    if (abs >= 1_000_000n) {
      const millions = Number(abs) / 1_000_000;
      return `${signPrefix}${millions.toLocaleString("vi-VN", {
        maximumFractionDigits: 1,
      })} tr`;
    }
    if (abs >= 1_000n) {
      const thousands = Number(abs) / 1_000;
      return `${signPrefix}${thousands.toLocaleString("vi-VN", {
        maximumFractionDigits: 0,
      })}k`;
    }
  }

  // Group digits by 3 with Vietnamese dot separator without float conversion
  const digits = abs.toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${signPrefix}${grouped} đ`;
}

export function sumBigInts(values: Iterable<bigint>): bigint {
  let total = 0n;
  for (const v of values) {
    total += v;
  }
  return total;
}

export function calculatePercentChange(current: bigint, previous: bigint): number | null {
  if (previous === 0n) {
    return current === 0n ? 0 : null;
  }
  // Basis points integer math (x10000) to avoid precision drift on huge bigints
  const diff = current - previous;
  const basisPoints = (diff * 10000n) / (previous < 0n ? -previous : previous);
  return Number(basisPoints) / 100;
}

export function bigIntToSafeNumber(value: bigint): number {
  return Number(value);
}
