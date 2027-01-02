import { NextResponse } from "next/server";
import {
  comparePeriods,
  getFilterMetadata,
  getTransactionsWithSummary,
} from "@/lib/analytics/queries";
import { requireApiOwnerAuth } from "@/lib/auth";
import { EnvConfigurationError, isDatabaseConfigured } from "@/lib/env";
import { getVnPresetRange, type DatePreset } from "@/lib/timezone";

const VALID_PRESETS = new Set<DatePreset>([
  "today",
  "yesterday",
  "7d",
  "30d",
  "this_week",
  "this_month",
  "last_month",
]);

export async function GET(request: Request) {
  const authError = await requireApiOwnerAuth();
  if (authError) return authError;

  if (!isDatabaseConfigured()) {
    const todayRange = getVnPresetRange("today");
    return NextResponse.json({
      dbConfigured: false,
      filterRange: {
        dateFrom: todayRange.dateFrom,
        dateTo: todayRange.dateTo,
      },
      kpiToday: {
        dateFrom: todayRange.dateFrom,
        dateTo: todayRange.dateTo,
        totalInVnd: "0",
        totalOutVnd: "0",
        netVnd: "0",
        totalInFormatted: "0 đ",
        totalOutFormatted: "0 đ",
        netFormatted: "0 đ",
        inCount: 0,
        outCount: 0,
        totalCount: 0,
        currentBalanceVnd: "0",
        currentBalanceFormatted: "0 đ",
      },
      inChangeVsYesterdayPercent: null,
      outChangeVsYesterdayPercent: null,
      filteredSummary: {
        totalInVnd: "0",
        totalOutVnd: "0",
        netVnd: "0",
        totalInFormatted: "0 đ",
        totalOutFormatted: "0 đ",
        netFormatted: "0 đ",
        inCount: 0,
        outCount: 0,
        totalCount: 0,
      },
      items: [],
      metadata: { accounts: [], categories: [], counterparties: [] },
    });
  }

  try {
    const { searchParams } = new URL(request.url);
    const presetParam = searchParams.get("preset") as DatePreset | "all" | null;
    let dateFrom = searchParams.get("dateFrom");
    let dateTo = searchParams.get("dateTo");

    if (!dateFrom && !dateTo) {
      if (presetParam === "all") {
        dateFrom = null;
        dateTo = null;
      } else {
        const preset: DatePreset =
          presetParam && VALID_PRESETS.has(presetParam) ? presetParam : "7d";
        const r = getVnPresetRange(preset);
        dateFrom = r.dateFrom;
        dateTo = r.dateTo;
      }
    }

    const directionParam = searchParams.get("direction");
    const direction =
      directionParam === "in" || directionParam === "out"
        ? directionParam
        : "all";

    const bankAccountId = searchParams.get("bankAccountId");
    const categoryId = searchParams.get("categoryId");
    const counterpartyId = searchParams.get("counterpartyId");
    const query = searchParams.get("query");
    const includeInternal = searchParams.get("includeInternal") === "true";
    const includeExcluded = searchParams.get("includeExcluded") === "true";
    const limit = Number(searchParams.get("limit") || "200");

    const todayRange = getVnPresetRange("today");
    const yesterdayRange = getVnPresetRange("yesterday");

    const [todayVsYesterday, filteredResult, metadata] = await Promise.all([
      comparePeriods({
        periodAFrom: todayRange.dateFrom,
        periodATo: todayRange.dateTo,
        periodBFrom: yesterdayRange.dateFrom,
        periodBTo: yesterdayRange.dateTo,
        bankAccountId,
        includeInternal: false,
      }),
      getTransactionsWithSummary({
        dateFrom,
        dateTo,
        direction,
        bankAccountId,
        categoryId,
        counterpartyId,
        query,
        includeInternal,
        includeExcluded,
        limit,
      }),
      getFilterMetadata(),
    ]);

    return NextResponse.json({
      dbConfigured: true,
      filterRange: {
        dateFrom: filteredResult.dateFrom,
        dateTo: filteredResult.dateTo,
      },
      kpiToday: todayVsYesterday.periodA,
      kpiYesterday: todayVsYesterday.periodB,
      inChangeVsYesterdayPercent: todayVsYesterday.inChangePercent,
      outChangeVsYesterdayPercent: todayVsYesterday.outChangePercent,
      filteredSummary: filteredResult.summary,
      items: filteredResult.items,
      metadata,
    });
  } catch (err) {
    if (err instanceof EnvConfigurationError) {
      return NextResponse.json(
        { error: err.message, missingVars: err.missingVars },
        { status: 503 }
      );
    }
    console.error("[GET /api/transactions] Error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Lỗi truy vấn danh sách giao dịch.",
      },
      { status: 500 }
    );
  }
}
