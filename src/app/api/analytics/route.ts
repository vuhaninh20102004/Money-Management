import { NextResponse } from "next/server";
import {
  getCashflowSummary,
  getCategoryBreakdown,
  getDailySeries,
} from "@/lib/analytics/queries";
import { requireApiOwnerAuth } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/env";
import { getVnPresetRange, type DatePreset } from "@/lib/timezone";

export async function GET(request: Request) {
  const authError = await requireApiOwnerAuth();
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const presetParam = (searchParams.get("preset") as DatePreset | null) ?? "30d";
  const granularityParam = searchParams.get("granularity");
  const granularity =
    granularityParam === "week" || granularityParam === "month"
      ? granularityParam
      : "day";
  const bankAccountId = searchParams.get("bankAccountId");

  const presetRange = getVnPresetRange(
    ["today", "yesterday", "7d", "30d", "this_week", "this_month", "last_month"].includes(
      presetParam
    )
      ? presetParam
      : "30d"
  );

  const dateFrom = searchParams.get("dateFrom") || presetRange.dateFrom;
  const dateTo = searchParams.get("dateTo") || presetRange.dateTo;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      dbConfigured: false,
      dateFrom,
      dateTo,
      granularity,
      summary: {
        dateFrom,
        dateTo,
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
      series: [],
      expenseCategories: {
        dateFrom,
        dateTo,
        direction: "out",
        grandTotalVnd: "0",
        grandTotalFormatted: "0 đ",
        items: [],
      },
      incomeCategories: {
        dateFrom,
        dateTo,
        direction: "in",
        grandTotalVnd: "0",
        grandTotalFormatted: "0 đ",
        items: [],
      },
    });
  }

  const [summary, series, expenseCategories, incomeCategories] =
    await Promise.all([
      getCashflowSummary({ dateFrom, dateTo, bankAccountId }),
      getDailySeries({ dateFrom, dateTo, bankAccountId, granularity }),
      getCategoryBreakdown({
        dateFrom,
        dateTo,
        direction: "out",
        bankAccountId,
      }),
      getCategoryBreakdown({
        dateFrom,
        dateTo,
        direction: "in",
        bankAccountId,
      }),
    ]);

  return NextResponse.json({
    dbConfigured: true,
    dateFrom,
    dateTo,
    granularity,
    summary,
    series,
    expenseCategories,
    incomeCategories,
  });
}
