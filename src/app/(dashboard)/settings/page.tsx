"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Landmark,
  Loader2,
  MailCheck,
  Plus,
  ScrollText,
  Sliders,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { formatVnDateTime } from "@/lib/timezone";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface SettingsData {
  dbConfigured: boolean;
  accounts: Array<{
    id: string;
    bankCode: string;
    bankName: string;
    accountNumber: string;
    displayName: string;
    syncMethod: string;
    currentBalanceFormatted: string;
    lastSyncedAt: string | null;
  }>;
  categories: Array<{
    id: string;
    slug: string;
    name: string;
    direction: string;
    colorHex: string;
  }>;
  rules: Array<{
    id: string;
    pattern: string;
    matchType: string;
    directionFilter: string;
    categoryId: string | null;
    categoryName: string;
    categoryColorHex: string;
    priority: number;
    isActive: boolean;
  }>;
  webhookLogs: Array<{
    id: string;
    source: string;
    status: string;
    idempotencyKey: string | null;
    errorMessage: string | null;
    payload: Record<string, unknown> | null;
    receivedAt: string;
  }>;
}

export default function SettingsPage() {
  const [data, setData] = useState<SettingsData | null>(
    () => getClientCache<SettingsData>("settings:main") ?? null
  );
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Account form
  const [accBankCode, setAccBankCode] = useState("ACB");
  const [accBankName, setAccBankName] = useState("ACB ONE");
  const [accNumber, setAccNumber] = useState("19876543");
  const [accDisplay, setAccDisplay] = useState("ACB ONE Kinh Doanh Chính");
  const [accBalance, setAccBalance] = useState("0");
  const [accSaving, setAccSaving] = useState(false);

  // Rule form
  const [rulePattern, setRulePattern] = useState("");
  const [ruleMatchType, setRuleMatchType] = useState<
    "contains" | "starts_with" | "exact" | "regex"
  >("contains");
  const [ruleDirection, setRuleDirection] = useState<"in" | "out" | "both">(
    "in"
  );
  const [ruleCategoryId, setRuleCategoryId] = useState("");
  const [rulePriority, setRulePriority] = useState("30");
  const [ruleSaving, setRuleSaving] = useState(false);

  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const webhookEndpoint =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/webhooks/email`
      : "https://<your-domain>.vercel.app/api/webhooks/email";

  const loadSettings = useCallback(async () => {
    const res = await fetch("/api/settings", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as SettingsData;
      setClientCache("settings:main", json);
      setData(json);
      setRuleCategoryId((prev) => prev || json.categories[0]?.id || "");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (!cancelled && res.ok) {
        const json = (await res.json()) as SettingsData;
        setClientCache("settings:main", json);
        setData(json);
        setRuleCategoryId((prev) => prev || json.categories[0]?.id || "");
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleCopyText(text: string, label: string) {
    void navigator.clipboard.writeText(text);
    setCopiedUrl(true);
    toast.success(`Đã sao chép ${label}`);
    setTimeout(() => setCopiedUrl(false), 1800);
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    setAccSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_account",
          bankCode: accBankCode,
          bankName: accBankName,
          accountNumber: accNumber,
          displayName: accDisplay,
          currentBalanceVnd: accBalance,
          syncMethod: "gmail_script",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Không thể lưu tài khoản");
      toast.success("Đã cập nhật tài khoản ngân hàng");
      await loadSettings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lỗi lưu tài khoản");
    } finally {
      setAccSaving(false);
    }
  }

  async function handleCreateRule(e: React.FormEvent) {
    e.preventDefault();
    if (!rulePattern.trim() || !ruleCategoryId) return;
    setRuleSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_rule",
          pattern: rulePattern.trim(),
          matchType: ruleMatchType,
          directionFilter: ruleDirection,
          categoryId: ruleCategoryId,
          priority: Number(rulePriority) || 50,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Không thể tạo luật");
      toast.success(`Đã thêm luật tự động: "${rulePattern.trim()}"`);
      setRulePattern("");
      await loadSettings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lỗi tạo luật");
    } finally {
      setRuleSaving(false);
    }
  }

  async function handleToggleRule(ruleId: string, isActive: boolean) {
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_rule", ruleId, isActive }),
    });
    await loadSettings();
  }

  async function handleDeleteRule(ruleId: string) {
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_rule", ruleId }),
    });
    toast.success("Đã xóa luật phân loại");
    await loadSettings();
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
          Cài đặt Hệ thống & Email-to-Webhook ACB ONE
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Quản lý đường ống nhận email biến động số dư miễn phí 0đ, tài khoản ngân
          hàng, luật tự động gắn danh mục và nhật ký Webhook.
        </p>
      </div>

      <Tabs defaultValue="webhook" className="space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="webhook" className="gap-1.5 text-xs">
            <MailCheck className="size-3.5" />
            Kết nối Email ACB ONE
          </TabsTrigger>
          <TabsTrigger value="rules" className="gap-1.5 text-xs">
            <Sliders className="size-3.5" />
            Luật tự động gắn Tag ({data?.rules.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="accounts" className="gap-1.5 text-xs">
            <Landmark className="size-3.5" />
            Tài khoản NH ({data?.accounts.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="logs" className="gap-1.5 text-xs">
            <ScrollText className="size-3.5" />
            Webhook Logs ({data?.webhookLogs.length ?? 0})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Email-to-Webhook Guide */}
        <TabsContent value="webhook" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Cấu hình Email-to-Webhook ẩn cho ACB ONE (0đ, 24/7, Không rối Inbox)
              </CardTitle>
              <CardDescription className="text-xs">
                Mọi email biến động từ{" "}
                <code className="font-mono">mailalert@acb.com.vn</code> tự động ẩn
                khỏi hộp thư chính và đẩy thẳng vào ứng dụng trong vòng 15–60 giây.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  1. Địa chỉ Webhook nhận Email (POST)
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    value={webhookEndpoint}
                    className="h-8 font-mono text-xs bg-muted/50"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleCopyText(webhookEndpoint, "Webhook URL")}
                    className="gap-1 shrink-0"
                  >
                    {copiedUrl ? (
                      <Check className="size-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                    Copy URL
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Header bảo mật bắt buộc:{" "}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono">
                    x-webhook-secret: &lt;EMAIL_WEBHOOK_SECRET&gt;
                  </code>
                </p>
              </div>

              <div className="rounded-xl border bg-muted/35 p-3.5 space-y-2">
                <p className="font-semibold text-foreground">
                  2. Tạo Gmail Filter (Ẩn hoàn toàn khỏi Inbox chính)
                </p>
                <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                  <li>
                    Ô <strong>From</strong> điền:{" "}
                    <code className="rounded bg-background px-1.5 py-0.5 font-mono text-foreground">
                      mailalert@acb.com.vn
                    </code>
                  </li>
                  <li>
                    Tick chọn <strong>Skip the Inbox (Archive it)</strong>
                  </li>
                  <li>
                    Tick chọn <strong>Apply the label</strong> → tạo nhãn{" "}
                    <code className="rounded bg-background px-1.5 py-0.5 font-mono text-foreground">
                      BankAlerts
                    </code>
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border bg-muted/35 p-3.5 space-y-2">
                <p className="font-semibold text-foreground">
                  3. Cài Google Apps Script (File có sẵn tại{" "}
                  <code className="font-mono">scripts/gmail-bank-forwarder.gs</code>)
                </p>
                <ol className="list-decimal pl-5 space-y-1 text-muted-foreground">
                  <li>
                    Mở{" "}
                    <span className="font-mono text-foreground">
                      https://script.google.com
                    </span>{" "}
                    → tạo Project mới → dán nội dung file{" "}
                    <code className="font-mono text-foreground">
                      scripts/gmail-bank-forwarder.gs
                    </code>
                    .
                  </li>
                  <li>
                    Vào <strong>Project Settings → Script Properties</strong> thêm{" "}
                    <code className="font-mono">WEBHOOK_URL</code> và{" "}
                    <code className="font-mono">EMAIL_WEBHOOK_SECRET</code>.
                  </li>
                  <li>
                    Tạo Trigger cho hàm{" "}
                    <code className="font-mono">forwardBankAlertEmails</code> chạy{" "}
                    <strong>Every minute (Mỗi 1 phút)</strong>.
                  </li>
                </ol>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Categorization Rules */}
        <TabsContent value="rules" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Thêm Luật Tự Động Gắn Danh Mục
              </CardTitle>
              <CardDescription className="text-xs">
                Ví dụ: Nội dung chứa <code className="font-mono">TIEN HANG</code>{" "}
                → tự động gắn nhãn <strong>Khách hàng chuyển</strong> ngay khi nhận
                email.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleCreateRule}
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 items-end"
              >
                <div className="sm:col-span-3 space-y-1">
                  <Label className="text-xs">Từ khóa / Mẫu</Label>
                  <Input
                    placeholder="VD: TIEN HANG"
                    value={rulePattern}
                    onChange={(e) => setRulePattern(e.target.value)}
                    required
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs">Kiểu khớp</Label>
                  <select
                    value={ruleMatchType}
                    onChange={(e) =>
                      setRuleMatchType(
                        e.target.value as
                          | "contains"
                          | "starts_with"
                          | "exact"
                          | "regex"
                      )
                    }
                    className="h-8 w-full rounded-lg border bg-background px-2 text-xs"
                  >
                    <option value="contains">Chứa từ khóa</option>
                    <option value="starts_with">Bắt đầu bằng</option>
                    <option value="exact">Khớp chính xác</option>
                    <option value="regex">Biểu thức Regex</option>
                  </select>
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs">Chiều GD</Label>
                  <select
                    value={ruleDirection}
                    onChange={(e) =>
                      setRuleDirection(e.target.value as "in" | "out" | "both")
                    }
                    className="h-8 w-full rounded-lg border bg-background px-2 text-xs"
                  >
                    <option value="in">Tiền vào (+)</option>
                    <option value="out">Tiền ra (-)</option>
                    <option value="both">Cả hai</option>
                  </select>
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <Label className="text-xs">Gắn Danh mục</Label>
                  <select
                    value={ruleCategoryId}
                    onChange={(e) => setRuleCategoryId(e.target.value)}
                    className="h-8 w-full rounded-lg border bg-background px-2 text-xs"
                  >
                    {(data?.categories ?? []).map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-1 space-y-1">
                  <Label className="text-xs">Ưu tiên</Label>
                  <Input
                    type="number"
                    value={rulePriority}
                    onChange={(e) => setRulePriority(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-1">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={ruleSaving}
                    className="w-full h-8 gap-1"
                  >
                    {ruleSaving ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Plus className="size-3.5" />
                    )}
                    Thêm
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ưu tiên</TableHead>
                    <TableHead>Mẫu từ khóa</TableHead>
                    <TableHead>Kiểu khớp</TableHead>
                    <TableHead>Chiều</TableHead>
                    <TableHead>Danh mục đích</TableHead>
                    <TableHead>Bật</TableHead>
                    <TableHead className="text-right">Xóa</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.rules ?? []).map((rule) => (
                    <TableRow key={rule.id}>
                      <TableCell className="font-mono text-xs">
                        {rule.priority}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold">
                        {rule.pattern}
                      </TableCell>
                      <TableCell className="text-xs">{rule.matchType}</TableCell>
                      <TableCell className="text-xs">
                        {rule.directionFilter === "in"
                          ? "Vào (+)"
                          : rule.directionFilter === "out"
                            ? "Ra (-)"
                            : "Cả hai"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          style={{
                            borderColor: `${rule.categoryColorHex}50`,
                            color: rule.categoryColorHex,
                          }}
                        >
                          {rule.categoryName}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Switch
                          size="sm"
                          checked={rule.isActive}
                          onCheckedChange={(v) =>
                            void handleToggleRule(rule.id, Boolean(v))
                          }
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          onClick={() => void handleDeleteRule(rule.id)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Bank Accounts */}
        <TabsContent value="accounts" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Khai báo / Cập nhật Số dư Tài khoản Ngân hàng
              </CardTitle>
              <CardDescription className="text-xs">
                Tài khoản mới nhận qua email cũng sẽ được tự động nhận diện nếu chưa
                khai báo trước.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleSaveAccount}
                className="grid grid-cols-1 gap-3 sm:grid-cols-6 items-end"
              >
                <div className="space-y-1">
                  <Label className="text-xs">Mã NH</Label>
                  <Input
                    value={accBankCode}
                    onChange={(e) => setAccBankCode(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Tên NH</Label>
                  <Input
                    value={accBankName}
                    onChange={(e) => setAccBankName(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Số tài khoản</Label>
                  <Input
                    value={accNumber}
                    onChange={(e) => setAccNumber(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs">Tên hiển thị & Số dư (VND)</Label>
                  <div className="flex gap-2">
                    <Input
                      value={accDisplay}
                      onChange={(e) => setAccDisplay(e.target.value)}
                      placeholder="Tên gợi nhớ"
                      className="h-8 text-xs"
                    />
                    <Input
                      value={accBalance}
                      onChange={(e) => setAccBalance(e.target.value)}
                      placeholder="Số dư"
                      className="h-8 w-32 text-xs font-mono"
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={accSaving}
                  className="h-8"
                >
                  {accSaving ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    "Lưu TK"
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(data?.accounts ?? []).map((acc) => (
              <Card key={acc.id}>
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="font-mono">
                      {acc.bankCode}
                    </Badge>
                    <Badge variant="secondary" className="text-[10px]">
                      {acc.syncMethod}
                    </Badge>
                  </div>
                  <div>
                    <p className="font-semibold text-sm">{acc.displayName}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      STK: {acc.accountNumber}
                    </p>
                  </div>
                  <p className="font-mono text-lg font-bold tabular-nums text-primary">
                    {acc.currentBalanceFormatted}
                  </p>
                  {acc.lastSyncedAt && (
                    <p className="text-[11px] text-muted-foreground">
                      Đồng bộ cuối:{" "}
                      {formatVnDateTime(acc.lastSyncedAt, "HH:mm dd/MM/yyyy")}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Tab 4: 50 Recent Webhook Logs */}
        <TabsContent value="logs">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                50 Lần Nhận Email Webhook Gần Nhất
              </CardTitle>
              <CardDescription className="text-xs">
                Bấm vào từng dòng để kiểm tra JSON payload gốc khi cần đối soát.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {(data?.webhookLogs ?? []).length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Chưa có bản ghi webhook nào. Hãy thử bắn qua Dev Simulator ở mục
                  Nhập sao kê!
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Thời gian (UTC+7)</TableHead>
                      <TableHead>Nguồn</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead>Idempotency Key</TableHead>
                      <TableHead>Ghi chú / Cảnh báo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(data?.webhookLogs ?? []).map((log) => (
                      <React.Fragment key={log.id}>
                        <TableRow
                          className="cursor-pointer"
                          onClick={() =>
                            setExpandedLogId((prev) =>
                              prev === log.id ? null : log.id
                            )
                          }
                        >
                          <TableCell className="font-mono text-xs">
                            {formatVnDateTime(
                              log.receivedAt,
                              "HH:mm:ss dd/MM/yyyy"
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {log.source}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                log.status === "failed"
                                  ? "destructive"
                                  : log.status === "processed"
                                    ? "default"
                                    : "secondary"
                              }
                              className="text-[10px] font-mono"
                            >
                              {log.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-[11px] max-w-52 truncate">
                            {log.idempotencyKey ?? "—"}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                            {log.errorMessage ?? "OK"}
                          </TableCell>
                        </TableRow>

                        {expandedLogId === log.id && log.payload && (
                          <TableRow>
                            <TableCell colSpan={5} className="bg-muted/40 p-3">
                              <pre className="max-h-56 overflow-auto font-mono text-[11px]">
                                {JSON.stringify(log.payload, null, 2)}
                              </pre>
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
