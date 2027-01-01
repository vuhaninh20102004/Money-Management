"use client";

import React, { useState } from "react";
import { Loader2, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface AliasDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  counterpartyId: string | null;
  rawName: string;
  initialDisplayName: string;
  initialNotes?: string | null;
  initialDefaultCategoryId?: string | null;
  categories?: Array<{ id: string; name: string }>;
  onSaved: () => void;
}

function AliasFormInner({
  counterpartyId,
  rawName,
  initialDisplayName,
  initialNotes,
  initialDefaultCategoryId,
  categories = [],
  onOpenChange,
  onSaved,
}: Omit<AliasDialogProps, "open">) {
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [defaultCategoryId, setDefaultCategoryId] = useState(
    initialDefaultCategoryId ?? ""
  );
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!displayName.trim()) return;

    setSaving(true);
    try {
      const res = await fetch("/api/people", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          counterpartyId,
          rawName,
          displayName: displayName.trim(),
          notes: notes.trim() || null,
          defaultCategoryId: defaultCategoryId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Không thể lưu tên gợi nhớ");
      }
      toast.success(`Đã lưu danh bạ: ${displayName.trim()}`);
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lỗi khi lưu Alias");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <div className="space-y-1.5">
        <Label htmlFor="alias-display-name">Tên hiển thị gợi nhớ</Label>
        <Input
          id="alias-display-name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="VD: Anh Minh (Đại lý Q1)"
          required
        />
      </div>

      {categories.length > 0 && (
        <div className="space-y-1.5">
          <Label htmlFor="alias-default-cat">
            Danh mục mặc định khi người này giao dịch
          </Label>
          <select
            id="alias-default-cat"
            value={defaultCategoryId}
            onChange={(e) => setDefaultCategoryId(e.target.value)}
            className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-xs"
          >
            <option value="">-- Không gán cứng --</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="alias-notes">Ghi chú đối tác</Label>
        <Textarea
          id="alias-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Khách sỉ, đối tác vận chuyển, bạn bè..."
        />
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
        >
          Hủy
        </Button>
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="size-3.5 animate-spin" />}
          Lưu & Áp dụng toàn bộ
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AliasDialog(props: AliasDialogProps) {
  const formKey = `${props.counterpartyId ?? props.rawName}-${props.initialDisplayName}-${props.open}`;

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserCheck className="size-4 text-primary" />
            Đặt tên gợi nhớ (Alias Danh bạ)
          </DialogTitle>
          <DialogDescription>
            Ánh xạ tên gốc trên sao kê{" "}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
              {props.rawName}
            </code>{" "}
            thành tên thân thiện cho mọi giao dịch của người này.
          </DialogDescription>
        </DialogHeader>

        <AliasFormInner key={formKey} {...props} />
      </DialogContent>
    </Dialog>
  );
}
