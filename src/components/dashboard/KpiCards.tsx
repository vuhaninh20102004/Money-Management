"use client";

import React from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { CashflowSummaryDto } from "@/lib/analytics/queries";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface KpiCardsProps {
  kpiToday: CashflowSummaryDto;
  inChangePercent: number | null;
  outChangePercent: number | null;
  activeAccountsCount: number;
}

export function KpiCards({
  kpiToday,
  inChangePercent,
  outChangePercent,
  activeAccountsCount,
}: KpiCardsProps) {
  const netBig = BigInt(kpiToday.netVnd || "0");
  const isNetPositive = netBig >= 0n;

  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      {/* 1. Tiền vào hôm nay */}
      <Card className="border-emerald-500/20 bg-gradient-to-br from-card to-emerald-500/[0.04] shadow-xs">
        <CardContent className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Tiền vào hôm nay (UTC+7)
            </span>
            <div className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <ArrowDownLeft className="size-4" />
            </div>
          </div>
          <div className="font-mono text-xl font-bold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-2xl">
            {kpiToday.totalInFormatted}
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              {kpiToday.inCount} giao dịch ghi có
            </span>
            {inChangePercent !== null ? (
              <Badge
                variant="secondary"
                className={`gap-0.5 text-[11px] font-mono ${
                  inChangePercent >= 0
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                }`}
              >
                {inChangePercent >= 0 ? (
                  <TrendingUp className="size-3" />
                ) : (
                  <TrendingDown className="size-3" />
                )}
                {inChangePercent >= 0 ? "+" : ""}
                {inChangePercent.toFixed(1)}% vs hôm qua
              </Badge>
            ) : (
              <span className="text-[11px] text-muted-foreground">
                Mới hôm nay
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 2. Tiền ra hôm nay */}
      <Card className="border-rose-500/20 bg-gradient-to-br from-card to-rose-500/[0.04] shadow-xs">
        <CardContent className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Tiền ra hôm nay (UTC+7)
            </span>
            <div className="flex size-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <ArrowUpRight className="size-4" />
            </div>
          </div>
          <div className="font-mono text-xl font-bold tracking-tight tabular-nums text-rose-600 dark:text-rose-400 sm:text-2xl">
            {kpiToday.totalOutFormatted}
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              {kpiToday.outCount} giao dịch ghi nợ
            </span>
            {outChangePercent !== null ? (
              <Badge
                variant="secondary"
                className="gap-0.5 text-[11px] font-mono"
              >
                {outChangePercent >= 0 ? "+" : ""}
                {outChangePercent.toFixed(1)}% vs hôm qua
              </Badge>
            ) : (
              <span className="text-[11px] text-muted-foreground">
                Không phát sinh hôm qua
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 3. Dòng tiền ròng hôm nay */}
      <Card className="border-border/80 shadow-xs">
        <CardContent className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Dòng tiền ròng hôm nay
            </span>
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Scale className="size-4" />
            </div>
          </div>
          <div
            className={`font-mono text-xl font-bold tracking-tight tabular-nums sm:text-2xl ${
              isNetPositive
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {kpiToday.netFormatted}
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Tổng {kpiToday.totalCount} biến động hôm nay</span>
            <span className="font-medium">Đã trừ nội bộ</span>
          </div>
        </CardContent>
      </Card>

      {/* 4. Tổng số dư hiện tại */}
      <Card className="border-primary/25 bg-gradient-to-br from-card to-primary/[0.05] shadow-xs">
        <CardContent className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Tổng số dư hiện tại
            </span>
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <Wallet className="size-4" />
            </div>
          </div>
          <div className="font-mono text-xl font-bold tracking-tight tabular-nums text-foreground sm:text-2xl">
            {kpiToday.currentBalanceFormatted}
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {activeAccountsCount > 0
                ? `${activeAccountsCount} tài khoản đang theo dõi`
                : "ACB ONE Primary"}
            </span>
            <Badge variant="outline" className="text-[10px] font-mono">
              Realtime
            </Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
