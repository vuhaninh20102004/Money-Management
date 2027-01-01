import { asc, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import {
  bankAccounts,
  categories,
  categorizationRules,
  webhookLogs,
} from "@/db/schema";
import { requireApiOwnerAuth } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/env";
import { formatVnd, parseVndToBigInt } from "@/lib/money";

const createAccountSchema = z.object({
  action: z.literal("upsert_account"),
  bankCode: z.string().trim().min(2).max(20),
  bankName: z.string().trim().min(2).max(80),
  accountNumber: z.string().trim().min(3).max(40),
  displayName: z.string().trim().min(2).max(120),
  currentBalanceVnd: z.union([z.string(), z.number()]).default("0"),
  syncMethod: z
    .enum([
      "gmail_script",
      "email_webhook",
      "csv_import",
      "manual",
      "sepay",
    ])
    .default("gmail_script"),
});

const createRuleSchema = z.object({
  action: z.literal("create_rule"),
  pattern: z.string().trim().min(1).max(120),
  matchType: z
    .enum(["contains", "starts_with", "exact", "regex"])
    .default("contains"),
  directionFilter: z.enum(["in", "out", "both"]).default("both"),
  categoryId: z.string().uuid(),
  priority: z.number().int().min(1).max(999).default(50),
});

const toggleRuleSchema = z.object({
  action: z.literal("toggle_rule"),
  ruleId: z.string().uuid(),
  isActive: z.boolean(),
});

const deleteRuleSchema = z.object({
  action: z.literal("delete_rule"),
  ruleId: z.string().uuid(),
});

const settingsMutationSchema = z.discriminatedUnion("action", [
  createAccountSchema,
  createRuleSchema,
  toggleRuleSchema,
  deleteRuleSchema,
]);

export async function GET() {
  const authError = await requireApiOwnerAuth();
  if (authError) return authError;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      dbConfigured: false,
      accounts: [],
      categories: [],
      rules: [],
      webhookLogs: [],
    });
  }

  const db = getDb();
  const [accountsRows, categoriesRows, rulesRows, logsRows] = await Promise.all([
    db.select().from(bankAccounts).orderBy(asc(bankAccounts.createdAt)),
    db.select().from(categories).orderBy(asc(categories.name)),
    db
      .select({
        rule: categorizationRules,
        category: categories,
      })
      .from(categorizationRules)
      .leftJoin(categories, eq(categorizationRules.categoryId, categories.id))
      .orderBy(asc(categorizationRules.priority)),
    db
      .select()
      .from(webhookLogs)
      .orderBy(desc(webhookLogs.receivedAt))
      .limit(50),
  ]);

  return NextResponse.json({
    dbConfigured: true,
    accounts: accountsRows.map((a) => ({
      id: a.id,
      accountType: a.accountType,
      bankCode: a.bankCode,
      bankName: a.bankName,
      accountNumber: a.accountNumber,
      displayName: a.displayName,
      syncMethod: a.syncMethod,
      currentBalanceVnd: a.currentBalanceVnd.toString(),
      currentBalanceFormatted: formatVnd(a.currentBalanceVnd),
      lastSyncedAt: a.lastSyncedAt ? a.lastSyncedAt.toISOString() : null,
      isActive: a.isActive,
    })),
    categories: categoriesRows.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      direction: c.direction,
      colorHex: c.colorHex,
    })),
    rules: rulesRows.map(({ rule, category }) => ({
      id: rule.id,
      pattern: rule.pattern,
      matchType: rule.matchType,
      directionFilter: rule.directionFilter,
      categoryId: rule.categoryId,
      categoryName: category?.name ?? "Chưa gắn",
      categoryColorHex: category?.colorHex ?? "#94a3b8",
      priority: rule.priority,
      isActive: rule.isActive,
    })),
    webhookLogs: logsRows.map((log) => ({
      id: log.id,
      source: log.source,
      status: log.status,
      idempotencyKey: log.idempotencyKey,
      errorMessage: log.errorMessage,
      payload: log.payload,
      receivedAt: log.receivedAt.toISOString(),
    })),
  });
}

export async function POST(request: Request) {
  const authError = await requireApiOwnerAuth();
  if (authError) return authError;

  try {
    const rawBody = await request.json();
    const parsed = settingsMutationSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dữ liệu cài đặt không hợp lệ.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const db = getDb();
    const payload = parsed.data;

    switch (payload.action) {
      case "upsert_account": {
        const balance = parseVndToBigInt(payload.currentBalanceVnd);
        const [acc] = await db
          .insert(bankAccounts)
          .values({
            accountType: "bank",
            bankCode: payload.bankCode.toUpperCase(),
            bankName: payload.bankName,
            accountNumber: payload.accountNumber,
            displayName: payload.displayName,
            syncMethod: payload.syncMethod,
            currentBalanceVnd: balance,
            includeInNetWorth: true,
            lastSyncedAt: new Date(),
            isActive: true,
          })
          .onConflictDoUpdate({
            target: [bankAccounts.bankCode, bankAccounts.accountNumber],
            set: {
              bankName: payload.bankName,
              displayName: payload.displayName,
              syncMethod: payload.syncMethod,
              currentBalanceVnd: balance,
              lastSyncedAt: new Date(),
            },
          })
          .returning();
        return NextResponse.json({ success: true, accountId: acc.id });
      }

      case "create_rule": {
        const [rule] = await db
          .insert(categorizationRules)
          .values({
            pattern: payload.pattern,
            matchType: payload.matchType,
            directionFilter: payload.directionFilter,
            categoryId: payload.categoryId,
            priority: payload.priority,
            isActive: true,
          })
          .returning();
        return NextResponse.json({ success: true, ruleId: rule.id });
      }

      case "toggle_rule": {
        await db
          .update(categorizationRules)
          .set({ isActive: payload.isActive })
          .where(eq(categorizationRules.id, payload.ruleId));
        return NextResponse.json({ success: true });
      }

      case "delete_rule": {
        await db
          .delete(categorizationRules)
          .where(eq(categorizationRules.id, payload.ruleId));
        return NextResponse.json({ success: true });
      }
    }
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Lỗi cập nhật cài đặt.",
      },
      { status: 500 }
    );
  }
}
