import { z } from "zod";

export class EnvConfigurationError extends Error {
  public readonly missingVars: string[];

  constructor(message: string, missingVars: string[] = []) {
    super(message);
    this.name = "EnvConfigurationError";
    this.missingVars = missingVars;
  }
}

const NON_PLACEHOLDER_HINT =
  "Vui lòng điền giá trị thật vào file .env.local (xem hướng dẫn trong SETUP_AND_TEST.md).";

function isPlaceholder(value: string | undefined): boolean {
  if (!value || value.trim() === "") return true;
  const trimmed = value.trim();
  return (
    trimmed.includes("[PROJECT-REF]") ||
    trimmed.includes("[PASSWORD]") ||
    trimmed === "eyJ..." ||
    trimmed === "AIza..." ||
    trimmed === "email-ca-nhan-cua-ban@gmail.com" ||
    trimmed === "tao-chuoi-ngau-nhien-toi-thieu-32-ky-tu"
  );
}

const databaseEnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "Thiếu DATABASE_URL"),
  DIRECT_URL: z.string().optional(),
});

const supabasePublicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url("NEXT_PUBLIC_SUPABASE_URL phải là URL hợp lệ"),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(10, "Thiếu NEXT_PUBLIC_SUPABASE_ANON_KEY"),
});

const supabaseAdminEnvSchema = supabasePublicEnvSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10, "Thiếu SUPABASE_SERVICE_ROLE_KEY"),
});

const aiEnvSchema = z.object({
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(10, "Thiếu GOOGLE_GENERATIVE_AI_API_KEY"),
  AI_MODEL_ID: z.string().default("gemini-2.5-flash"),
});

const webhookEnvSchema = z.object({
  EMAIL_WEBHOOK_SECRET: z
    .string()
    .min(16, "EMAIL_WEBHOOK_SECRET cần tối thiểu 16 ký tự (khuyên dùng >= 32 ký tự)"),
  SEPAY_WEBHOOK_SECRET: z.string().optional(),
});

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL;
  return !isPlaceholder(url) && Boolean(url?.startsWith("postgres"));
}

export function isSupabaseConfigured(): boolean {
  return (
    !isPlaceholder(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    !isPlaceholder(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

export function isAiConfigured(): boolean {
  return !isPlaceholder(process.env.GOOGLE_GENERATIVE_AI_API_KEY);
}

export function isOwnerEmailConfigured(): boolean {
  return !isPlaceholder(process.env.ALLOWED_OWNER_EMAIL);
}

export function getDatabaseEnv() {
  if (!isDatabaseConfigured()) {
    throw new EnvConfigurationError(
      `Chưa cấu hình DATABASE_URL hợp lệ. ${NON_PLACEHOLDER_HINT}`,
      ["DATABASE_URL"]
    );
  }
  const parsed = databaseEnvSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL,
    DIRECT_URL: process.env.DIRECT_URL,
  });
  if (!parsed.success) {
    throw new EnvConfigurationError(
      `Cấu hình Database không hợp lệ: ${parsed.error.issues.map((i) => i.message).join(", ")}. ${NON_PLACEHOLDER_HINT}`,
      ["DATABASE_URL"]
    );
  }
  return parsed.data;
}

export function getSupabasePublicEnv() {
  if (!isSupabaseConfigured()) {
    throw new EnvConfigurationError(
      `Chưa cấu hình NEXT_PUBLIC_SUPABASE_URL hoặc NEXT_PUBLIC_SUPABASE_ANON_KEY. ${NON_PLACEHOLDER_HINT}`,
      ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]
    );
  }
  const parsed = supabasePublicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  if (!parsed.success) {
    throw new EnvConfigurationError(
      `Cấu hình Supabase không hợp lệ: ${parsed.error.issues.map((i) => i.message).join(", ")}.`,
      ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]
    );
  }
  return parsed.data;
}

export function getSupabaseAdminEnv() {
  if (isPlaceholder(process.env.SUPABASE_SERVICE_ROLE_KEY)) {
    throw new EnvConfigurationError(
      `Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY. ${NON_PLACEHOLDER_HINT}`,
      ["SUPABASE_SERVICE_ROLE_KEY"]
    );
  }
  const pub = getSupabasePublicEnv();
  const parsed = supabaseAdminEnvSchema.safeParse({
    ...pub,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
  if (!parsed.success) {
    throw new EnvConfigurationError(
      `Cấu hình Supabase Service Role không hợp lệ: ${parsed.error.issues.map((i) => i.message).join(", ")}.`,
      ["SUPABASE_SERVICE_ROLE_KEY"]
    );
  }
  return parsed.data;
}

export function getAllowedOwnerEmail(): string | null {
  const raw = process.env.ALLOWED_OWNER_EMAIL;
  if (isPlaceholder(raw)) return null;
  return raw!.trim().toLowerCase();
}

export function getAiEnv() {
  if (!isAiConfigured()) {
    throw new EnvConfigurationError(
      `Chưa cấu hình GOOGLE_GENERATIVE_AI_API_KEY cho Trợ lý AI. ${NON_PLACEHOLDER_HINT}`,
      ["GOOGLE_GENERATIVE_AI_API_KEY"]
    );
  }
  const parsed = aiEnvSchema.safeParse({
    GOOGLE_GENERATIVE_AI_API_KEY: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    AI_MODEL_ID: process.env.AI_MODEL_ID || "gemini-2.5-flash",
  });
  if (!parsed.success) {
    throw new EnvConfigurationError(
      `Cấu hình AI không hợp lệ: ${parsed.error.issues.map((i) => i.message).join(", ")}.`,
      ["GOOGLE_GENERATIVE_AI_API_KEY"]
    );
  }
  return parsed.data;
}

export function getEmailWebhookSecret(): string {
  const raw = process.env.EMAIL_WEBHOOK_SECRET;
  if (isPlaceholder(raw)) {
    throw new EnvConfigurationError(
      `Chưa cấu hình EMAIL_WEBHOOK_SECRET hợp lệ. ${NON_PLACEHOLDER_HINT}`,
      ["EMAIL_WEBHOOK_SECRET"]
    );
  }
  const parsed = webhookEnvSchema.safeParse({
    EMAIL_WEBHOOK_SECRET: raw,
    SEPAY_WEBHOOK_SECRET: process.env.SEPAY_WEBHOOK_SECRET,
  });
  if (!parsed.success) {
    throw new EnvConfigurationError(
      `EMAIL_WEBHOOK_SECRET không hợp lệ: ${parsed.error.issues.map((i) => i.message).join(", ")}.`,
      ["EMAIL_WEBHOOK_SECRET"]
    );
  }
  return parsed.data.EMAIL_WEBHOOK_SECRET;
}

export function getAppConfig() {
  return {
    timezone: process.env.NEXT_PUBLIC_APP_TIMEZONE || "Asia/Ho_Chi_Minh",
    enableDevSimulator:
      (process.env.NEXT_PUBLIC_ENABLE_DEV_SIMULATOR ?? "false").toLowerCase() === "true",
  };
}
