"use client";

import React from "react";
import {
  CalendarDays,
  Plus,
  RotateCcw,
  Search,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import type { DatePreset } from "@/lib/timezone";

export interface DashboardFilterState {
  preset: DatePreset | "custom" | "all";
  dateFrom: string;
  dateTo: string;
  direction: "all" | "in" | "out";
  bankAccountId: string;
  categoryId: string;
  query: string;
  includeInternal: boolean;
}

interface FilterBarProps {
  filters: DashboardFilterState;
  accounts: Array<{
    id: string;
    bankCode: string;
    displayName: string;
  }>;
  categories: Array<{
    id: string;
    name: string;
    direction: string;
  }>;
  enableDevSimulator: boolean;
  simulating: boolean;
  onPresetChange: (preset: DatePreset | "custom" | "all") => void;
  onPatchFilters: (patch: Partial<DashboardFilterState>) => void;
  onResetFilters: () => void;
  onOpenManualModal: () => void;
  onSimulateAcbWebhook: () => void;
}

const PRESET_BUTTONS: Array<{
  key: DatePreset | "all";
  label: string;
}> = [
  { key: "today", label: "Hôm nay" },
  { key: "yesterday", label: "Hôm qua" },
  { key: "7d", label: "7 ngày" },
  { key: "this_month", label: "Tháng này" },
  { key: "last_month", label: "Tháng trước" },
  { key: "all", label: "Tất cả" },
];

export function FilterBar({
  filters,
  accounts,
  categories,
  enableDevSimulator,
  simulating,
  onPresetChange,
  onPatchFilters,
  onResetFilters,
  onOpenManualModal,
  onSimulateAcbWebhook,
}: FilterBarProps) {
  return (
    <div className="rounded-xl border border-border/80 bg-card p-3.5 shadow-xs space-y-3">
      {/* Row 1: Quick Date Presets + Simulator / Manual Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESET_BUTTONS.map((p) => {
            const active = filters.preset === p.key;
            return (
              <Button
                key={p.key}
                type="button"
                size="sm"
                variant={active ? "default" : "outline"}
                onClick={() => onPresetChange(p.key)}
                className="h-7 px-2.5 text-xs font-medium"
              >
                {p.label}
              </Button>
            );
          })}
          <Button
            type="button"
            size="sm"
            variant={filters.preset === "custom" ? "default" : "outline"}
            onClick={() => onPresetChange("custom")}
            className="h-7 gap-1 px-2.5 text-xs font-medium"
          >
            <CalendarDays className="size-3.5" />
            Tùy chọn ngày
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {enableDevSimulator && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={simulating}
              onClick={onSimulateAcbWebhook}
              className="h-7 gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
            >
              <Zap className="size-3.5" />
              {simulating ? "Đang bắn..." : "Giả lập Email ACB"}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onOpenManualModal}
            className="h-7 gap-1 text-xs"
          >
            <Plus className="size-3.5" />
            Ghi giao dịch
          </Button>
        </div>
      </div>

      {/* Custom Date Range Picker row when active */}
      {filters.preset === "custom" && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/50 p-2.5 text-xs">
          <span className="font-medium text-muted-foreground">Từ ngày:</span>
          <Input
            type="date"
            value={filters.dateFrom}
            onChange={(e) =>
              onPatchFilters({ preset: "custom", dateFrom: e.target.value })
            }
            className="h-7 w-38 text-xs font-mono"
          />
          <span className="font-medium text-muted-foreground">Đến ngày:</span>
          <Input
            type="date"
            value={filters.dateTo}
            onChange={(e) =>
              onPatchFilters({ preset: "custom", dateTo: e.target.value })
            }
            className="h-7 w-38 text-xs font-mono"
          />
        </div>
      )}

      {/* Row 2: Search + Direction + Bank + Category + Internal Toggle */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
        {/* Search Input */}
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Tìm người gửi, nội dung, mã FT, số tiền..."
            value={filters.query}
            onChange={(e) => onPatchFilters({ query: e.target.value })}
            className="h-8 pl-8 text-xs"
          />
        </div>

        {/* Direction Segmented Control */}
        <div className="flex items-center rounded-lg border bg-muted/40 p-0.5 md:col-span-3">
          {(
            [
              { value: "all", label: "Tất cả" },
              { value: "in", label: "Tiền vào (+)" },
              { value: "out", label: "Tiền ra (-)" },
            ] as const
          ).map((dir) => (
            <button
              key={dir.value}
              type="button"
              onClick={() => onPatchFilters({ direction: dir.value })}
              className={`flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                filters.direction === dir.value
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {dir.label}
            </button>
          ))}
        </div>

        {/* Bank Account Filter */}
        <div className="md:col-span-2">
          <select
            aria-label="Lọc ngân hàng"
            value={filters.bankAccountId}
            onChange={(e) => onPatchFilters({ bankAccountId: e.target.value })}
            className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-xs outline-none focus-visible:border-ring"
          >
            <option value="all">Mọi tài khoản</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.bankCode} • {acc.displayName}
              </option>
            ))}
          </select>
        </div>

        {/* Category Filter */}
        <div className="md:col-span-3 flex items-center gap-2">
          <select
            aria-label="Lọc danh mục"
            value={filters.categoryId}
            onChange={(e) => onPatchFilters({ categoryId: e.target.value })}
            className="h-8 flex-1 rounded-lg border border-input bg-background px-2.5 text-xs outline-none focus-visible:border-ring"
          >
            <option value="all">Mọi danh mục</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onResetFilters}
            title="Đặt lại bộ lọc"
          >
            <RotateCcw className="size-3.5" />
          </Button>
        </div>
      </div>

      {/* Row 3: Internal Transfer toggle */}
      <div className="flex items-center justify-between border-t border-border/50 pt-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <Switch
            id="toggle-internal"
            size="sm"
            checked={filters.includeInternal}
            onCheckedChange={(checked) =>
              onPatchFilters({ includeInternal: Boolean(checked) })
            }
          />
          <Label
            htmlFor="toggle-internal"
            className="cursor-pointer text-xs text-muted-foreground"
          >
            Tính cả giao dịch chuyển khoản nội bộ giữa các tài khoản cá nhân
          </Label>
        </div>
      </div>
    </div>
  );
}
