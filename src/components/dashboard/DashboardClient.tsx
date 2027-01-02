"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type {
  CashflowSummaryDto,
  TransactionItemDto,
} from "@/lib/analytics/queries";
import { formatVnd } from "@/lib/money";
import {
  clearAllClientCache,
  getClientCache,
  setClientCache,
} from "@/lib/client-cache";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { getVnPresetRange, type DatePreset } from "@/lib/timezone";
import { useAiDrawer } from "@/components/ai/ai-drawer-context";
import {
  FilterBar,
  type DashboardFilterState,
} from "@/components/dashboard/FilterBar";
import { KpiCards } from "@/components/dashboard/KpiCards";
import { SelectionSummaryBanner } from "@/components/dashboard/SelectionSummaryBanner";
import { TransactionFeed } from "@/components/dashboard/TransactionFeed";
import { TransactionDetailDrawer } from "@/components/transactions/TransactionDetailDrawer";
import { Button } from "@/components/ui/button";

export interface DashboardInitialPayload {
  dbConfigured: boolean;
  enableDevSimulator: boolean;
  filterRange: {
    dateFrom: string | null;
    dateTo: string | null;
  };
  kpiToday: CashflowSummaryDto;
  inChangeVsYesterdayPercent: number | null;
  outChangeVsYesterdayPercent: number | null;
  filteredSummary: {
    totalInVnd: string;
    totalOutVnd: string;
    netVnd: string;
    totalInFormatted: string;
    totalOutFormatted: string;
    netFormatted: string;
    inCount: number;
    outCount: number;
    totalCount: number;
  };
  items: TransactionItemDto[];
  metadata: {
    accounts: Array<{
      id: string;
      bankCode: string;
      bankName: string;
      accountNumber: string;
      displayName: string;
      currentBalanceFormatted: string;
    }>;
    categories: Array<{
      id: string;
      slug: string;
      name: string;
      direction: string;
      colorHex: string;
    }>;
  };
}

interface RangeCacheEntry {
  filterRange: { dateFrom: string | null; dateTo: string | null };
  kpiToday: CashflowSummaryDto;
  inChangeVsYesterdayPercent: number | null;
  outChangeVsYesterdayPercent: number | null;
  items: TransactionItemDto[];
  metadata: DashboardInitialPayload["metadata"];
}

function getRangeCacheKey(filters: Pick<DashboardFilterState, "preset" | "dateFrom" | "dateTo">): string {
  if (filters.preset === "all") return "all";
  if (filters.preset === "custom") {
    return `custom:${filters.dateFrom}:${filters.dateTo}`;
  }
  return `preset:${filters.preset}`;
}

function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase();
}

export function DashboardClient({
  initialData,
}: {
  initialData: DashboardInitialPayload;
}) {
  const { openDrawer } = useAiDrawer();
  const defaultRange = getVnPresetRange("7d");

  const [data, setData] = useState<DashboardInitialPayload>(initialData);
  const [loading, setLoading] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [selectedTx, setSelectedTx] = useState<TransactionItemDto | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const [filters, setFilters] = useState<DashboardFilterState>({
    preset: "7d",
    dateFrom: initialData.filterRange.dateFrom ?? defaultRange.dateFrom,
    dateTo: initialData.filterRange.dateTo ?? defaultRange.dateTo,
    direction: "all",
    bankAccountId: "all",
    categoryId: "all",
    query: "",
    includeInternal: false,
  });

  const filtersRef = useRef(filters);
  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  // Client-side shared SWR cache for 0ms preset & tab switching
  const abortControllerRef = useRef<AbortController | null>(null);
  const metadataRef = useRef(initialData.metadata);
  useEffect(() => {
    metadataRef.current = data.metadata;
  }, [data.metadata]);

  useEffect(() => {
    const key = "dashboard:preset:7d";
    if (!getClientCache(key)) {
      setClientCache<RangeCacheEntry>(key, {
        filterRange: initialData.filterRange,
        kpiToday: initialData.kpiToday,
        inChangeVsYesterdayPercent: initialData.inChangeVsYesterdayPercent,
        outChangeVsYesterdayPercent: initialData.outChangeVsYesterdayPercent,
        items: initialData.items,
        metadata: initialData.metadata,
      });
    }
  }, [initialData]);

  const fetchRangeData = useCallback(
    async (
      rangeFilters: Pick<DashboardFilterState, "preset" | "dateFrom" | "dateTo">,
      options?: { silent?: boolean; forceRefresh?: boolean }
    ) => {
      const cacheKey = `dashboard:${getRangeCacheKey(rangeFilters)}`;
      const cached = getClientCache<RangeCacheEntry>(cacheKey);

      // Show cached data instantly while optionally revalidating in background
      if (cached && !options?.forceRefresh) {
        setData((prev) => ({
          ...prev,
          filterRange: cached.filterRange,
          kpiToday: cached.kpiToday,
          inChangeVsYesterdayPercent: cached.inChangeVsYesterdayPercent,
          outChangeVsYesterdayPercent: cached.outChangeVsYesterdayPercent,
          items: cached.items,
          metadata: cached.metadata,
        }));
        if (options?.silent) return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      if (!cached && !options?.silent) {
        setLoading(true);
      }

      try {
        const params = new URLSearchParams();
        if (rangeFilters.preset === "all") {
          params.set("preset", "all");
        } else if (rangeFilters.preset === "custom") {
          if (rangeFilters.dateFrom) params.set("dateFrom", rangeFilters.dateFrom);
          if (rangeFilters.dateTo) params.set("dateTo", rangeFilters.dateTo);
        } else {
          params.set("preset", rangeFilters.preset);
        }
        // Always include internal transfers in the cached range dataset so toggling is 0ms instant
        params.set("includeInternal", "true");
        params.set("limit", "500");

        const res = await fetch(`/api/transactions?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = await res.json();

        const entry: RangeCacheEntry = {
          filterRange: json.filterRange,
          kpiToday: json.kpiToday,
          inChangeVsYesterdayPercent: json.inChangeVsYesterdayPercent,
          outChangeVsYesterdayPercent: json.outChangeVsYesterdayPercent,
          items: json.items,
          metadata: json.metadata ?? metadataRef.current,
        };
        setClientCache(cacheKey, entry);

        // Only update visible state if user is still viewing this range
        if (`dashboard:${getRangeCacheKey(filtersRef.current)}` === cacheKey) {
          setData((prev) => ({
            ...prev,
            dbConfigured: json.dbConfigured,
            filterRange: entry.filterRange,
            kpiToday: entry.kpiToday,
            inChangeVsYesterdayPercent: entry.inChangeVsYesterdayPercent,
            outChangeVsYesterdayPercent: entry.outChangeVsYesterdayPercent,
            items: entry.items,
            metadata: json.metadata ?? prev.metadata,
          }));
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== "AbortError") {
          console.warn("[Dashboard] Fetch range failed:", err);
        }
      } finally {
        if (abortControllerRef.current === controller) {
          setLoading(false);
        }
      }
    },
    []
  );

  // Instant 0ms client-side filtering & exact BigInt VND summation for direction, account, category, search & internal toggle
  const { visibleItems, visibleSummary } = useMemo(() => {
    const qRaw = filters.query.trim();
    const qNorm = normalizeSearchText(qRaw);
    const qDigits = qRaw.replace(/[^0-9]/g, "");

    const filtered = data.items.filter((tx) => {
      if (!filters.includeInternal && tx.isInternalTransfer) return false;
      if (tx.isExcluded) return false;
      if (filters.direction !== "all" && tx.direction !== filters.direction) {
        return false;
      }
      if (
        filters.bankAccountId !== "all" &&
        tx.bankAccountId !== filters.bankAccountId
      ) {
        return false;
      }
      if (
        filters.categoryId !== "all" &&
        tx.categoryId !== filters.categoryId
      ) {
        return false;
      }
      if (qNorm) {
        const haystack = normalizeSearchText(
          [
            tx.counterpartyDisplayName,
            tx.counterpartyRaw,
            tx.cleanContent,
            tx.rawContent,
            tx.referenceCode,
            tx.personalNote,
          ]
            .filter(Boolean)
            .join(" ")
        );
        const matchesText = haystack.includes(qNorm);
        const matchesAmount = qDigits.length >= 3 && tx.amountVnd.includes(qDigits);
        if (!matchesText && !matchesAmount) return false;
      }
      return true;
    });

    let totalIn = 0n;
    let totalOut = 0n;
    let inCount = 0;
    let outCount = 0;

    for (const tx of filtered) {
      const amt = BigInt(tx.amountVnd);
      if (tx.direction === "in") {
        totalIn += amt;
        inCount += 1;
      } else {
        totalOut += amt;
        outCount += 1;
      }
    }

    const net = totalIn - totalOut;

    return {
      visibleItems: filtered,
      visibleSummary: {
        totalInVnd: totalIn.toString(),
        totalOutVnd: totalOut.toString(),
        netVnd: net.toString(),
        totalInFormatted: formatVnd(totalIn, { showSign: true }),
        totalOutFormatted: formatVnd(-totalOut),
        netFormatted: formatVnd(net, { showSign: true }),
        inCount,
        outCount,
        totalCount: inCount + outCount,
      },
    };
  }, [
    data.items,
    filters.direction,
    filters.bankAccountId,
    filters.categoryId,
    filters.query,
    filters.includeInternal,
  ]);

  // Fetch only when the date range actually changes (never on direction/category/search clicks!)
  const rangeKey = getRangeCacheKey(filters);
  const lastFetchedRangeKeyRef = useRef<string>("preset:7d");
  useEffect(() => {
    if (rangeKey === lastFetchedRangeKeyRef.current) return;
    lastFetchedRangeKeyRef.current = rangeKey;
    void fetchRangeData({
      preset: filters.preset,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
    });
  }, [rangeKey, filters.preset, filters.dateFrom, filters.dateTo, fetchRangeData]);

  // Supabase Realtime subscription on `transactions` INSERT
  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    if (!supabase) return;

    const channel = supabase
      .channel("bankpulse-realtime-transactions")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "transactions",
        },
        (payload) => {
          const newRow = payload.new as {
            direction?: "in" | "out";
            amount_vnd?: string | number;
            counterparty_raw?: string | null;
            clean_content?: string | null;
          };

          const dir = newRow.direction === "out" ? "out" : "in";
          const formattedAmt = newRow.amount_vnd
            ? formatVnd(String(newRow.amount_vnd), {
                direction: dir,
                showSign: true,
              })
            : "";
          const sender =
            newRow.counterparty_raw || newRow.clean_content || "ACB ONE";

          toast.success(
            dir === "in"
              ? `💰 ${formattedAmt} từ ${sender}`
              : `💸 ${formattedAmt} • ${sender}`
          );

          clearAllClientCache();
          void fetchRangeData(filtersRef.current, { forceRefresh: true });
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchRangeData]);

  function handlePresetChange(preset: DatePreset | "custom" | "all") {
    if (preset === "all") {
      setFilters((prev) => ({
        ...prev,
        preset: "all",
        dateFrom: "",
        dateTo: "",
      }));
      return;
    }
    if (preset === "custom") {
      const fallback = getVnPresetRange("7d");
      setFilters((prev) => ({
        ...prev,
        preset: "custom",
        dateFrom: prev.dateFrom || fallback.dateFrom,
        dateTo: prev.dateTo || fallback.dateTo,
      }));
      return;
    }
    const r = getVnPresetRange(preset);
    setFilters((prev) => ({
      ...prev,
      preset,
      dateFrom: r.dateFrom,
      dateTo: r.dateTo,
    }));
  }

  function handlePatchFilters(patch: Partial<DashboardFilterState>) {
    setFilters((prev) => ({ ...prev, ...patch }));
  }

  function handleResetFilters() {
    const r = getVnPresetRange("7d");
    setFilters({
      preset: "7d",
      dateFrom: r.dateFrom,
      dateTo: r.dateTo,
      direction: "all",
      bankAccountId: "all",
      categoryId: "all",
      query: "",
      includeInternal: false,
    });
  }

  async function handleQuickChangeCategory(txId: string, newCategoryId: string) {
    const targetCat = data.metadata.categories.find(
      (c) => c.id === newCategoryId
    );
    // Optimistic UI update (also invalidates cache so switches stay accurate)
    setData((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === txId
          ? {
              ...item,
              categoryId: newCategoryId,
              categoryName: targetCat?.name ?? item.categoryName,
              categoryColorHex: targetCat?.colorHex ?? item.categoryColorHex,
            }
          : item
      ),
    }));
    clearAllClientCache();

    try {
      const res = await fetch(`/api/transactions/${txId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryId: newCategoryId }),
      });
      if (!res.ok) throw new Error("Cập nhật danh mục thất bại");
      toast.success(`Đã gắn nhãn: ${targetCat?.name ?? "Danh mục mới"}`);
    } catch {
      toast.error("Không thể đổi danh mục");
      void fetchRangeData(filters, { forceRefresh: true });
    }
  }

  async function handleSimulateAcbWebhook() {
    setSimulating(true);
    try {
      const preset = Math.random() > 0.35 ? "random_in" : "random_out";
      const res = await fetch("/api/dev/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preset }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Không thể bắn webhook giả lập");
      }
      toast.success(
        `Đã bắn Email ACB ONE mẫu (${json.duplicate ? "Trùng lặp" : "Giao dịch mới"})`
      );
      clearAllClientCache();
      await fetchRangeData(filters, { forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Lỗi mô phỏng Email ACB"
      );
    } finally {
      setSimulating(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Dòng tiền & Biến động số dư
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Theo dõi trực tiếp ACB ONE (`mailalert@acb.com.vn`), cộng tổng tức
            thời theo bộ lọc và đối soát bằng SQL.
          </p>
        </div>

        <Button
          type="button"
          onClick={() =>
            openDrawer(
              "Hôm nay tổng tiền vào/ra là bao nhiêu và gồm những ai?"
            )
          }
          className="self-start sm:self-auto gap-2 shadow-sm"
        >
          <Sparkles className="size-4" />
          Hỏi AI thu chi hôm nay
        </Button>
      </div>

      {/* Database Setup Hint if .env.local has no DATABASE_URL yet */}
      {!data.dbConfigured && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
          <AlertCircle className="size-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">
              Chưa kết nối DATABASE_URL trong .env.local
            </p>
            <p className="opacity-90">
              Hệ thống đang hiển thị giao diện ở chế độ chờ cấu hình. Hãy làm
              theo 4 bước trong file{" "}
              <code className="font-mono font-semibold">SETUP_AND_TEST.md</code>{" "}
              (chạy <code className="font-mono">pnpm db:push</code> &{" "}
              <code className="font-mono">pnpm db:seed:demo</code>) để nạp ngay 60
              ngày dữ liệu mẫu ACB ONE.
            </p>
          </div>
        </div>
      )}

      {/* 4 KPI Strip Cards */}
      <KpiCards
        kpiToday={data.kpiToday}
        inChangePercent={data.inChangeVsYesterdayPercent}
        outChangePercent={data.outChangeVsYesterdayPercent}
        activeAccountsCount={data.metadata.accounts.length}
      />

      {/* Smart Filter Bar */}
      <FilterBar
        filters={filters}
        accounts={data.metadata.accounts}
        categories={data.metadata.categories}
        enableDevSimulator={data.enableDevSimulator}
        simulating={simulating}
        onPresetChange={handlePresetChange}
        onPatchFilters={handlePatchFilters}
        onResetFilters={handleResetFilters}
        onSimulateAcbWebhook={handleSimulateAcbWebhook}
      />

      {/* Live Filtered Summary Banner */}
      <SelectionSummaryBanner
        dateFrom={data.filterRange.dateFrom}
        dateTo={data.filterRange.dateTo}
        summary={visibleSummary}
        activeQuery={filters.query}
      />

      {/* Daily-Grouped Transaction Feed */}
      <TransactionFeed
        items={visibleItems}
        categories={data.metadata.categories}
        loading={loading}
        onSelectTransaction={(tx) => {
          setSelectedTx(tx);
          setDetailOpen(true);
        }}
        onQuickChangeCategory={handleQuickChangeCategory}
      />

      {/* Slide-over Transaction Detail Drawer */}
      <TransactionDetailDrawer
        transaction={selectedTx}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        categories={data.metadata.categories}
        onUpdated={() => {
          clearAllClientCache();
          void fetchRangeData(filters, { forceRefresh: true });
        }}
      />
    </div>
  );
}
