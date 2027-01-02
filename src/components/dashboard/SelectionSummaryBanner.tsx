"use client";

import React from "react";
import { Filter, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAiDrawer } from "@/components/ai/ai-drawer-context";
import { formatIsoToVnDate } from "@/components/dashboard/VnDatePicker";

interface SelectionSummaryBannerProps {
  dateFrom: string | null;
  dateTo: string | null;
  summary: {
    totalInFormatted: string;
    totalOutFormatted: string;
    netFormatted: string;
    netVnd: string;
    inCount: number;
    outCount: number;
    totalCount: number;
  };
  activeQuery?: string;
}

export function SelectionSummaryBanner({
  dateFrom,
  dateTo,
  summary,
  activeQuery,
}: SelectionSummaryBannerProps) {
  const { openDrawer } = useAiDrawer();
  const isNetPositive = BigInt(summary.netVnd || "0") >= 0n;

  const rangeText =
    dateFrom && dateTo
      ? dateFrom === dateTo
        ? `ngày ${formatIsoToVnDate(dateFrom)}`
        : `${formatIsoToVnDate(dateFrom)} → ${formatIsoToVnDate(dateTo)}`
      : "toàn bộ lịch sử";

  function handleAskAiForSelection() {
    const prompt = activeQuery
      ? `Phân tích chi tiết các giao dịch khớp từ khóa "${activeQuery}" trong khoảng ${rangeText}.`
      : `Tóm tắt thu chi và top người chuyển tiền trong khoảng ${rangeText}.`;
    openDrawer(prompt);
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-primary/[0.06] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-foreground">
          <Filter className="size-3.5 text-primary" />
          <span>
            Kết quả bộ lọc ({summary.totalCount} GD • {rangeText}):
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 font-mono text-xs sm:text-sm tabular-nums">
          <span>
            Vào:{" "}
            <strong className="text-emerald-600 dark:text-emerald-400">
              {summary.totalInFormatted}
            </strong>{" "}
            <span className="text-[11px] text-muted-foreground">
              ({summary.inCount})
            </span>
          </span>

          <span>
            Ra:{" "}
            <strong className="text-rose-600 dark:text-rose-400">
              {summary.totalOutFormatted}
            </strong>{" "}
            <span className="text-[11px] text-muted-foreground">
              ({summary.outCount})
            </span>
          </span>

          <span>
            Ròng:{" "}
            <strong
              className={
                isNetPositive
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }
            >
              {summary.netFormatted}
            </strong>
          </span>
        </div>
      </div>

      <Button
        type="button"
        size="xs"
        variant="outline"
        onClick={handleAskAiForSelection}
        className="self-start sm:self-auto gap-1 border-primary/30 bg-background/80 text-xs font-medium hover:bg-background"
      >
        <Sparkles className="size-3 text-primary" />
        Hỏi AI bộ lọc này
      </Button>
    </div>
  );
}
