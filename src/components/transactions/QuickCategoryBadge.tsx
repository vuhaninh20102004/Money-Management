"use client";

import React from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface CategoryOption {
  id: string;
  slug: string;
  name: string;
  direction: string;
  colorHex: string;
}

interface QuickCategoryBadgeProps {
  categoryId: string | null;
  categoryName: string | null;
  categoryColorHex: string | null;
  txDirection: "in" | "out";
  categories: CategoryOption[];
  onSelectCategory: (newCategoryId: string) => void;
}

export function QuickCategoryBadge({
  categoryId,
  categoryName,
  categoryColorHex,
  txDirection,
  categories,
  onSelectCategory,
}: QuickCategoryBadgeProps) {
  const color = categoryColorHex || "#94a3b8";
  const matchingCategories = categories.filter(
    (c) => c.direction === "both" || c.direction === txDirection
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        onClick={(e) => e.stopPropagation()}
        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-85 outline-none"
        style={{
          borderColor: `${color}40`,
          backgroundColor: `${color}15`,
          color,
        }}
      >
        <span
          className="size-1.5 rounded-full"
          style={{ backgroundColor: color }}
        />
        <span className="max-w-28 truncate">
          {categoryName || "Chưa phân loại"}
        </span>
        <ChevronDown className="size-2.5 opacity-70" />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="start"
        className="w-48"
        onClick={(e) => e.stopPropagation()}
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>Đổi nhanh danh mục</DropdownMenuLabel>
          {matchingCategories.map((cat) => (
            <DropdownMenuItem
              key={cat.id}
              onClick={() => onSelectCategory(cat.id)}
              className="flex items-center justify-between text-xs"
            >
              <span className="flex items-center gap-2 truncate">
                <span
                  className="size-2 rounded-full shrink-0"
                  style={{ backgroundColor: cat.colorHex }}
                />
                <span className="truncate">{cat.name}</span>
              </span>
              {cat.id === categoryId && <Check className="size-3.5 text-primary" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
