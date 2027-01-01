import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/db/schema";
import { getDatabaseEnv } from "@/lib/env";

export type AppDb = PostgresJsDatabase<typeof schema>;

declare global {
  // Singleton across Next.js HMR reloads in development
  var __bankpulseSqlClient: postgres.Sql | undefined;
  var __bankpulseDrizzleDb: AppDb | undefined;
}

/**
 * Lazily initializes and returns the Drizzle ORM client.
 * Never connects or throws at module import time so `tsc`, `lint`, `vitest`, and `next build` work 100% offline.
 * Sets `prepare: false` automatically for Supabase Transaction Pooler (port 6543 / Supavisor / PgBouncer).
 */
export function getDb(): AppDb {
  if (globalThis.__bankpulseDrizzleDb) {
    return globalThis.__bankpulseDrizzleDb;
  }

  const { DATABASE_URL } = getDatabaseEnv();
  const isTransactionPooler =
    DATABASE_URL.includes(":6543") || DATABASE_URL.includes("pooler.supabase.com");

  const sqlClient =
    globalThis.__bankpulseSqlClient ??
    postgres(DATABASE_URL, {
      prepare: !isTransactionPooler,
      max: process.env.NODE_ENV === "production" ? 5 : 10,
      idle_timeout: 20,
      connect_timeout: 15,
    });

  const instance = drizzle(sqlClient, { schema });

  if (process.env.NODE_ENV !== "production") {
    globalThis.__bankpulseSqlClient = sqlClient;
    globalThis.__bankpulseDrizzleDb = instance;
  } else {
    globalThis.__bankpulseDrizzleDb = instance;
  }

  return instance;
}
