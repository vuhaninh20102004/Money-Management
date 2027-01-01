"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Activity,
  BarChart3,
  FileUp,
  LayoutDashboard,
  LogOut,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAiDrawer } from "@/components/ai/ai-drawer-context";
import { AiAssistantDrawer } from "@/components/ai/AiAssistantDrawer";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Tổng quan & Giao dịch",
    shortLabel: "Tổng quan",
    icon: LayoutDashboard,
  },
  {
    href: "/analytics",
    label: "Phân tích Thu Chi",
    shortLabel: "Phân tích",
    icon: BarChart3,
  },
  {
    href: "/people",
    label: "Người gửi & Đối tác",
    shortLabel: "Đối tác",
    icon: Users,
  },
  {
    href: "/import",
    label: "Nhập Sao kê & Simulator",
    shortLabel: "Sao kê",
    icon: FileUp,
  },
  {
    href: "/settings",
    label: "Cài đặt & Webhook",
    shortLabel: "Cài đặt",
    icon: Settings,
  },
];

export function AppShell({
  ownerEmail,
  children,
}: {
  ownerEmail: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const { openDrawer } = useAiDrawer();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && resolvedTheme === "dark";

  function isActive(href: string): boolean {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
        <div className="flex h-16 items-center justify-between px-5 border-b border-sidebar-border">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Activity className="size-5" />
            </div>
            <div className="leading-tight">
              <span className="font-bold tracking-tight text-sm block">
                BankPulse
              </span>
              <span className="text-[11px] text-muted-foreground">
                ACB ONE • Realtime
              </span>
            </div>
          </Link>
          <Badge
            variant="secondary"
            className="text-[10px] px-1.5 py-0 font-mono"
          >
            UTC+7
          </Badge>
        </div>

        <div className="p-3">
          <Button
            onClick={() => openDrawer()}
            className="w-full justify-between h-9 shadow-sm font-medium"
          >
            <span className="flex items-center gap-2">
              <Sparkles className="size-4" />
              Hỏi Trợ lý AI
            </span>
            <kbd className="rounded bg-primary-foreground/20 px-1.5 py-0.5 font-mono text-[10px]">
              Ctrl+K
            </kbd>
          </Button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                }`}
              >
                <Icon
                  className={`size-4 shrink-0 ${
                    active ? "text-primary" : "text-muted-foreground"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-sidebar-border p-3 space-y-2.5">
          <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
              Email-to-Webhook
            </div>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {ownerEmail ?? "Chế độ Local / Chưa đăng nhập"}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1 text-xs"
              onClick={() => setTheme(isDark ? "light" : "dark")}
            >
              {isDark ? (
                <>
                  <Sun className="size-3.5" />
                  Sáng
                </>
              ) : (
                <>
                  <Moon className="size-3.5" />
                  Tối
                </>
              )}
            </Button>

            <form action="/api/auth/signout" method="post">
              <Button
                type="submit"
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground hover:text-destructive"
                title="Đăng xuất"
              >
                <LogOut className="size-3.5" />
              </Button>
            </form>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/90 px-4 backdrop-blur lg:hidden">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Activity className="size-4" />
          </div>
          <div>
            <span className="font-bold text-sm tracking-tight block leading-none">
              BankPulse
            </span>
            <span className="text-[10px] text-muted-foreground">
              ACB ONE • UTC+7
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            onClick={() => openDrawer()}
            className="h-8 gap-1.5 px-2.5 text-xs font-semibold"
          >
            <Sparkles className="size-3.5" />
            Trợ lý AI
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            aria-label="Đổi giao diện sáng/tối"
          >
            {isDark ? (
              <Sun className="size-4" />
            ) : (
              <Moon className="size-4" />
            )}
          </Button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-20 lg:pb-8">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t bg-background/95 px-1 backdrop-blur lg:hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? "text-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="size-4" />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>

      {/* Global AI Assistant Slide-over Drawer */}
      <AiAssistantDrawer />
    </div>
  );
}
