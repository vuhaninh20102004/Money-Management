"use client";

import React from "react";
import { Sparkles } from "lucide-react";

const QUICK_PROMPTS = [
  "Tổng tiền vào/ra hôm nay?",
  "Hôm nay ai đã chuyển tiền cho tôi?",
  "Top 5 người chuyển tiền nhiều nhất tháng này",
  "So sánh thu chi tuần này và tuần trước",
  "Tháng này tôi tiêu nhiều nhất vào việc gì?",
];

export function QuickPromptChips({
  onSelectPrompt,
  disabled,
}: {
  onSelectPrompt: (prompt: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {QUICK_PROMPTS.map((prompt) => (
        <button
          key={prompt}
          type="button"
          disabled={disabled}
          onClick={() => onSelectPrompt(prompt)}
          className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/[0.06] px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-primary/15 disabled:opacity-50"
        >
          <Sparkles className="size-2.5 text-primary shrink-0" />
          <span>{prompt}</span>
        </button>
      ))}
    </div>
  );
}
