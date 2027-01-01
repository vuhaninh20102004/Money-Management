import React from "react";
import { getAllowedOwnerEmail } from "@/lib/env";
import { AiDrawerProvider } from "@/components/ai/ai-drawer-context";
import { AppShell } from "@/components/layout/AppShell";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ownerEmail = getAllowedOwnerEmail() || null;

  return (
    <AiDrawerProvider>
      <AppShell ownerEmail={ownerEmail}>{children}</AppShell>
    </AiDrawerProvider>
  );
}
