"use client";

import React, { useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { vi } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface VnDatePickerProps {
  /** ISO date string YYYY-MM-DD */
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
}

function isoToDate(iso: string): Date | undefined {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function dateToIso(date: Date): string {
  const y = String(date.getFullYear());
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatIsoToVnDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function VnDatePicker({
  value,
  onChange,
  placeholder = "dd/mm/yyyy",
}: VnDatePickerProps) {
  const [open, setOpen] = useState(false);

  const selectedDate = useMemo(() => isoToDate(value), [value]);
  const displayLabel = value ? formatIsoToVnDate(value) : placeholder;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 justify-start gap-2 px-2.5 font-mono text-xs font-medium tabular-nums"
          />
        }
      >
        <CalendarDays className="size-3.5 text-muted-foreground" />
        <span className={value ? "text-foreground" : "text-muted-foreground"}>
          {displayLabel}
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          locale={vi}
          selected={selectedDate}
          defaultMonth={selectedDate}
          onSelect={(date) => {
            if (date) {
              onChange(dateToIso(date));
              setOpen(false);
            }
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
