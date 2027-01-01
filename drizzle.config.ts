import fs from "node:fs";
import { defineConfig } from "drizzle-kit";

if (fs.existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

function getMigrationUrl(): string {
  const raw =
    process.env.DATABASE_URL ||
    process.env.DIRECT_URL ||
    "postgresql://postgres:postgres@localhost:5432/bankpulse";

  // Supabase Transaction Pooler (port 6543) does not support drizzle-kit push DDL/prepared statements.
  // Switch pooler port 6543 -> 5432 (Session Pooler), which supports both IPv4 and drizzle-kit push.
  try {
    const parsed = new URL(raw);
    if (parsed.hostname.includes("pooler.supabase.com") && parsed.port === "6543") {
      parsed.port = "5432";
      return parsed.toString();
    }
  } catch {
    // Keep raw URL if parsing fails
  }
  return raw;
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: getMigrationUrl(),
  },
  strict: true,
  verbose: true,
});
