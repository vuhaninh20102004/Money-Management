"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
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
import { Badge } from "@/components/ui/badge";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createBrowserSupabaseClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const errorParam = searchParams.get("error");
  const setupParam = searchParams.get("setup");
  const nextPath = searchParams.get("next") || "/";

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    if (!supabase) {
      setFormError(
        "Chưa cấu hình NEXT_PUBLIC_SUPABASE_URL và NEXT_PUBLIC_SUPABASE_ANON_KEY trong file .env.local."
      );
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setFormError(
          error.message === "Invalid login credentials"
            ? "Email hoặc mật khẩu không chính xác."
            : error.message
        );
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Đã xảy ra lỗi khi đăng nhập."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-accent/30 p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/25">
            <Activity className="size-6" />
          </div>
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">
                BankPulse Personal
              </h1>
              <Badge variant="secondary" className="text-[11px] font-semibold">
                v1 • ACB ONE
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
               Trung tâm kiểm soát biến động số dư & Trợ lý AI tài chính cá nhân
            </p>
          </div>
        </div>

        <Card className="border-border/70 shadow-xl shadow-black/5">
          <CardHeader className="space-y-1 pb-4">
            <CardTitle className="text-lg flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" />
              Đăng nhập Chủ sở hữu
            </CardTitle>
            <CardDescription>
              Bảo mật Single-User: chỉ duy nhất email trong{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                ALLOWED_OWNER_EMAIL
              </code>{" "}
              được cấp quyền truy cập.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {errorParam === "forbidden" && (
              <div className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Truy cập bị từ chối (403 Forbidden)</p>
                  <p className="mt-0.5 opacity-90">
                    Tài khoản vừa đăng nhập không khớp với email chủ sở hữu đã khóa cứng
                    trong hệ thống. Phiên đã được tự động đăng xuất.
                  </p>
                </div>
              </div>
            )}

            {(!supabase || setupParam === "required") && (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Chưa điền biến môi trường Supabase (.env.local)
                  </p>
                  <p className="opacity-90">
                    Mở file{" "}
                    <code className="font-mono font-semibold">SETUP_AND_TEST.md</code>{" "}
                    ở thư mục gốc dự án để điền{" "}
                    <code className="font-mono">.env.local</code>, đẩy bảng DB và đăng
                    nhập ngay trong 3 phút.
                  </p>
                </div>
              </div>
            )}

            {formError && (
              <div className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email chủ tài khoản</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="owner@gmail.com"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-9 h-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Mật khẩu</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••••••"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9 h-9"
                  />
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full font-semibold"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Đang xác thực...
                  </>
                ) : (
                  "Đăng nhập vào Dashboard"
                )}
              </Button>
            </form>

            <div className="rounded-lg bg-muted/60 p-3 text-[11px] text-muted-foreground space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-foreground/80">
                <CheckCircle2 className="size-3.5 text-primary" />
                Kiến trúc bảo mật Fintech v1
              </div>
              <p>
                • Mọi số liệu tiền tệ lưu chuẩn <code className="font-mono">BIGINT</code>{" "}
                VND & múi giờ <code className="font-mono">UTC+7</code>.
              </p>
              <p>
                • Webhook Email ACB ONE xác thực riêng bằng{" "}
                <code className="font-mono">timingSafeEqual</code>.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
