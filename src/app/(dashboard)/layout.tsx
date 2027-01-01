import React, { Suspense } from "react";
import { getAuthenticatedOwner } from "@/lib/auth";
import { AiDrawerProvider } from "@/components/ai/ai-drawer-context";
import { AppShell } from "@/components/layout/AppShell";

async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const { owner } = await getAuthenticatedOwner();

  return <AppShell ownerEmail={owner?.email ?? null}>{children}</AppShell>;
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AiDrawerProvider>
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-background text-xs text-muted-foreground">
            Đang tải không gian làm việc BankPulse...
          </div>
        }
      >
        <AuthenticatedShell>{children}</AuthenticatedShell>
      </Suspense>
    </AiDrawerProvider>
  );
}
