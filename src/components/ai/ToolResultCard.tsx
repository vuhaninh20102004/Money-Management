"use client";

import React from "react";
import { CheckCircle2, Database, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface ToolPartShape {
  type: string;
  state?: string;
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
}

const TOOL_LABELS: Record<string, string> = {
  "tool-getCashflowSummary": "SQL Tổng hợp Thu Chi",
  "tool-searchTransactions": "SQL Tìm & Cộng Giao dịch",
  "tool-getCounterpartyStats": "SQL Thống kê Người gửi / Đối tác",
  "tool-getCategoryBreakdown": "SQL Tỷ trọng Danh mục",
  "tool-comparePeriods": "SQL So sánh 2 Kỳ",
};

export function ToolResultCard({ part }: { part: ToolPartShape }) {
  const label = TOOL_LABELS[part.type] ?? part.type.replace(/^tool-/, "SQL ");
  const isDone =
    part.state === "output-available" || Boolean(part.output !== undefined);
  const out = (part.output ?? {}) as Record<string, unknown>;

  return (
    <div className="my-1.5 rounded-lg border border-primary/20 bg-muted/45 p-2.5 text-xs space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
          <Database className="size-3.5 text-primary" />
          {label}
        </span>
        <Badge variant="outline" className="text-[10px] gap-1 font-mono">
          {isDone ? (
            <>
              <CheckCircle2 className="size-2.5 text-emerald-500" />
              SQL Verified
            </>
          ) : (
            <>
              <Loader2 className="size-2.5 animate-spin text-primary" />
              Đang truy vấn...
            </>
          )}
        </Badge>
      </div>

      {/* Mini KPI rendering depending on tool output shape */}
      {isDone && part.type === "tool-getCashflowSummary" && (
        <div className="grid grid-cols-3 gap-1.5 rounded-md bg-background/80 p-2 font-mono text-[11px] tabular-nums">
          <div>
            <span className="block text-[10px] text-muted-foreground">
              Tiền vào
            </span>
            <strong className="text-emerald-600 dark:text-emerald-400">
              {String(out.totalInFormatted ?? "0 đ")}
            </strong>
          </div>
          <div>
            <span className="block text-[10px] text-muted-foreground">
              Tiền ra
            </span>
            <strong className="text-rose-600 dark:text-rose-400">
              {String(out.totalOutFormatted ?? "0 đ")}
            </strong>
          </div>
          <div>
            <span className="block text-[10px] text-muted-foreground">
              Ròng
            </span>
            <strong>{String(out.netFormatted ?? "0 đ")}</strong>
          </div>
        </div>
      )}

      {isDone &&
        part.type === "tool-searchTransactions" &&
        Boolean(out.summary) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-background/80 px-2.5 py-1.5 font-mono text-[11px] tabular-nums">
            <span>
              Khớp:{" "}
              <strong>
                {String(
                  (out.summary as Record<string, unknown>).totalCount ?? 0
                )}{" "}
                GD
              </strong>
            </span>
            <span className="text-emerald-600 dark:text-emerald-400">
              {String(
                (out.summary as Record<string, unknown>).totalInFormatted ?? ""
              )}
            </span>
            <span className="text-rose-600 dark:text-rose-400">
              {String(
                (out.summary as Record<string, unknown>).totalOutFormatted ?? ""
              )}
            </span>
          </div>
        )}

      {isDone &&
        part.type === "tool-getCounterpartyStats" &&
        Array.isArray(out.items) && (
          <div className="space-y-1 rounded-md bg-background/80 p-2 text-[11px]">
            {(out.items as Array<Record<string, unknown>>)
              .slice(0, 4)
              .map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 font-mono tabular-nums"
                >
                  <span className="truncate font-sans font-medium">
                    {idx + 1}. {String(item.displayName ?? "")} ({String(item.txCount ?? 0)} lần)
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 shrink-0">
                    {String(item.totalInFormatted ?? item.netFormatted ?? "")}
                  </span>
                </div>
              ))}
          </div>
        )}

      {isDone &&
        part.type === "tool-getCategoryBreakdown" &&
        Array.isArray(out.items) && (
          <div className="space-y-1 rounded-md bg-background/80 p-2 text-[11px]">
            {(out.items as Array<Record<string, unknown>>)
              .slice(0, 4)
              .map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 font-mono tabular-nums"
                >
                  <span className="truncate font-sans">
                    {String(item.name ?? "")} ({String(item.percentage ?? 0)}%)
                  </span>
                  <span className="font-semibold shrink-0">
                    {String(item.totalFormatted ?? "")}
                  </span>
                </div>
              ))}
          </div>
        )}

      {isDone && part.type === "tool-comparePeriods" && (
        <div className="grid grid-cols-2 gap-2 rounded-md bg-background/80 p-2 font-mono text-[11px] tabular-nums">
          <div>
            <span className="block text-[10px] text-muted-foreground">
              Chênh lệch Thu
            </span>
            <strong className="text-emerald-600 dark:text-emerald-400">
              {String(out.diffInFormatted ?? "0 đ")}
            </strong>
          </div>
          <div>
            <span className="block text-[10px] text-muted-foreground">
              Chênh lệch Chi
            </span>
            <strong className="text-rose-600 dark:text-rose-400">
              {String(out.diffOutFormatted ?? "0 đ")}
            </strong>
          </div>
        </div>
      )}
    </div>
  );
}
