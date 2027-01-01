"use client";

import React from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { CategoryBreakdownItemDto } from "@/lib/analytics/queries";
import { formatVnd } from "@/lib/money";

export function CategoryBreakdownChart({
  items,
  grandTotalFormatted,
  emptyLabel = "Chưa phát sinh dữ liệu danh mục trong kỳ này.",
}: {
  items: CategoryBreakdownItemDto[];
  grandTotalFormatted: string;
  emptyLabel?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-60 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-12 items-center">
      <div className="h-56 md:col-span-5 relative">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={items}
              dataKey="totalNumber"
              nameKey="name"
              innerRadius={52}
              outerRadius={82}
              paddingAngle={2}
            >
              {items.map((entry, idx) => (
                <Cell
                  key={`${entry.slug}-${idx}`}
                  fill={entry.colorHex || "#64748b"}
                />
              ))}
            </Pie>
            <Tooltip
              formatter={(value) => formatVnd(Math.trunc(Number(value) || 0))}
              contentStyle={{
                borderRadius: "10px",
                fontSize: "12px",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] text-muted-foreground">Tổng cộng</span>
          <span className="font-mono text-xs font-bold tabular-nums">
            {grandTotalFormatted}
          </span>
        </div>
      </div>

      <div className="space-y-2.5 md:col-span-7">
        {items.map((cat) => (
          <div key={cat.slug} className="space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-medium truncate">
                <span
                  className="size-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: cat.colorHex }}
                />
                <span className="truncate">{cat.name}</span>
                <span className="text-[11px] text-muted-foreground">
                  ({cat.txCount} GD)
                </span>
              </span>
              <span className="font-mono font-semibold tabular-nums shrink-0">
                {cat.totalFormatted}{" "}
                <span className="text-muted-foreground font-normal">
                  ({cat.percentage.toFixed(1)}%)
                </span>
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(Math.max(cat.percentage, 2), 100)}%`,
                  backgroundColor: cat.colorHex,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
