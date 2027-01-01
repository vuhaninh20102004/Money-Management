"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

function isValidPublicSupabaseEnv(url?: string, key?: string): boolean {
  if (!url || !key) return false;
  if (url.includes("[PROJECT-REF]") || key === "eyJ...") return false;
  return url.startsWith("http://") || url.startsWith("https://");
}

export function createBrowserSupabaseClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!isValidPublicSupabaseEnv(url, anonKey)) {
    return null;
  }

  if (!browserClient) {
    browserClient = createBrowserClient(url!, anonKey!);
  }

  return browserClient;
}
