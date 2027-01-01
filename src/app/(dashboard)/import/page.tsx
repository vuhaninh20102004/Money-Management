"use client";

import React, { useState } from "react";
import Papa from "papaparse";
import {
  CheckCircle2,
  FileSpreadsheet,
  FileUp,
  Loader2,
  Play,
  Repeat,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface ColumnMapping {
  occurredAtCol: string;
  amountCol: string;
  creditCol: string;
  debitCol: string;
  directionCol: string;
  contentCol: string;
  referenceCol: string;
  balanceCol: string;
}

interface PreviewResponse {
  totalRows: number;
  newCount: number;
  duplicateCount: number;
  invalidCount: number;
  previewRows: Array<{
    rowIndex: number;
    status: "new" | "duplicate" | "invalid";
    occurredAt?: string;
    direction?: "in" | "out";
    amountFormatted?: string;
    rawContent?: string;
    error?: string;
  }>;
}

const SAMPLE_20_ROWS_CSV = [
  "Ngay giao dich,Ghi co,Ghi no,So du,Ma tham chieu,Noi dung",
  "02/07/2026 08:15,1500000,0,70000000,ACB001,MBVCB.111.01.NGUYEN VAN MINH chuyen tien hang dot 1",
  "02/07/2026 09:00,0,85000,69915000,ACB002,GD QR NAPAS 247 FT26183001 HIGHLANDS COFFEE",
  "02/07/2026 09:40,2200000,0,72115000,ACB003,IBFT TRAN THI LAN thanh toan don hang 101",
  "02/07/2026 10:12,0,145000,71970000,ACB004,Thanh toan dich vu GrabCar GD 9001",
  "02/07/2026 11:05,950000,0,72920000,ACB005,GD QR NAPAS 247 8812 LE HOANG NAM ck tien coc",
  "02/07/2026 12:20,0,65000,72855000,ACB006,An trua com van phong",
  "02/07/2026 13:30,3400000,0,76255000,ACB007,CONG TY TNHH MINH PHAT thanh toan HD 12",
  "02/07/2026 14:10,0,1200000,75055000,ACB008,ACB ONE CK 7711 KHO SI HOANG GIA nhap hang",
  "02/07/2026 15:00,480000,0,75535000,ACB009,CHUYEN TIEN QUA ACB ONE - PHAM QUOC BAO tra no",
  "02/07/2026 15:45,0,320000,75215000,ACB010,Thanh toan don SHOPEE phu kien",
  "02/07/2026 16:20,1750000,0,76965000,ACB011,HOANG THU TRANG chuyen tien mua hang",
  "02/07/2026 17:05,0,90000,76875000,ACB012,Do xang Petrolimex",
  "02/07/2026 18:00,620000,0,77495000,ACB013,VU DUC THANG thanh toan hoa don",
  "02/07/2026 18:45,0,410000,77085000,ACB014,Thanh toan tien dien DIEN LUC EVN",
  "02/07/2026 19:15,1100000,0,78185000,ACB015,DOAN QUOC BAO chuyen tien hang",
  "02/07/2026 20:00,0,185000,78000000,ACB016,Thanh toan GrabFood bua toi",
  "02/07/2026 21:10,2900000,0,80900000,ACB017,BUI THI MAI thanh toan don hang si",
  // 3 intentional duplicate rows (exact same timestamp, direction, amount, ref)
  "02/07/2026 08:15,1500000,0,70000000,ACB001,MBVCB.111.01.NGUYEN VAN MINH chuyen tien hang dot 1",
  "02/07/2026 09:40,2200000,0,72115000,ACB003,IBFT TRAN THI LAN thanh toan don hang 101",
  "02/07/2026 14:10,0,1200000,75055000,ACB008,ACB ONE CK 7711 KHO SI HOANG GIA nhap hang",
].join("\n");

function guessColumn(headers: string[], patterns: RegExp[]): string {
  for (const regex of patterns) {
    const found = headers.find((h) => regex.test(h));
    if (found) return found;
  }
  return "";
}

export default function ImportAndSimulatorPage() {
  const showDevSimulator =
    (process.env.NEXT_PUBLIC_ENABLE_DEV_SIMULATOR ?? "true") !== "false";

  const [bankCode, setBankCode] = useState("ACB");
  const [bankName, setBankName] = useState("ACB ONE");
  const [accountNumber, setAccountNumber] = useState("19876543");

  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [rawCsvObjects, setRawCsvObjects] = useState<
    Array<Record<string, string>>
  >([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({
    occurredAtCol: "",
    amountCol: "",
    creditCol: "",
    debitCol: "",
    directionCol: "",
    contentCol: "",
    referenceCol: "",
    balanceCol: "",
  });

  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [commitLoading, setCommitLoading] = useState(false);
  const [commitSummary, setCommitSummary] = useState<{
    importedCount: number;
    duplicateCount: number;
    invalidCount: number;
  } | null>(null);

  // Dev Simulator states
  const [simDirection, setSimDirection] = useState<"in" | "out">("in");
  const [simAmount, setSimAmount] = useState("850000");
  const [simSender, setSimSender] = useState("NGUYEN VAN MINH");
  const [simDesc, setSimDesc] = useState("chuyen tien hang dot moi");
  const [simBusy, setSimBusy] = useState(false);
  const [simResponseJson, setSimResponseJson] = useState<string | null>(null);

  function loadParsedCsv(
    name: string,
    rows: Array<Record<string, string>>,
    headers: string[]
  ) {
    setFileName(name);
    setCsvHeaders(headers);
    setRawCsvObjects(rows);
    setPreview(null);
    setCommitSummary(null);

    const nextMap: ColumnMapping = {
      occurredAtCol: guessColumn(headers, [
        /ng[aà]y|th[oờ]i\s*gian|date|time/i,
      ]),
      creditCol: guessColumn(headers, [/ghi\s*c[oó]|credit|ti[eề]n\s*v[aà]o/i]),
      debitCol: guessColumn(headers, [/ghi\s*n[oợ]|debit|ti[eề]n\s*ra/i]),
      amountCol: guessColumn(headers, [/s[oố]\s*ti[eề]n|amount/i]),
      directionCol: guessColumn(headers, [/lo[aạ]i|chi[eề]u|type|direction/i]),
      contentCol: guessColumn(headers, [
        /n[oộ]i\s*dung|di[eễ]n\s*gi[aả]i|description|content|nd/i,
      ]),
      referenceCol: guessColumn(headers, [
        /tham\s*chi[eế]u|m[aã]\s*gd|ref/i,
      ]),
      balanceCol: guessColumn(headers, [/s[oố]\s*d[uư]|balance/i]),
    };
    setMapping(nextMap);
  }

  function handleFileUpload(file: File | undefined) {
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const headers = results.meta.fields ?? [];
        loadParsedCsv(file.name, results.data, headers);
      },
      error: (err) => {
        toast.error(`Không đọc được file CSV: ${err.message}`);
      },
    });
  }

  function handleLoadSample20Rows() {
    const results = Papa.parse<Record<string, string>>(SAMPLE_20_ROWS_CSV, {
      header: true,
      skipEmptyLines: true,
    });
    loadParsedCsv(
      "sao-ke-acb-mau-20-dong-co-3-trung.csv",
      results.data,
      results.meta.fields ?? []
    );
    toast.info("Đã nạp mẫu 20 dòng sao kê ACB (gồm 17 dòng mới + 3 dòng trùng)");
  }

  function buildMappedRows() {
    return rawCsvObjects.map((row) => ({
      occurredAt: mapping.occurredAtCol ? row[mapping.occurredAtCol] ?? "" : "",
      amount: mapping.amountCol ? row[mapping.amountCol] ?? null : null,
      creditAmount: mapping.creditCol ? row[mapping.creditCol] ?? null : null,
      debitAmount: mapping.debitCol ? row[mapping.debitCol] ?? null : null,
      direction: mapping.directionCol ? row[mapping.directionCol] ?? null : null,
      content: mapping.contentCol ? row[mapping.contentCol] ?? "" : "",
      referenceCode: mapping.referenceCol
        ? row[mapping.referenceCol] ?? null
        : null,
      balanceAfter: mapping.balanceCol ? row[mapping.balanceCol] ?? null : null,
    }));
  }

  async function handlePreview() {
    if (rawCsvObjects.length === 0) return;
    setPreviewLoading(true);
    try {
      const res = await fetch("/api/transactions/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "preview",
          bankCode,
          bankName,
          accountNumber,
          rows: buildMappedRows(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Lỗi xem trước CSV");
      setPreview(json as PreviewResponse);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lỗi kiểm tra CSV");
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleCommitImport() {
    if (rawCsvObjects.length === 0) return;
    setCommitLoading(true);
    try {
      const res = await fetch("/api/transactions/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "commit",
          bankCode,
          bankName,
          accountNumber,
          rows: buildMappedRows(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Lỗi import sao kê");
      setCommitSummary({
        importedCount: json.importedCount,
        duplicateCount: json.duplicateCount,
        invalidCount: json.invalidCount,
      });
      toast.success(
        `Hoàn tất: Nhập ${json.importedCount} giao dịch mới (Bỏ qua ${json.duplicateCount} dòng trùng)`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lỗi ghi dữ liệu CSV");
    } finally {
      setCommitLoading(false);
    }
  }

  async function triggerSimulator(
    preset:
      | "random_in"
      | "random_out"
      | "bilingual_html"
      | "duplicate_test"
      | "custom"
  ) {
    setSimBusy(true);
    try {
      const body =
        preset === "custom"
          ? {
              preset: "custom",
              direction: simDirection,
              amountVnd: simAmount,
              senderName: simSender,
              description: simDesc,
            }
          : { preset };

      const res = await fetch("/api/dev/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      setSimResponseJson(JSON.stringify(json, null, 2));
      if (!res.ok) {
        throw new Error(json.error || "Mô phỏng thất bại");
      }

      toast.success(
        json.duplicate
          ? "Chống trùng hoạt động chuẩn: duplicate = true!"
          : "Đã nạp giao dịch Email ACB ONE giả lập thành công!"
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lỗi Simulator");
    } finally {
      setSimBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
          Nhập Sao Kê Lịch Sử & Dev Webhook Simulator
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Đổ dữ liệu sao kê CSV ngân hàng (có tự động loại bỏ giao dịch trùng)
          hoặc giả lập bắn email `mailalert@acb.com.vn` trực tiếp.
        </p>
      </div>

      {/* Section 1: CSV Importer */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileSpreadsheet className="size-4 text-primary" />
                Nhập Sao kê Ngân hàng (CSV)
              </CardTitle>
              <CardDescription className="text-xs">
                Tự động nhận diện cột Ngày, Ghi có (+), Ghi nợ (-), Nội dung và
                chống trùng bằng khóa SHA-256.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleLoadSample20Rows}
              className="text-xs font-medium"
            >
              Nạp thử file mẫu 20 dòng (3 dòng trùng)
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Target Bank Info */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs">Mã Ngân hàng</Label>
              <Input
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value.toUpperCase())}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tên Ngân hàng</Label>
              <Input
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Số tài khoản</Label>
              <Input
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>
          </div>

          {/* Dropzone / File Input */}
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border hover:border-primary/60 bg-muted/30 p-6 text-center transition-colors">
            <FileUp className="size-7 text-primary mb-2" />
            <span className="text-xs sm:text-sm font-semibold">
              {fileName
                ? `Đã chọn: ${fileName} (${rawCsvObjects.length} dòng)`
                : "Kéo thả hoặc bấm để chọn file sao kê .CSV"}
            </span>
            <span className="mt-1 text-[11px] text-muted-foreground">
              Hỗ trợ sao kê xuất từ ACB ONE, Vietcombank, MBBank, Techcombank...
            </span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => handleFileUpload(e.target.files?.[0])}
            />
          </label>

          {/* Column Mapper */}
          {csvHeaders.length > 0 && (
            <div className="space-y-3 rounded-xl border bg-muted/30 p-3.5">
              <p className="text-xs font-semibold">
                Ánh xạ cột dữ liệu ({rawCsvObjects.length} dòng)
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
                {(
                  [
                    { key: "occurredAtCol", label: "Cột Ngày giờ *" },
                    { key: "contentCol", label: "Cột Nội dung *" },
                    { key: "creditCol", label: "Cột Ghi có (+)" },
                    { key: "debitCol", label: "Cột Ghi nợ (-)" },
                    { key: "amountCol", label: "Hoặc 1 cột Số tiền" },
                    { key: "directionCol", label: "Cột Loại Vào/Ra" },
                    { key: "referenceCol", label: "Cột Mã tham chiếu" },
                    { key: "balanceCol", label: "Cột Số dư sau GD" },
                  ] as const
                ).map((field) => (
                  <div key={field.key} className="space-y-1">
                    <Label className="text-[11px]">{field.label}</Label>
                    <select
                      value={mapping[field.key]}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      className="h-8 w-full rounded-lg border bg-background px-2 text-xs"
                    >
                      <option value="">-- Không dùng --</option>
                      {csvHeaders.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={previewLoading}
                  onClick={() => void handlePreview()}
                >
                  {previewLoading && (
                    <Loader2 className="size-3.5 animate-spin" />
                  )}
                  Kiểm tra trùng lặp & Xem trước
                </Button>

                <Button
                  type="button"
                  size="sm"
                  disabled={commitLoading}
                  onClick={() => void handleCommitImport()}
                >
                  {commitLoading && (
                    <Loader2 className="size-3.5 animate-spin" />
                  )}
                  Xác nhận Import vào Database
                </Button>
              </div>
            </div>
          )}

          {/* Commit Result Banner */}
          {commitSummary && (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>
                Đã nhập thành công{" "}
                <strong>{commitSummary.importedCount} giao dịch mới</strong> • Tự
                động bỏ qua{" "}
                <strong>{commitSummary.duplicateCount} dòng trùng lặp</strong>
                {commitSummary.invalidCount > 0
                  ? ` • ${commitSummary.invalidCount} dòng lỗi`
                  : ""}
                .
              </span>
            </div>
          )}

          {/* Preview Table */}
          {preview && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="secondary">Tổng: {preview.totalRows} dòng</Badge>
                <Badge className="bg-emerald-600 text-white">
                  Mới hợp lệ: {preview.newCount}
                </Badge>
                <Badge variant="outline">
                  Trùng lặp (sẽ bỏ qua): {preview.duplicateCount}
                </Badge>
                {preview.invalidCount > 0 && (
                  <Badge variant="destructive">
                    Lỗi định dạng: {preview.invalidCount}
                  </Badge>
                )}
              </div>

              <div className="max-h-72 overflow-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-14">Dòng</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead>Số tiền</TableHead>
                      <TableHead>Nội dung</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.previewRows.map((r) => (
                      <TableRow key={r.rowIndex}>
                        <TableCell className="font-mono text-xs">
                          #{r.rowIndex}
                        </TableCell>
                        <TableCell>
                          {r.status === "new" && (
                            <Badge variant="secondary" className="text-[10px]">
                              Mới
                            </Badge>
                          )}
                          {r.status === "duplicate" && (
                            <Badge variant="outline" className="text-[10px]">
                              Trùng lặp
                            </Badge>
                          )}
                          {r.status === "invalid" && (
                            <Badge variant="destructive" className="text-[10px]">
                              Lỗi
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs font-semibold">
                          {r.amountFormatted ?? "—"}
                        </TableCell>
                        <TableCell className="text-xs max-w-md truncate">
                          {r.rawContent ?? r.error}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Section 2: Dev Email Webhook Simulator */}
      {showDevSimulator && (
        <Card className="border-primary/30">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <Zap className="size-4 text-primary" />
                Dev Email Webhook Simulator (`mailalert@acb.com.vn`)
              </CardTitle>
              <Badge variant="outline" className="font-mono text-[10px]">
                DEV MODE
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Bắn email biến động số dư ACB ONE giả lập đi qua 100% pipeline thật
              (Parser Registry → Regex Nội dung → Luật phân loại → Chống trùng →
              Cập nhật Số dư & Realtime).
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={simBusy}
                onClick={() => void triggerSimulator("random_in")}
                className="gap-1.5 text-xs"
              >
                <Play className="size-3.5" />
                Bắn Email Ghi Có (+) Ngẫu nhiên
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={simBusy}
                onClick={() => void triggerSimulator("random_out")}
                className="gap-1.5 text-xs"
              >
                <Play className="size-3.5" />
                Bắn Email Ghi Nợ (-) Ngẫu nhiên
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={simBusy}
                onClick={() => void triggerSimulator("bilingual_html")}
                className="gap-1.5 text-xs"
              >
                Bắn Email Song Ngữ HTML ACB
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={simBusy}
                onClick={() => void triggerSimulator("duplicate_test")}
                className="gap-1.5 text-xs"
              >
                <Repeat className="size-3.5" />
                Gửi lặp Email vừa bắn (Test Idempotency)
              </Button>
            </div>

            {/* Custom Simulation Form */}
            <div className="grid grid-cols-1 gap-2.5 rounded-xl border bg-muted/30 p-3.5 sm:grid-cols-12 items-end">
              <div className="sm:col-span-2 space-y-1">
                <Label className="text-[11px]">Loại GD</Label>
                <select
                  value={simDirection}
                  onChange={(e) =>
                    setSimDirection(e.target.value as "in" | "out")
                  }
                  className="h-8 w-full rounded-lg border bg-background px-2 text-xs"
                >
                  <option value="in">Ghi có (+)</option>
                  <option value="out">Ghi nợ (-)</option>
                </select>
              </div>
              <div className="sm:col-span-2 space-y-1">
                <Label className="text-[11px]">Số tiền (VND)</Label>
                <Input
                  value={simAmount}
                  onChange={(e) => setSimAmount(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="sm:col-span-3 space-y-1">
                <Label className="text-[11px]">Tên người gửi</Label>
                <Input
                  value={simSender}
                  onChange={(e) => setSimSender(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="sm:col-span-3 space-y-1">
                <Label className="text-[11px]">Nội dung CK</Label>
                <Input
                  value={simDesc}
                  onChange={(e) => setSimDesc(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <Button
                  size="sm"
                  className="w-full h-8 text-xs"
                  disabled={simBusy}
                  onClick={() => void triggerSimulator("custom")}
                >
                  Bắn tùy chỉnh
                </Button>
              </div>
            </div>

            {simResponseJson && (
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  Kết quả phản hồi Pipeline JSON:
                </Label>
                <pre className="max-h-52 overflow-auto rounded-lg bg-muted p-3 font-mono text-[11px]">
                  {simResponseJson}
                </pre>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
