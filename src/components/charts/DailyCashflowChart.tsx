"use client";

import React from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailySeriesPointDto } from "@/lib/analytics/queries";
import { formatVnd } from "@/lib/money";

export function DailyCashflowChart({
  data,
}: {
  data: DailySeriesPointDto[];
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-72 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
        Chưa có dữ liệu giao dịch trong khoảng thời gian này.
      </div>
    );
  }

  return (
    <div className="h-80 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="currentColor"
            className="text-border opacity-50"
          />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tick={{ fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={62}
            tickFormatter={(v) =>
              formatVnd(Math.trunc(Number(v) || 0), { compact: true })
            }
          />
          <Tooltip
            formatter={(value, name) => [
              formatVnd(Math.trunc(Number(value) || 0)),
              String(name),
            ]}
            contentStyle={{
              borderRadius: "10px",
              fontSize: "12px",
              border: "1px solid rgba(148,163,184,0.3)",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
          <Bar
            dataKey="inNumber"
            name="Tiền vào (+)"
            fill="#10b981"
            radius={[5, 5, 0, 0]}
            maxBarSize={28}
          />
          <Bar
            dataKey="outNumber"
            name="Tiền ra (-)"
            fill="#f43f5e"
            radius={[5, 5, 0, 0]}
            maxBarSize={28}
          />
          <Line
            type="monotone"
            dataKey="netNumber"
            name="Dòng tiền ròng"
            stroke="#0ea5e9"
            strokeWidth={2}
            dot={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
