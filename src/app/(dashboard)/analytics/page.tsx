"use client";

import React, { useEffect, useState } from "react";
import { BarChart3, PieChart as PieIcon, Sparkles } from "lucide-react";
import type {
  CashflowSummaryDto,
  CategoryBreakdownItemDto,
  DailySeriesPointDto,
} from "@/lib/analytics/queries";
import type { DatePreset } from "@/lib/timezone";
import { useAiDrawer } from "@/components/ai/ai-drawer-context";
import { CategoryBreakdownChart } from "@/components/charts/CategoryBreakdownChart";
import { DailyCashflowChart } from "@/components/charts/DailyCashflowChart";
import { formatIsoToVnDate } from "@/components/dashboard/VnDatePicker";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface AnalyticsResponse {
  dbConfigured: boolean;
  dateFrom: string;
  dateTo: string;
  granularity: "day" | "week" | "month";
  summary: CashflowSummaryDto;
  series: DailySeriesPointDto[];
  expenseCategories: {
    grandTotalFormatted: string;
    items: CategoryBreakdownItemDto[];
  };
  incomeCategories: {
    grandTotalFormatted: string;
    items: CategoryBreakdownItemDto[];
  };
}

const PRESETS: Array<{ key: DatePreset; label: string }> = [
  { key: "7d", label: "7 ngày" },
  { key: "30d", label: "30 ngày" },
  { key: "this_month", label: "Tháng này" },
  { key: "last_month", label: "Tháng trước" },
];

export default function AnalyticsPage() {
  const { openDrawer } = useAiDrawer();
  const [preset, setPreset] = useState<DatePreset>("30d");
  const [granularity, setGranularity] = useState<"day" | "week" | "month">(
    "day"
  );
  const cacheKey = `analytics:${preset}:${granularity}`;
  const [data, setData] = useState<AnalyticsResponse | null>(
    () => getClientCache<AnalyticsResponse>(cacheKey) ?? null
  );
  const [loading, setLoading] = useState(() => !getClientCache(cacheKey));

  useEffect(() => {
    let cancelled = false;
    const key = `analytics:${preset}:${granularity}`;

    async function run() {
      const res = await fetch(
        `/api/analytics?preset=${preset}&granularity=${granularity}`,
        { cache: "no-store" }
      );
      if (!cancelled && res.ok) {
        const json = (await res.json()) as AnalyticsResponse;
        setClientCache(key, json);
        setData(json);
        setLoading(false);
      } else if (!cancelled) {
        setLoading(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [preset, granularity]);

  function handleSelectPreset(nextPreset: DatePreset) {
    setPreset(nextPreset);
    const cached = getClientCache<AnalyticsResponse>(`analytics:${nextPreset}:${granularity}`);
    if (cached) {
      setData(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
  }

  function handleSelectGranularity(nextGranularity: "day" | "week" | "month") {
    setGranularity(nextGranularity);
    const cached = getClientCache<AnalyticsResponse>(`analytics:${preset}:${nextGranularity}`);
    if (cached) {
      setData(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Phân tích Thu Chi & Cơ cấu Dòng tiền
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Biểu đồ tổng hợp trực tiếp từ PostgreSQL theo múi giờ Việt Nam (UTC+7).
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() =>
            openDrawer(
              "So sánh thu chi tuần này và tuần trước, đồng thời chỉ ra danh mục chi tiêu lớn nhất."
            )
          }
          className="self-start sm:self-auto gap-1.5 text-xs"
        >
          <Sparkles className="size-3.5 text-primary" />
          Nhờ AI nhận xét xu hướng
        </Button>
      </div>

      {/* Period & Granularity Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => (
            <Button
              key={p.key}
              size="sm"
              variant={preset === p.key ? "default" : "outline"}
              onClick={() => handleSelectPreset(p.key)}
              className="h-7 text-xs"
            >
              {p.label}
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-1 rounded-lg border bg-muted/40 p-0.5">
          {(
            [
              { key: "day", label: "Theo ngày" },
              { key: "week", label: "Theo tuần" },
              { key: "month", label: "Theo tháng" },
            ] as const
          ).map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => handleSelectGranularity(g.key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                granularity === g.key
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      {/* Period Summary KPIs */}
      {data && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">
                Tổng thu kỳ chọn ({formatIsoToVnDate(data.dateFrom)} → {formatIsoToVnDate(data.dateTo)})
              </p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {data.summary.totalInFormatted}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {data.summary.inCount} giao dịch vào
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">
                Tổng chi kỳ chọn ({formatIsoToVnDate(data.dateFrom)} → {formatIsoToVnDate(data.dateTo)})
              </p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {data.summary.totalOutFormatted}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {data.summary.outCount} giao dịch ra
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Dòng tiền ròng kỳ chọn</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">
                {data.summary.netFormatted}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Số dư hiện tại: {data.summary.currentBalanceFormatted}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Cashflow Bar + Net Line Chart */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart3 className="size-4 text-primary" />
            Biểu đồ Thu vs Chi & Xu hướng Dòng tiền Ròng
          </CardTitle>
          <CardDescription className="text-xs">
            Đơn vị VND — đã loại trừ các giao dịch chuyển khoản nội bộ giữa các tài khoản cá nhân.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading && !data ? (
            <div className="h-80 flex items-center justify-center text-xs text-muted-foreground">
              Đang dựng biểu đồ...
            </div>
          ) : (
            <DailyCashflowChart data={data?.series ?? []} />
          )}
        </CardContent>
      </Card>

      {/* Expense vs Income Category Breakdowns */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <PieIcon className="size-4 text-rose-500" />
              Tỷ trọng Danh mục Chi tiêu (-)
            </CardTitle>
            <CardDescription className="text-xs">
              Các nhóm chi phí chiếm tỷ trọng cao nhất trong kỳ
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CategoryBreakdownChart
              items={data?.expenseCategories.items ?? []}
              grandTotalFormatted={
                data?.expenseCategories.grandTotalFormatted ?? "0 đ"
              }
              emptyLabel="Chưa có khoản chi tiêu nào trong kỳ này."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <PieIcon className="size-4 text-emerald-500" />
              Cơ cấu Nguồn tiền Vào (+)
            </CardTitle>
            <CardDescription className="text-xs">
              Phân bổ nguồn thu từ khách hàng, lương thưởng, hoàn tiền
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CategoryBreakdownChart
              items={data?.incomeCategories.items ?? []}
              grandTotalFormatted={
                data?.incomeCategories.grandTotalFormatted ?? "0 đ"
              }
              emptyLabel="Chưa có khoản thu nào trong kỳ này."
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
