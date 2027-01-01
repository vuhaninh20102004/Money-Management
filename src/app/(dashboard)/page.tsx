import React from "react";
import { connection } from "next/server";
import {
  comparePeriods,
  getFilterMetadata,
  getTransactionsWithSummary,
} from "@/lib/analytics/queries";
import { getAppConfig, isDatabaseConfigured } from "@/lib/env";
import { getVnPresetRange } from "@/lib/timezone";
import {
  DashboardClient,
  type DashboardInitialPayload,
} from "@/components/dashboard/DashboardClient";

async function loadInitialDashboardData(): Promise<DashboardInitialPayload> {
  await connection();

  const { enableDevSimulator } = getAppConfig();
  const todayRange = getVnPresetRange("today");
  const yesterdayRange = getVnPresetRange("yesterday");
  const defaultRange = getVnPresetRange("7d");

  const emptyPayload: DashboardInitialPayload = {
    dbConfigured: false,
    enableDevSimulator,
    filterRange: {
      dateFrom: defaultRange.dateFrom,
      dateTo: defaultRange.dateTo,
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
    metadata: {
      accounts: [],
      categories: [],
    },
  };

  if (!isDatabaseConfigured()) {
    return emptyPayload;
  }

  try {
    const [todayVsYesterday, filteredResult, metadata] = await Promise.all([
      comparePeriods({
        periodAFrom: todayRange.dateFrom,
        periodATo: todayRange.dateTo,
        periodBFrom: yesterdayRange.dateFrom,
        periodBTo: yesterdayRange.dateTo,
        includeInternal: false,
      }),
      getTransactionsWithSummary({
        dateFrom: defaultRange.dateFrom,
        dateTo: defaultRange.dateTo,
        includeInternal: false,
        limit: 200,
      }),
      getFilterMetadata(),
    ]);

    return {
      dbConfigured: true,
      enableDevSimulator,
      filterRange: {
        dateFrom: filteredResult.dateFrom,
        dateTo: filteredResult.dateTo,
      },
      kpiToday: todayVsYesterday.periodA,
      inChangeVsYesterdayPercent: todayVsYesterday.inChangePercent,
      outChangeVsYesterdayPercent: todayVsYesterday.outChangePercent,
      filteredSummary: filteredResult.summary,
      items: filteredResult.items,
      metadata: {
        accounts: metadata.accounts,
        categories: metadata.categories,
      },
    };
  } catch (err) {
    console.warn("[Dashboard SSR] Fallback to empty state:", err);
    return emptyPayload;
  }
}

export const dynamic = "force-dynamic";

export default async function DashboardHomePage() {
  const initialData = await loadInitialDashboardData();
  return <DashboardClient initialData={initialData} />;
}
