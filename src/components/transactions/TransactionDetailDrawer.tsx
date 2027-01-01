"use client";

import React, { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Code2,
  Loader2,
  Save,
  Trash2,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import type { TransactionItemDto } from "@/lib/analytics/queries";
import { formatVnDateTime } from "@/lib/timezone";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

interface CategoryOption {
  id: string;
  slug: string;
  name: string;
  direction: string;
  colorHex: string;
}

interface TransactionDetailDrawerProps {
  transaction: TransactionItemDto | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: CategoryOption[];
  onUpdated: () => void;
}

function TransactionDetailContent({
  transaction,
  onOpenChange,
  categories,
  onUpdated,
}: {
  transaction: TransactionItemDto;
  onOpenChange: (open: boolean) => void;
  categories: CategoryOption[];
  onUpdated: () => void;
}) {
  const [aliasName, setAliasName] = useState(
    transaction.counterpartyDisplayName || transaction.counterpartyRaw || ""
  );
  const [applyAliasToAll, setApplyAliasToAll] = useState(true);
  const [categoryId, setCategoryId] = useState(transaction.categoryId || "");
  const [personalNote, setPersonalNote] = useState(
    transaction.personalNote || ""
  );
  const [isInternalTransfer, setIsInternalTransfer] = useState(
    transaction.isInternalTransfer
  );
  const [isExcluded, setIsExcluded] = useState(transaction.isExcluded);
  const [showRawJson, setShowRawJson] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isIn = transaction.direction === "in";

  async function handleSave() {
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        categoryId: categoryId || null,
        personalNote: personalNote.trim() || null,
        isInternalTransfer,
        isExcluded,
      };

      const trimmedAlias = aliasName.trim();
      if (
        trimmedAlias &&
        trimmedAlias !== (transaction.counterpartyDisplayName || "")
      ) {
        payload.aliasName = trimmedAlias;
        payload.applyAliasToAllSameSender = applyAliasToAll;
      }

      const res = await fetch(`/api/transactions/${transaction.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Không thể cập nhật giao dịch");
      }

      toast.success("Đã lưu thay đổi giao dịch");
      onOpenChange(false);
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lỗi cập nhật");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm("Bạn có chắc muốn xóa vĩnh viễn giao dịch này?")) {
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch(`/api/transactions/${transaction.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || "Không thể xóa giao dịch");
      }
      toast.success("Đã xóa giao dịch");
      onOpenChange(false);
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lỗi xóa giao dịch");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <SheetHeader className="border-b px-5 py-4 space-y-2">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="font-mono text-[11px]">
            {transaction.bankCode} • {transaction.accountNumber || "ACB ONE"}
          </Badge>
          <Badge variant="secondary" className="text-[11px]">
            {transaction.source}
          </Badge>
        </div>
        <SheetTitle className="flex items-center gap-2 text-xl font-mono tabular-nums">
          {isIn ? (
            <ArrowDownLeft className="size-5 text-emerald-500" />
          ) : (
            <ArrowUpRight className="size-5 text-rose-500" />
          )}
          <span
            className={
              isIn
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }
          >
            {transaction.amountFormatted}
          </span>
        </SheetTitle>
        <SheetDescription className="text-xs font-mono">
          {formatVnDateTime(transaction.occurredAt, "HH:mm:ss — dd/MM/yyyy")}{" "}
          (UTC+7)
          {transaction.balanceAfterFormatted
            ? ` • Số dư sau GD: ${transaction.balanceAfterFormatted}`
            : ""}
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">
            Nguyên văn nội dung biến động ngân hàng
          </Label>
          <div className="rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-relaxed break-words">
            {transaction.rawContent}
          </div>
          {transaction.referenceCode && (
            <p className="text-[11px] text-muted-foreground font-mono">
              Mã tham chiếu: <strong>{transaction.referenceCode}</strong>
            </p>
          )}
        </div>

        <Separator />

        <div className="space-y-2">
          <Label
            htmlFor="tx-alias-input"
            className="flex items-center gap-1.5 text-xs font-semibold"
          >
            <UserCheck className="size-3.5 text-primary" />
            Tên gợi nhớ người gửi / đối tác (Alias)
          </Label>
          <Input
            id="tx-alias-input"
            value={aliasName}
            onChange={(e) => setAliasName(e.target.value)}
            placeholder="VD: Anh Minh (Khách sỉ Q1)"
            className="h-8 text-xs"
          />
          {transaction.counterpartyRaw && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-2">
              <span className="text-[11px] text-muted-foreground">
                Áp dụng cho mọi giao dịch từ{" "}
                <code className="font-mono font-semibold text-foreground">
                  {transaction.counterpartyRaw}
                </code>
              </span>
              <Switch
                size="sm"
                checked={applyAliasToAll}
                onCheckedChange={(v) => setApplyAliasToAll(Boolean(v))}
              />
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tx-category-select" className="text-xs font-semibold">
            Danh mục phân loại
          </Label>
          <select
            id="tx-category-select"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-xs"
          >
            <option value="">Chưa phân loại</option>
            {categories
              .filter(
                (c) =>
                  c.direction === "both" ||
                  c.direction === transaction.direction
              )
              .map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tx-note" className="text-xs font-semibold">
            Ghi chú cá nhân
          </Label>
          <Textarea
            id="tx-note"
            rows={2}
            value={personalNote}
            onChange={(e) => setPersonalNote(e.target.value)}
            placeholder="Ghi chú đơn hàng, mục đích chi tiêu..."
            className="text-xs"
          />
        </div>

        <div className="space-y-2.5 rounded-lg border p-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium text-foreground">Chuyển khoản nội bộ</p>
              <p className="text-[11px] text-muted-foreground">
                Tự chuyển giữa 2 tài khoản cá nhân (không tính khống vào Thu/Chi)
              </p>
            </div>
            <Switch
              checked={isInternalTransfer}
              onCheckedChange={(v) => setIsInternalTransfer(Boolean(v))}
            />
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium text-foreground">
                Bỏ qua khỏi báo cáo thống kê
              </p>
              <p className="text-[11px] text-muted-foreground">
                Giữ lịch sử nhưng ẩn khỏi tổng KPI & biểu đồ
              </p>
            </div>
            <Switch
              checked={isExcluded}
              onCheckedChange={(v) => setIsExcluded(Boolean(v))}
            />
          </div>
        </div>

        {transaction.rawPayload && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setShowRawJson((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
            >
              <Code2 className="size-3.5" />
              {showRawJson
                ? "Ẩn JSON Webhook Payload gốc"
                : "Xem JSON Webhook Payload gốc"}
            </button>
            {showRawJson && (
              <pre className="max-h-48 overflow-auto rounded-lg bg-muted p-2.5 font-mono text-[10px]">
                {JSON.stringify(transaction.rawPayload, null, 2)}
              </pre>
            )}
          </div>
        )}
      </div>

      <SheetFooter className="border-t px-5 py-3 flex-row items-center justify-between gap-2">
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={deleting || saving}
          onClick={handleDelete}
          className="gap-1"
        >
          {deleting ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Trash2 className="size-3.5" />
          )}
          Xóa
        </Button>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Đóng
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={handleSave}
            className="gap-1.5"
          >
            {saving ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" />
            )}
            Lưu thay đổi
          </Button>
        </div>
      </SheetFooter>
    </>
  );
}

export function TransactionDetailDrawer({
  transaction,
  open,
  onOpenChange,
  categories,
  onUpdated,
}: TransactionDetailDrawerProps) {
  if (!transaction) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-lg flex flex-col p-0 overflow-hidden"
      >
        <TransactionDetailContent
          key={transaction.id}
          transaction={transaction}
          onOpenChange={onOpenChange}
          categories={categories}
          onUpdated={onUpdated}
        />
      </SheetContent>
    </Sheet>
  );
}
