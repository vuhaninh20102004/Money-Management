import { TZDate } from "@date-fns/tz";
import {
  addDays,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  isValid,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from "date-fns";

export const VN_TIMEZONE = "Asia/Ho_Chi_Minh" as const;

export type DatePreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "this_week"
  | "this_month"
  | "last_month";

export function toVnTzDate(input: Date | string | number = new Date()): TZDate {
  if (input instanceof TZDate) {
    return input.withTimeZone(VN_TIMEZONE);
  }
  if (input instanceof Date) {
    return new TZDate(input.getTime(), VN_TIMEZONE);
  }
  if (typeof input === "number") {
    return new TZDate(input, VN_TIMEZONE);
  }
  // YYYY-MM-DD plain date -> interpret explicitly at 00:00:00 in Asia/Ho_Chi_Minh
  if (/^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    const [y, m, d] = input.trim().split("-").map(Number);
    return new TZDate(y, m - 1, d, 0, 0, 0, 0, VN_TIMEZONE);
  }
  return new TZDate(new Date(input).getTime(), VN_TIMEZONE);
}

export function getVnDayBounds(input: Date | string = new Date()): {
  start: Date;
  end: Date;
  dateKey: string;
} {
  const vnDate = toVnTzDate(input);
  const startVn = startOfDay(vnDate);
  const endVn = endOfDay(vnDate);
  return {
    start: new Date(startVn.getTime()),
    end: new Date(endVn.getTime()),
    dateKey: format(startVn, "yyyy-MM-dd"),
  };
}

export function toVnDateKey(input: Date | string): string {
  const vnDate = toVnTzDate(input);
  return format(vnDate, "yyyy-MM-dd");
}

export function formatVnDateTime(input: Date | string, pattern = "HH:mm dd/MM/yyyy"): string {
  const vnDate = toVnTzDate(input);
  return format(vnDate, pattern);
}

export function formatVnDate(input: Date | string): string {
  return formatVnDateTime(input, "dd/MM/yyyy");
}

export function formatVnTime(input: Date | string): string {
  return formatVnDateTime(input, "HH:mm");
}

export function getVnPresetRange(
  preset: DatePreset,
  referenceDate: Date = new Date()
): {
  start: Date;
  end: Date;
  dateFrom: string;
  dateTo: string;
  label: string;
} {
  const nowVn = toVnTzDate(referenceDate);

  let fromVn: Date;
  let toVn: Date;
  let label: string;

  switch (preset) {
    case "today": {
      fromVn = startOfDay(nowVn);
      toVn = endOfDay(nowVn);
      label = "Hôm nay";
      break;
    }
    case "yesterday": {
      const y = subDays(nowVn, 1);
      fromVn = startOfDay(y);
      toVn = endOfDay(y);
      label = "Hôm qua";
      break;
    }
    case "7d": {
      fromVn = startOfDay(subDays(nowVn, 6));
      toVn = endOfDay(nowVn);
      label = "7 ngày qua";
      break;
    }
    case "30d": {
      fromVn = startOfDay(subDays(nowVn, 29));
      toVn = endOfDay(nowVn);
      label = "30 ngày qua";
      break;
    }
    case "this_week": {
      fromVn = startOfWeek(nowVn, { weekStartsOn: 1 });
      toVn = endOfWeek(nowVn, { weekStartsOn: 1 });
      label = "Tuần này";
      break;
    }
    case "this_month": {
      fromVn = startOfMonth(nowVn);
      toVn = endOfMonth(nowVn);
      label = "Tháng này";
      break;
    }
    case "last_month": {
      const prev = subMonths(nowVn, 1);
      fromVn = startOfMonth(prev);
      toVn = endOfMonth(prev);
      label = "Tháng trước";
      break;
    }
  }

  return {
    start: new Date(fromVn.getTime()),
    end: new Date(toVn.getTime()),
    dateFrom: format(fromVn, "yyyy-MM-dd"),
    dateTo: format(toVn, "yyyy-MM-dd"),
    label,
  };
}

export function resolveVnDateRange(
  dateFrom?: string | null,
  dateTo?: string | null,
  referenceDate: Date = new Date()
): {
  start: Date;
  end: Date;
  dateFrom: string;
  dateTo: string;
} {
  if (!dateFrom && !dateTo) {
    const today = getVnPresetRange("today", referenceDate);
    return {
      start: today.start,
      end: today.end,
      dateFrom: today.dateFrom,
      dateTo: today.dateTo,
    };
  }

  const fromBounds = getVnDayBounds(dateFrom || dateTo!);
  const toBounds = getVnDayBounds(dateTo || dateFrom!);

  if (fromBounds.start.getTime() <= toBounds.end.getTime()) {
    return {
      start: fromBounds.start,
      end: toBounds.end,
      dateFrom: fromBounds.dateKey,
      dateTo: toBounds.dateKey,
    };
  }

  return {
    start: toBounds.start,
    end: fromBounds.end,
    dateFrom: toBounds.dateKey,
    dateTo: fromBounds.dateKey,
  };
}

/**
 * Parses common Vietnamese bank alert timestamp formats explicitly in Asia/Ho_Chi_Minh (UTC+7):
 * - "11:08 02/07/2026" or "11:08:33 02/07/2026"
 * - "02/07/2026 11:08" or "02/07/2026 11:08:33" or "02-07-2026 11:08:33"
 * - "02/07/2026" (defaults to 00:00:00 UTC+7)
 * - "2026-07-02 11:08:33" or ISO 8601 strings ("2026-07-02T11:08:33+07:00")
 */
export function parseVnBankDateTime(raw: string): Date | null {
  const text = raw.trim();
  if (!text) return null;

  // Pattern 1: HH:mm(:ss)? dd/MM/yyyy (typical inline ACB alert: "luc 11:08 02/07/2026")
  const timeFirstMatch = text.match(
    /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s+(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/
  );
  if (timeFirstMatch) {
    const [, hh, mm, ss, dd, mo, yyyyRaw] = timeFirstMatch;
    const year = yyyyRaw.length === 2 ? 2000 + Number(yyyyRaw) : Number(yyyyRaw);
    const tzDate = new TZDate(
      year,
      Number(mo) - 1,
      Number(dd),
      Number(hh),
      Number(mm),
      ss ? Number(ss) : 0,
      0,
      VN_TIMEZONE
    );
    return isValid(tzDate) ? new Date(tzDate.getTime()) : null;
  }

  // Pattern 2: dd/MM/yyyy (HH:mm(:ss)?)?
  const dateFirstVnMatch = text.match(
    /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:[\sT,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (dateFirstVnMatch) {
    const [, dd, mo, yyyyRaw, hh, mm, ss] = dateFirstVnMatch;
    const year = yyyyRaw.length === 2 ? 2000 + Number(yyyyRaw) : Number(yyyyRaw);
    const tzDate = new TZDate(
      year,
      Number(mo) - 1,
      Number(dd),
      hh ? Number(hh) : 0,
      mm ? Number(mm) : 0,
      ss ? Number(ss) : 0,
      0,
      VN_TIMEZONE
    );
    return isValid(tzDate) ? new Date(tzDate.getTime()) : null;
  }

  // Pattern 3: yyyy-MM-dd HH:mm(:ss)? WITHOUT timezone offset -> interpret in Asia/Ho_Chi_Minh
  const isoNoOffsetMatch = text.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[\sT](\d{2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (isoNoOffsetMatch) {
    const [, yyyy, mo, dd, hh, mm, ss] = isoNoOffsetMatch;
    const tzDate = new TZDate(
      Number(yyyy),
      Number(mo) - 1,
      Number(dd),
      hh ? Number(hh) : 0,
      mm ? Number(mm) : 0,
      ss ? Number(ss) : 0,
      0,
      VN_TIMEZONE
    );
    return isValid(tzDate) ? new Date(tzDate.getTime()) : null;
  }

  // Pattern 4: Full ISO string with timezone offset (Z or +07:00)
  const parsedIso = new Date(text);
  if (isValid(parsedIso)) {
    return parsedIso;
  }

  return null;
}

export function enumerateVnDateKeys(start: Date, end: Date): string[] {
  const keys: string[] = [];
  let cursor = startOfDay(toVnTzDate(start));
  const limit = endOfDay(toVnTzDate(end));
  while (cursor.getTime() <= limit.getTime()) {
    keys.push(format(cursor, "yyyy-MM-dd"));
    cursor = addDays(cursor, 1);
  }
  return keys;
}
