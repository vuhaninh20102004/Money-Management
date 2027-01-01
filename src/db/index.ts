import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/db/schema";
import { getDatabaseEnv } from "@/lib/env";

export type AppDb = PostgresJsDatabase<typeof schema>;

declare global {
  // Singleton across Next.js HMR reloads in development
  var __bankpulseSqlClient: postgres.Sql | undefined;
  var __bankpulseDrizzleDb: AppDb | undefined;
  var __bankpulseDbUrl: string | undefined;
}

function resolveConnectionUrl(rawUrl: string): {
  url: string;
  isTransactionPooler: boolean;
  isSupabase: boolean;
} {
  const isSupabase =
    rawUrl.includes("supabase.co") || rawUrl.includes("supabase.com");

  try {
    const parsed = new URL(rawUrl);
    // Supabase Transaction Pooler (:6543) stalls on concurrent postgres.js Promise.all pipelining.
    // Switching the pooler host to Session Pooler (:5432) preserves IPv4 support while enabling
    // full pipelining + prepared statements with zero timeouts.
    if (
      parsed.hostname.includes("pooler.supabase.com") &&
      parsed.port === "6543"
    ) {
      parsed.port = "5432";
      return {
        url: parsed.toString(),
        isTransactionPooler: false,
        isSupabase: true,
      };
    }
  } catch {
    // Keep rawUrl if parsing fails
  }

  return {
    url: rawUrl,
    isTransactionPooler: rawUrl.includes(":6543"),
    isSupabase,
  };
}

/**
 * Lazily initializes and returns the Drizzle ORM client.
 * Never connects or throws at module import time so `tsc`, `lint`, `vitest`, and `next build` work 100% offline.
 */
export function getDb(): AppDb {
  const { DATABASE_URL } = getDatabaseEnv();
  const resolved = resolveConnectionUrl(DATABASE_URL);

  if (
    globalThis.__bankpulseDrizzleDb &&
    globalThis.__bankpulseDbUrl === resolved.url
  ) {
    return globalThis.__bankpulseDrizzleDb;
  }

  const sqlClient = postgres(resolved.url, {
    prepare: !resolved.isTransactionPooler,
    fetch_types: !resolved.isTransactionPooler,
    ssl: resolved.isSupabase ? "require" : undefined,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 15,
  });

  const instance = drizzle(sqlClient, { schema });

  globalThis.__bankpulseSqlClient = sqlClient;
  globalThis.__bankpulseDrizzleDb = instance;
  globalThis.__bankpulseDbUrl = resolved.url;

  return instance;
}
