import { describe, expect, it } from "vitest";
import {
  getVnDayBounds,
  getVnPresetRange,
  parseVnBankDateTime,
  toVnDateKey,
} from "@/lib/timezone";

describe("Asia/Ho_Chi_Minh (UTC+7) Timezone Boundaries", () => {
  it("computes exact 00:00:00.000 and 23:59:59.999 UTC+7 boundaries without day drift", () => {
    // 2026-07-02 in UTC+7 starts at 2026-07-01T17:00:00.000Z and ends at 2026-07-02T16:59:59.999Z
    const bounds = getVnDayBounds("2026-07-02");
    expect(bounds.dateKey).toBe("2026-07-02");
    expect(bounds.start.toISOString()).toBe("2026-07-01T17:00:00.000Z");
    expect(bounds.end.toISOString()).toBe("2026-07-02T16:59:59.999Z");
  });

  it("keeps transactions at 00:05 AM and 23:58 PM UTC+7 on the exact same Vietnam calendar day", () => {
    // 00:05 AM on July 2 in Vietnam is 17:05 PM on July 1 in UTC
    const earlyMorningTx = new Date("2026-07-01T17:05:00.000Z");
    // 23:58 PM on July 2 in Vietnam is 16:58 PM on July 2 in UTC
    const lateNightTx = new Date("2026-07-02T16:58:00.000Z");
    // 00:01 AM on July 3 in Vietnam is 17:01 PM on July 2 in UTC
    const nextDayTx = new Date("2026-07-02T17:01:00.000Z");

    expect(toVnDateKey(earlyMorningTx)).toBe("2026-07-02");
    expect(toVnDateKey(lateNightTx)).toBe("2026-07-02");
    expect(toVnDateKey(nextDayTx)).toBe("2026-07-03");
  });

  it("resolves Today and Yesterday presets accurately when UTC is still on the previous calendar day", () => {
    // Reference: 2026-07-02 01:30:00+07:00 (which is 2026-07-01 18:30:00Z!)
    const refInstant = new Date("2026-07-01T18:30:00.000Z");

    const today = getVnPresetRange("today", refInstant);
    expect(today.dateFrom).toBe("2026-07-02");
    expect(today.dateTo).toBe("2026-07-02");
    expect(today.start.toISOString()).toBe("2026-07-01T17:00:00.000Z");
    expect(today.end.toISOString()).toBe("2026-07-02T16:59:59.999Z");

    const yesterday = getVnPresetRange("yesterday", refInstant);
    expect(yesterday.dateFrom).toBe("2026-07-01");
    expect(yesterday.dateTo).toBe("2026-07-01");
  });

  it("parses Vietnamese bank timestamp formats explicitly in UTC+7", () => {
    const t1 = parseVnBankDateTime("11:08 02/07/2026");
    expect(t1?.toISOString()).toBe("2026-07-02T04:08:00.000Z");

    const t2 = parseVnBankDateTime("02/07/2026 00:00:00");
    expect(t2?.toISOString()).toBe("2026-07-01T17:00:00.000Z");

    const t3 = parseVnBankDateTime("02/07/2026 23:59:59");
    expect(t3?.toISOString()).toBe("2026-07-02T16:59:59.000Z");
  });
});
