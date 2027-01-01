"use client";

import React, { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import {
  AlertCircle,
  Bot,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { useAiDrawer } from "@/components/ai/ai-drawer-context";
import { QuickPromptChips } from "@/components/ai/QuickPromptChips";
import { ToolResultCard } from "@/components/ai/ToolResultCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export function AiAssistantDrawer() {
  const { isOpen, setIsOpen, initialPrompt, clearInitialPrompt } =
    useAiDrawer();
  const [input, setInput] = useState("");
  const scrollBottomRef = useRef<HTMLDivElement | null>(null);

  const { messages, sendMessage, status, error, setMessages } = useChat();

  const isBusy = status === "submitted" || status === "streaming";

  // Automatically dispatch prompt when opened via contextual "Ask AI" buttons
  useEffect(() => {
    if (isOpen && initialPrompt && !isBusy) {
      const promptToSend = initialPrompt;
      clearInitialPrompt();
      void sendMessage({ text: promptToSend });
    }
  }, [isOpen, initialPrompt, isBusy, clearInitialPrompt, sendMessage]);

  // Auto-scroll to newest message
  useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status]);

  function handleSendPrompt(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isBusy) return;
    setInput("");
    void sendMessage({ text: trimmed });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    handleSendPrompt(input);
  }

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-lg flex flex-col p-0 overflow-hidden"
      >
        <SheetHeader className="border-b px-5 py-3.5 space-y-1">
          <div className="flex items-center justify-between pr-8">
            <SheetTitle className="flex items-center gap-2 text-base">
              <div className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Sparkles className="size-3.5" />
              </div>
              <span>Trợ lý AI Tài chính</span>
              <Badge variant="secondary" className="text-[10px] font-mono">
                SQL-Verified
              </Badge>
            </SheetTitle>

            {messages.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setMessages([])}
                className="gap-1 text-xs text-muted-foreground"
              >
                <RotateCcw className="size-3" />
                Làm mới
              </Button>
            )}
          </div>
          <SheetDescription className="text-xs">
            &ldquo;AI hiểu ý, SQL tính tiền&rdquo; — mọi số liệu truy vấn trực tiếp
            từ PostgreSQL theo giờ Việt Nam (UTC+7).
          </SheetDescription>
        </SheetHeader>

        {/* Conversation Area */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="space-y-4 py-4">
              <div className="rounded-xl border bg-muted/40 p-4 space-y-2 text-xs">
                <p className="font-semibold text-foreground flex items-center gap-1.5">
                  <Bot className="size-4 text-primary" />
                  Xin chào! Tôi có thể tra cứu chính xác dòng tiền của bạn:
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  Tôi được kết nối với 5 công cụ SQL chuyên biệt để cộng tổng thu
                  chi, lọc giao dịch theo người gửi, phân tích danh mục và so
                  sánh biến động giữa các kỳ mà không bao giờ tính nhẩm sai số.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Gợi ý hỏi nhanh 1 chạm:
                </p>
                <QuickPromptChips
                  onSelectPrompt={handleSendPrompt}
                  disabled={isBusy}
                />
              </div>
            </div>
          ) : (
            messages.map((message) => {
              const isUser = message.role === "user";
              return (
                <div
                  key={message.id}
                  className={`flex items-start gap-2.5 ${
                    isUser ? "flex-row-reverse" : "flex-row"
                  }`}
                >
                  <div
                    className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg ${
                      isUser
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-foreground border"
                    }`}
                  >
                    {isUser ? (
                      <User className="size-3.5" />
                    ) : (
                      <Bot className="size-3.5 text-primary" />
                    )}
                  </div>

                  <div
                    className={`max-w-[85%] space-y-1.5 rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                      isUser
                        ? "bg-primary text-primary-foreground"
                        : "bg-card border border-border/80 text-foreground shadow-2xs"
                    }`}
                  >
                    {message.parts.map((part, idx) => {
                      if (part.type === "text") {
                        return (
                          <div
                            key={`${message.id}-text-${idx}`}
                            className="whitespace-pre-wrap break-words"
                          >
                            {part.text}
                          </div>
                        );
                      }

                      if (part.type.startsWith("tool-")) {
                        return (
                          <ToolResultCard
                            key={`${message.id}-tool-${idx}`}
                            part={part as unknown as {
                              type: string;
                              state?: string;
                              input?: Record<string, unknown>;
                              output?: Record<string, unknown>;
                            }}
                          />
                        );
                      }

                      return null;
                    })}
                  </div>
                </div>
              );
            })
          )}

          {isBusy && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground pl-2">
              <Loader2 className="size-3.5 animate-spin text-primary" />
              <span>Trợ lý AI đang đối soát dữ liệu SQL...</span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Không thể kết nối Trợ lý AI</p>
                <p className="mt-0.5 opacity-90">{error.message}</p>
              </div>
            </div>
          )}

          <div ref={scrollBottomRef} />
        </div>

        {/* Footer Quick Chips (when active conversation) + Input Form */}
        <div className="border-t bg-background p-3.5 space-y-2.5">
          {messages.length > 0 && (
            <div className="overflow-x-auto pb-0.5">
              <QuickPromptChips
                onSelectPrompt={handleSendPrompt}
                disabled={isBusy}
              />
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi về tiền vào, người chuyển, so sánh tuần/tháng..."
              disabled={isBusy}
              className="h-9 text-xs sm:text-sm"
            />
            <Button
              type="submit"
              size="icon"
              disabled={isBusy || !input.trim()}
              className="size-9 shrink-0"
              aria-label="Gửi câu hỏi"
            >
              {isBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}
