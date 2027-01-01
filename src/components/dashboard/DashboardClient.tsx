"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type {
  CashflowSummaryDto,
  TransactionItemDto,
} from "@/lib/analytics/queries";
import { formatVnd } from "@/lib/money";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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

  const [manualOpen, setManualOpen] = useState(false);
  const [manualDirection, setManualDirection] = useState<"in" | "out">("in");
  const [manualAmount, setManualAmount] = useState("");
  const [manualSender, setManualSender] = useState("");
  const [manualContent, setManualContent] = useState("");
  const [manualSaving, setManualSaving] = useState(false);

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

  const fetchDashboardData = useCallback(
    async (activeFilters: DashboardFilterState) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (activeFilters.preset === "all") {
          params.set("preset", "all");
        } else if (activeFilters.preset === "custom") {
          if (activeFilters.dateFrom)
            params.set("dateFrom", activeFilters.dateFrom);
          if (activeFilters.dateTo) params.set("dateTo", activeFilters.dateTo);
        } else {
          params.set("preset", activeFilters.preset);
        }

        if (activeFilters.direction !== "all") {
          params.set("direction", activeFilters.direction);
        }
        if (activeFilters.bankAccountId !== "all") {
          params.set("bankAccountId", activeFilters.bankAccountId);
        }
        if (activeFilters.categoryId !== "all") {
          params.set("categoryId", activeFilters.categoryId);
        }
        if (activeFilters.query.trim()) {
          params.set("query", activeFilters.query.trim());
        }
        if (activeFilters.includeInternal) {
          params.set("includeInternal", "true");
        }

        const res = await fetch(`/api/transactions?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json();

        setData((prev) => ({
          ...prev,
          dbConfigured: json.dbConfigured,
          filterRange: json.filterRange,
          kpiToday: json.kpiToday,
          inChangeVsYesterdayPercent: json.inChangeVsYesterdayPercent,
          outChangeVsYesterdayPercent: json.outChangeVsYesterdayPercent,
          filteredSummary: json.filteredSummary,
          items: json.items,
          metadata: json.metadata ?? prev.metadata,
        }));
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Debounced refresh on filter state changes (skip initial mount)
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const timer = setTimeout(() => {
      void fetchDashboardData(filters);
    }, 220);
    return () => clearTimeout(timer);
  }, [filters, fetchDashboardData]);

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

          void fetchDashboardData(filtersRef.current);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchDashboardData]);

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
    // Optimistic UI update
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
      void fetchDashboardData(filters);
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
      await fetchDashboardData(filters);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Lỗi mô phỏng Email ACB"
      );
    } finally {
      setSimulating(false);
    }
  }

  async function handleCreateManualTx(e: React.FormEvent) {
    e.preventDefault();
    if (!manualAmount.trim() || !manualContent.trim()) return;
    setManualSaving(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          direction: manualDirection,
          amountVnd: manualAmount,
          counterpartyRaw: manualSender || undefined,
          rawContent: manualContent,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Không thể tạo giao dịch");
      }
      toast.success("Đã ghi nhận giao dịch mới");
      setManualOpen(false);
      setManualAmount("");
      setManualSender("");
      setManualContent("");
      await fetchDashboardData(filters);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lỗi tạo giao dịch");
    } finally {
      setManualSaving(false);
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
          onClick={() => openDrawer("Hôm nay tổng tiền vào/ra là bao nhiêu và gồm những ai?")}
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
        onOpenManualModal={() => setManualOpen(true)}
        onSimulateAcbWebhook={handleSimulateAcbWebhook}
      />

      {/* Live Filtered Summary Banner */}
      <SelectionSummaryBanner
        dateFrom={data.filterRange.dateFrom}
        dateTo={data.filterRange.dateTo}
        summary={data.filteredSummary}
        activeQuery={filters.query}
      />

      {/* Daily-Grouped Transaction Feed */}
      <TransactionFeed
        items={data.items}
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
        onUpdated={() => void fetchDashboardData(filters)}
      />

      {/* Manual Transaction Creation Dialog */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ghi nhận giao dịch thủ công</DialogTitle>
            <DialogDescription>
              Bổ sung nhanh khoản thu/chi ngoài email hoặc điều chỉnh đối soát.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateManualTx} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={manualDirection === "in" ? "default" : "outline"}
                onClick={() => setManualDirection("in")}
              >
                Tiền vào (+)
              </Button>
              <Button
                type="button"
                variant={manualDirection === "out" ? "default" : "outline"}
                onClick={() => setManualDirection("out")}
              >
                Tiền ra (-)
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manual-amount">Số tiền (VND)</Label>
              <Input
                id="manual-amount"
                placeholder="VD: 500000 hoặc 1.250.000"
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value)}
                required
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manual-sender">Người gửi / Người nhận</Label>
              <Input
                id="manual-sender"
                placeholder="VD: NGUYEN VAN MINH"
                value={manualSender}
                onChange={(e) => setManualSender(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manual-content">Nội dung giao dịch</Label>
              <Input
                id="manual-content"
                placeholder="VD: Thanh toán tiền hàng đợt 2"
                value={manualContent}
                onChange={(e) => setManualContent(e.target.value)}
                required
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setManualOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={manualSaving}>
                {manualSaving && <Loader2 className="size-3.5 animate-spin" />}
                Lưu giao dịch
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
