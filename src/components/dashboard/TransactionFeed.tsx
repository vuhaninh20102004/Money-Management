"use client";

import React, { useMemo } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  EyeOff,
  Inbox,
  StickyNote,
} from "lucide-react";
import type { TransactionItemDto } from "@/lib/analytics/queries";
import { formatVnd } from "@/lib/money";
import { formatVnTime, getVnPresetRange } from "@/lib/timezone";
import { Badge } from "@/components/ui/badge";
import { QuickCategoryBadge } from "@/components/transactions/QuickCategoryBadge";

interface CategoryOption {
  id: string;
  slug: string;
  name: string;
  direction: string;
  colorHex: string;
}

interface TransactionFeedProps {
  items: TransactionItemDto[];
  categories: CategoryOption[];
  loading: boolean;
  onSelectTransaction: (tx: TransactionItemDto) => void;
  onQuickChangeCategory: (txId: string, newCategoryId: string) => void;
}

function formatDayGroupTitle(vnDateKey: string): string {
  const todayKey = getVnPresetRange("today").dateFrom;
  const yesterdayKey = getVnPresetRange("yesterday").dateFrom;
  const [yyyy, mm, dd] = vnDateKey.split("-");
  const formatted = `${dd}/${mm}/${yyyy}`;

  if (vnDateKey === todayKey) {
    return `Hôm nay — ${formatted}`;
  }
  if (vnDateKey === yesterdayKey) {
    return `Hôm qua — ${formatted}`;
  }
  return `Ngày ${formatted}`;
}

export function TransactionFeed({
  items,
  categories,
  loading,
  onSelectTransaction,
  onQuickChangeCategory,
}: TransactionFeedProps) {
  const groupedDays = useMemo(() => {
    const groups = new Map<
      string,
      {
        dateKey: string;
        inSubtotal: bigint;
        outSubtotal: bigint;
        rows: TransactionItemDto[];
      }
    >();

    for (const tx of items) {
      let group = groups.get(tx.vnDateKey);
      if (!group) {
        group = {
          dateKey: tx.vnDateKey,
          inSubtotal: 0n,
          outSubtotal: 0n,
          rows: [],
        };
        groups.set(tx.vnDateKey, group);
      }
      group.rows.push(tx);

      if (!tx.isExcluded && !tx.isInternalTransfer) {
        const amt = BigInt(tx.amountVnd);
        if (tx.direction === "in") {
          group.inSubtotal += amt;
        } else {
          group.outSubtotal += amt;
        }
      }
    }

    return Array.from(groups.values());
  }, [items]);

  if (loading && items.length === 0) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
        Đang tải danh sách giao dịch từ PostgreSQL...
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-card/60 py-14 px-4 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground mb-3">
          <Inbox className="size-6" />
        </div>
        <h3 className="text-sm font-semibold">
          Không có giao dịch nào khớp bộ lọc hiện tại
        </h3>
        <p className="mt-1 max-w-md text-xs text-muted-foreground">
          Thử mở rộng khoảng ngày hoặc xóa từ khóa tìm kiếm để xem các giao dịch
          khác.
        </p>
      </div>
    );
  }

  return (
    <div className={`space-y-4 transition-opacity duration-150 ${loading ? "opacity-70" : "opacity-100"}`}>
      {groupedDays.map((group) => (
        <div
          key={group.dateKey}
          className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-2xs"
        >
          {/* Daily Group Header with exact day In/Out Subtotals */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/45 px-4 py-2.5 text-xs">
            <span className="font-semibold text-foreground">
              {formatDayGroupTitle(group.dateKey)}
            </span>

            <div className="flex items-center gap-3 font-mono tabular-nums">
              {group.inSubtotal > 0n && (
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                  +{formatVnd(group.inSubtotal)}
                </span>
              )}
              {group.outSubtotal > 0n && (
                <span className="text-rose-600 dark:text-rose-400 font-medium">
                  -{formatVnd(group.outSubtotal)}
                </span>
              )}
            </div>
          </div>

          {/* Transactions in Day */}
          <div className="divide-y divide-border/60">
            {group.rows.map((tx) => {
              const isIn = tx.direction === "in";
              const senderTitle =
                tx.counterpartyDisplayName ||
                tx.cleanContent ||
                tx.rawContent;

              return (
                <div
                  key={tx.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectTransaction(tx)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectTransaction(tx);
                    }
                  }}
                  className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40 cursor-pointer ${
                    tx.isExcluded ? "opacity-55" : ""
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ${
                        isIn
                          ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                          : "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {isIn ? (
                        <ArrowDownLeft className="size-4" />
                      ) : (
                        <ArrowUpRight className="size-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-sm line-clamp-2 break-words sm:line-clamp-none sm:truncate sm:max-w-md">
                          {senderTitle}
                        </span>

                        <Badge
                          variant="outline"
                          className="h-4.5 px-1.5 text-[10px] font-mono"
                        >
                          {tx.bankCode}
                        </Badge>

                        <QuickCategoryBadge
                          categoryId={tx.categoryId}
                          categoryName={tx.categoryName}
                          categoryColorHex={tx.categoryColorHex}
                          txDirection={tx.direction}
                          categories={categories}
                          onSelectCategory={(newCatId) =>
                            onQuickChangeCategory(tx.id, newCatId)
                          }
                        />

                        {tx.isInternalTransfer && (
                          <Badge
                            variant="secondary"
                            className="h-4.5 gap-0.5 px-1.5 text-[10px]"
                          >
                            <ArrowLeftRight className="size-2.5" />
                            Nội bộ
                          </Badge>
                        )}

                        {tx.isExcluded && (
                          <Badge
                            variant="secondary"
                            className="h-4.5 gap-0.5 px-1.5 text-[10px]"
                          >
                            <EyeOff className="size-2.5" />
                            Đã ẩn thống kê
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-col gap-0.5 text-xs text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
                        <span className="font-mono text-[11px] shrink-0">
                          {formatVnTime(tx.occurredAt)}
                        </span>
                        <span className="hidden sm:inline">•</span>
                        <span className="line-clamp-3 break-words sm:line-clamp-none sm:truncate sm:max-w-lg">
                          {tx.cleanContent || tx.rawContent}
                        </span>
                        {tx.personalNote && (
                          <span className="inline-flex w-fit items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-[11px] text-accent-foreground">
                            <StickyNote className="size-2.5" />
                            {tx.personalNote}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Side Amount & Balance After */}
                  <div className="text-right shrink-0 space-y-0.5">
                    <div
                      className={`font-mono text-sm sm:text-base font-bold tabular-nums ${
                        isIn
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {tx.amountFormatted}
                    </div>
                    {tx.balanceAfterFormatted && (
                      <div className="hidden sm:block font-mono text-[11px] tabular-nums text-muted-foreground">
                        SD: {tx.balanceAfterFormatted}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
