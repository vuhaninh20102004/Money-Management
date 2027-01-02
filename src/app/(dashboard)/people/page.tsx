"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Edit3,
  History,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import type {
  CounterpartyStatDto,
  TransactionItemDto,
} from "@/lib/analytics/queries";
import { formatVnDateTime } from "@/lib/timezone";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import { useAiDrawer } from "@/components/ai/ai-drawer-context";
import { AliasDialog } from "@/components/transactions/AliasDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function PeoplePage() {
  const { openDrawer } = useAiDrawer();
  const [preset, setPreset] = useState<"30d" | "this_month" | "all">("all");
  const [direction, setDirection] = useState<"all" | "in" | "out">("all");
  const [query, setQuery] = useState("");
  const initialCache = getClientCache<{
    items: CounterpartyStatDto[];
    categories: Array<{ id: string; name: string }>;
  }>("people:all:all");
  const [rawItems, setRawItems] = useState<CounterpartyStatDto[]>(
    () => initialCache?.items ?? []
  );
  const [categories, setCategories] = useState<
    Array<{ id: string; name: string }>
  >(() => initialCache?.categories ?? []);
  const [loading, setLoading] = useState(() => !initialCache);

  const [selectedPerson, setSelectedPerson] =
    useState<CounterpartyStatDto | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [personHistory, setPersonHistory] = useState<TransactionItemDto[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [aliasOpen, setAliasOpen] = useState(false);
  const [aliasTarget, setAliasTarget] = useState<CounterpartyStatDto | null>(
    null
  );

  const fetchAndCachePeople = useCallback(
    async (targetPreset: "30d" | "this_month" | "all", targetDirection: "all" | "in" | "out") => {
      const key = `people:${targetPreset}:${targetDirection}`;
      const params = new URLSearchParams();
      params.set("preset", targetPreset);
      if (targetDirection !== "all") params.set("direction", targetDirection);

      const res = await fetch(`/api/people?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return null;
      const json = await res.json();
      const payload = {
        items: (json.items ?? []) as CounterpartyStatDto[],
        categories: (json.categories ?? []) as Array<{ id: string; name: string }>,
      };
      setClientCache(key, payload);
      return payload;
    },
    []
  );

  const loadPeople = useCallback(async () => {
    try {
      const payload = await fetchAndCachePeople(preset, direction);
      if (payload) {
        setRawItems(payload.items);
        setCategories(payload.categories);
      }
    } finally {
      setLoading(false);
    }
  }, [fetchAndCachePeople, preset, direction]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const payload = await fetchAndCachePeople(preset, direction);
        if (!cancelled && payload) {
          setRawItems(payload.items);
          setCategories(payload.categories);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [fetchAndCachePeople, preset, direction]);

  function applyPeopleCacheOrLoad(
    nextPreset: "30d" | "this_month" | "all",
    nextDirection: "all" | "in" | "out"
  ) {
    const cached = getClientCache<{
      items: CounterpartyStatDto[];
      categories: Array<{ id: string; name: string }>;
    }>(`people:${nextPreset}:${nextDirection}`);
    if (cached) {
      setRawItems(cached.items);
      setCategories(cached.categories);
      setLoading(false);
    } else {
      setLoading(true);
    }
  }

  // Instant 0ms client-side search filter for counterparties
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rawItems;
    const qNorm = q
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
    return rawItems.filter((p) => {
      const nameNorm = `${p.displayName} ${p.normalizedKey ?? ""} ${p.notes ?? ""}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d");
      return nameNorm.includes(qNorm);
    });
  }, [rawItems, query]);

  async function handleInspectHistory(person: CounterpartyStatDto) {
    setSelectedPerson(person);
    setHistoryOpen(true);
    setHistoryLoading(true);
    try {
      const params = new URLSearchParams({ preset: "all", limit: "100" });
      if (person.counterpartyId) {
        params.set("counterpartyId", person.counterpartyId);
      } else {
        params.set("query", person.displayName);
      }
      const res = await fetch(`/api/transactions?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setPersonHistory(json.items ?? []);
      }
    } finally {
      setHistoryLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Danh bạ Người gửi & Đối tác
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Tự động gom nhóm giao dịch theo từng khách hàng / người quen, xem tổng
            tiền vào/ra và đặt tên gợi nhớ (Alias).
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() =>
            openDrawer("Top 5 người chuyển tiền nhiều nhất cho tôi trong tháng này?")
          }
          className="self-start sm:self-auto gap-1.5 text-xs"
        >
          <Sparkles className="size-3.5 text-primary" />
          Hỏi AI Top người gửi
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Tìm theo tên hoặc Alias..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border bg-muted/40 p-0.5">
            {(
              [
                { key: "all", label: "Mọi chiều" },
                { key: "in", label: "Chuyển vào (+)" },
                { key: "out", label: "Nhận chi (-)" },
              ] as const
            ).map((d) => (
              <button
                key={d.key}
                type="button"
                onClick={() => {
                setDirection(d.key);
                applyPeopleCacheOrLoad(preset, d.key);
              }}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  direction === d.key
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            {(
              [
                { key: "this_month", label: "Tháng này" },
                { key: "30d", label: "30 ngày" },
                { key: "all", label: "Toàn bộ" },
              ] as const
            ).map((p) => (
              <Button
                key={p.key}
                size="sm"
                variant={preset === p.key ? "default" : "outline"}
                onClick={() => {
                setPreset(p.key);
                applyPeopleCacheOrLoad(p.key, direction);
              }}
                className="h-7 text-xs"
              >
                {p.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {/* Ranking Table */}
      <Card>
        <CardContent className="p-0">
          {loading && items.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              Đang tổng hợp danh bạ đối tác...
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Users className="size-8 text-muted-foreground mb-2" />
              <p className="text-sm font-medium">
                Chưa có đối tác nào khớp bộ lọc
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Người gửi / Đối tác</TableHead>
                  <TableHead className="text-right">Số lần GD</TableHead>
                  <TableHead className="text-right">Tổng chuyển vào</TableHead>
                  <TableHead className="text-right">Tổng chi ra</TableHead>
                  <TableHead className="text-right">GD gần nhất</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((person, idx) => (
                  <TableRow
                    key={`${person.counterpartyId ?? person.displayName}-${idx}`}
                    className="cursor-pointer"
                    onClick={() => void handleInspectHistory(person)}
                  >
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {idx + 1}
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold text-sm">
                        {person.displayName}
                      </div>
                      {person.normalizedKey &&
                        person.normalizedKey !== person.displayName && (
                          <div className="font-mono text-[11px] text-muted-foreground">
                            Sao kê: {person.normalizedKey}
                          </div>
                        )}
                      {person.notes && (
                        <div className="text-[11px] text-muted-foreground">
                          {person.notes}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      <Badge variant="secondary" className="font-mono">
                        {person.txCount} lần
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs sm:text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {BigInt(person.totalInVnd) > 0n
                        ? person.totalInFormatted
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs sm:text-sm font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                      {BigInt(person.totalOutVnd) > 0n
                        ? person.totalOutFormatted
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground">
                      {formatVnDateTime(
                        person.lastTransactionAt,
                        "dd/MM/yyyy HH:mm"
                      )}
                    </TableCell>
                    <TableCell
                      className="text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            setAliasTarget(person);
                            setAliasOpen(true);
                          }}
                          className="gap-1"
                        >
                          <Edit3 className="size-3" />
                          Alias
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() => void handleInspectHistory(person)}
                          className="gap-1"
                        >
                          <History className="size-3" />
                          Lịch sử
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Slide-over Person Transaction History */}
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-lg flex flex-col p-0 overflow-hidden"
        >
          <SheetHeader className="border-b px-5 py-4">
            <SheetTitle>{selectedPerson?.displayName}</SheetTitle>
            <SheetDescription className="text-xs font-mono">
              Tổng vào: {selectedPerson?.totalInFormatted} • Tổng ra:{" "}
              {selectedPerson?.totalOutFormatted} ({selectedPerson?.txCount} GD)
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto divide-y">
            {historyLoading ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                Đang tải lịch sử giao dịch...
              </div>
            ) : (
              personHistory.map((tx) => {
                const isIn = tx.direction === "in";
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {isIn ? (
                        <ArrowDownLeft className="size-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <ArrowUpRight className="size-4 text-rose-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium truncate">
                          {tx.cleanContent || tx.rawContent}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {formatVnDateTime(tx.occurredAt, "HH:mm dd/MM/yyyy")} •{" "}
                          {tx.categoryName}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        isIn
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {tx.amountFormatted}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Alias Modal */}
      {aliasTarget && (
        <AliasDialog
          open={aliasOpen}
          onOpenChange={setAliasOpen}
          counterpartyId={aliasTarget.counterpartyId}
          rawName={aliasTarget.normalizedKey || aliasTarget.displayName}
          initialDisplayName={aliasTarget.displayName}
          initialNotes={aliasTarget.notes}
          categories={categories}
          onSaved={() => void loadPeople()}
        />
      )}
    </div>
  );
}
