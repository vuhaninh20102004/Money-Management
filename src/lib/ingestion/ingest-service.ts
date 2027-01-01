import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  bankAccounts,
  categories,
  categorizationRules,
  counterparties,
  transactions,
  webhookLogs,
  type BankAccount,
  type CategorizationRule,
  type Category,
} from "@/db/schema";
import {
  enrichTransactionMetadataWithAi,
  parseFallbackBankEmailWithAi,
} from "@/lib/ingestion/ai-enricher";
import {
  buildEmailIdempotencyKey,
  parseBankEmailWithRegistry,
} from "@/lib/ingestion/email-parsers/registry";
import type {
  IngestResult,
  NormalizedTransactionInput,
  RawEmailWebhook,
} from "@/lib/ingestion/types";
import {
  normalizeCounterpartyKey,
  parseVnTransferContent,
} from "@/lib/ingestion/vn-content-parser";
import { absBigInt } from "@/lib/money";

export interface IngestionStore {
  logWebhook(entry: {
    source: string;
    status: string;
    idempotencyKey?: string | null;
    errorMessage?: string | null;
    payload?: Record<string, unknown> | null;
  }): Promise<void>;

  executeAtomicIngest(
    input: NormalizedTransactionInput,
    options?: { allowAiMetadataEnrichment?: boolean }
  ): Promise<{
    duplicate: boolean;
    transactionId: string;
    bankAccountId: string;
  }>;
}

export function matchesCategorizationRule(
  rule: Pick<
    CategorizationRule,
    "pattern" | "matchType" | "directionFilter" | "isActive"
  >,
  direction: "in" | "out",
  haystack: string
): boolean {
  if (!rule.isActive) return false;
  if (rule.directionFilter !== "both" && rule.directionFilter !== direction) {
    return false;
  }

  const normalizedHaystack = haystack.toUpperCase();
  const normalizedPattern = rule.pattern.trim().toUpperCase();
  if (!normalizedPattern) return false;

  switch (rule.matchType) {
    case "contains":
      return normalizedHaystack.includes(normalizedPattern);
    case "starts_with":
      return normalizedHaystack.startsWith(normalizedPattern);
    case "exact":
      return normalizedHaystack === normalizedPattern;
    case "regex":
      try {
        return new RegExp(rule.pattern, "i").test(haystack);
      } catch {
        return false;
      }
    default:
      return false;
  }
}

export function createDrizzleIngestionStore(): IngestionStore {
  return {
    async logWebhook(entry) {
      const db = getDb();
      await db.insert(webhookLogs).values({
        source: entry.source,
        status: entry.status,
        idempotencyKey: entry.idempotencyKey ?? null,
        errorMessage: entry.errorMessage ?? null,
        payload: entry.payload ?? null,
      });
    },

    async executeAtomicIngest(input, options) {
      const db = getDb();

      // Fast pre-check for duplicate idempotencyKey before heavy work
      const existing = await db
        .select({
          id: transactions.id,
          bankAccountId: transactions.bankAccountId,
        })
        .from(transactions)
        .where(eq(transactions.idempotencyKey, input.idempotencyKey))
        .limit(1);

      if (existing.length > 0) {
        return {
          duplicate: true,
          transactionId: existing[0].id,
          bankAccountId: existing[0].bankAccountId ?? "",
        };
      }

      // Tier-1 Regex content parsing
      const parsedContent = parseVnTransferContent(input.rawContent);
      let counterpartyRaw =
        input.counterpartyRaw?.trim() || parsedContent.counterpartyRaw;
      let cleanContent =
        input.cleanContent?.trim() || parsedContent.cleanContent || input.rawContent;
      let isInternalTransfer =
        input.isInternalTransferHint ?? parsedContent.isLikelyInternalTransfer;
      const referenceCode =
        input.referenceCode?.trim() || parsedContent.referenceCodeHint || null;

      // Load categories & rules for resolution
      const [allCategories, activeRules] = await Promise.all([
        db.select().from(categories),
        db
          .select()
          .from(categorizationRules)
          .where(eq(categorizationRules.isActive, true))
          .orderBy(asc(categorizationRules.priority)),
      ]);

      const categoryBySlug = new Map<string, Category>(
        allCategories.map((c) => [c.slug, c])
      );

      let matchedCategoryId: string | null = input.categorySlugHint
        ? (categoryBySlug.get(input.categorySlugHint)?.id ?? null)
        : null;
      let matchedCounterpartyId: string | null = null;

      // Apply user/system categorization rules (ordered by priority ASC)
      const searchTextForRules = `${input.rawContent} ${cleanContent} ${counterpartyRaw ?? ""}`;
      for (const rule of activeRules) {
        if (matchesCategorizationRule(rule, input.direction, searchTextForRules)) {
          if (!matchedCategoryId && rule.categoryId) {
            matchedCategoryId = rule.categoryId;
          }
          if (!matchedCounterpartyId && rule.counterpartyId) {
            matchedCounterpartyId = rule.counterpartyId;
          }
          if (matchedCategoryId) break;
        }
      }

      // Match or create Counterparty from counterpartyRaw
      if (!matchedCounterpartyId && counterpartyRaw) {
        const normKey = normalizeCounterpartyKey(counterpartyRaw);
        if (normKey.length >= 3) {
          const existingCp = await db
            .select()
            .from(counterparties)
            .where(eq(counterparties.normalizedKey, normKey))
            .limit(1);

          if (existingCp.length > 0) {
            matchedCounterpartyId = existingCp[0].id;
            if (!matchedCategoryId && existingCp[0].defaultCategoryId) {
              matchedCategoryId = existingCp[0].defaultCategoryId;
            }
          } else {
            const insertedCp = await db
              .insert(counterparties)
              .values({
                displayName: counterpartyRaw,
                normalizedKey: normKey,
                defaultCategoryId: matchedCategoryId,
              })
              .onConflictDoUpdate({
                target: counterparties.normalizedKey,
                set: { displayName: counterpartyRaw },
              })
              .returning();
            if (insertedCp[0]) {
              matchedCounterpartyId = insertedCp[0].id;
            }
          }
        }
      }

      // Optional Tier-2 AI metadata enrichment if neither counterparty nor category matched
      if (
        options?.allowAiMetadataEnrichment &&
        !matchedCategoryId &&
        !counterpartyRaw &&
        allCategories.length > 0
      ) {
        const aiMeta = await enrichTransactionMetadataWithAi({
          rawContent: input.rawContent,
          direction: input.direction,
          availableCategories: allCategories.map((c) => ({
            slug: c.slug,
            name: c.name,
            direction: c.direction,
          })),
        });
        if (aiMeta) {
          cleanContent = aiMeta.cleanContent || cleanContent;
          isInternalTransfer = isInternalTransfer || aiMeta.isInternalTransfer;
          if (aiMeta.categorySlug) {
            matchedCategoryId = categoryBySlug.get(aiMeta.categorySlug)?.id ?? null;
          }
          if (aiMeta.counterpartyName) {
            counterpartyRaw = aiMeta.counterpartyName;
          }
        }
      }

      // Fallback category: internal-transfer or uncategorized
      if (!matchedCategoryId) {
        if (isInternalTransfer && categoryBySlug.has("internal-transfer")) {
          matchedCategoryId = categoryBySlug.get("internal-transfer")!.id;
        } else if (categoryBySlug.has("uncategorized")) {
          matchedCategoryId = categoryBySlug.get("uncategorized")!.id;
        }
      }

      // Atomic DB write: resolve bank_accounts + insert transaction ON CONFLICT DO NOTHING + update balance
      return await db.transaction(async (tx) => {
        let account: BankAccount | undefined;

        const foundAccounts = await tx
          .select()
          .from(bankAccounts)
          .where(eq(bankAccounts.bankCode, input.bankCode));

        account =
          foundAccounts.find((a) => a.accountNumber === input.accountNumber) ??
          (input.accountNumber === "ACB-DEFAULT" || input.accountNumber === "UNKNOWN"
            ? foundAccounts[0]
            : undefined);

        if (!account) {
          const [createdAcc] = await tx
            .insert(bankAccounts)
            .values({
              accountType: "bank",
              bankCode: input.bankCode,
              bankName: input.bankName,
              accountNumber: input.accountNumber,
              displayName: `${input.bankName} (${input.accountNumber})`,
              syncMethod:
                input.source === "csv_import" ? "csv_import" : "gmail_script",
              currentBalanceVnd: input.balanceAfterVnd ?? 0n,
              includeInNetWorth: true,
              lastSyncedAt: new Date(),
              isActive: true,
            })
            .onConflictDoUpdate({
              target: [bankAccounts.bankCode, bankAccounts.accountNumber],
              set: { lastSyncedAt: new Date() },
            })
            .returning();
          account = createdAcc;
        }

        const positiveAmount = absBigInt(input.amountVnd);

        const insertedTx = await tx
          .insert(transactions)
          .values({
            bankAccountId: account.id,
            idempotencyKey: input.idempotencyKey,
            externalId: input.externalId ?? null,
            referenceCode,
            direction: input.direction,
            amountVnd: positiveAmount,
            balanceAfterVnd: input.balanceAfterVnd ?? null,
            occurredAt: input.occurredAt,
            rawContent: input.rawContent,
            cleanContent,
            counterpartyRaw,
            counterpartyId: matchedCounterpartyId,
            categoryId: matchedCategoryId,
            source: input.source,
            isInternalTransfer,
            isExcluded: false,
            rawPayload: input.rawPayload ?? null,
          })
          .onConflictDoNothing({ target: transactions.idempotencyKey })
          .returning({ id: transactions.id });

        if (insertedTx.length === 0) {
          const [dup] = await tx
            .select({ id: transactions.id })
            .from(transactions)
            .where(eq(transactions.idempotencyKey, input.idempotencyKey))
            .limit(1);

          return {
            duplicate: true,
            transactionId: dup?.id ?? "",
            bankAccountId: account.id,
          };
        }

        // Update bank account current balance
        const nextBalance =
          input.balanceAfterVnd !== undefined && input.balanceAfterVnd !== null
            ? input.balanceAfterVnd
            : input.direction === "in"
              ? account.currentBalanceVnd + positiveAmount
              : account.currentBalanceVnd - positiveAmount;

        await tx
          .update(bankAccounts)
          .set({
            currentBalanceVnd: nextBalance,
            lastSyncedAt: new Date(),
          })
          .where(eq(bankAccounts.id, account.id));

        return {
          duplicate: false,
          transactionId: insertedTx[0].id,
          bankAccountId: account.id,
        };
      });
    },
  };
}

/**
 * Ingests an already-normalized transaction (used by Email Webhook, CSV Import, Manual Creation, Dev Simulator).
 */
export async function ingestNormalizedTransaction(
  input: NormalizedTransactionInput,
  store: IngestionStore = createDrizzleIngestionStore(),
  options: { skipWebhookLog?: boolean; allowAiMetadataEnrichment?: boolean } = {}
): Promise<IngestResult> {
  const res = await store.executeAtomicIngest(input, {
    allowAiMetadataEnrichment: options.allowAiMetadataEnrichment,
  });

  if (!options.skipWebhookLog) {
    await store.logWebhook({
      source: input.source,
      status: res.duplicate
        ? "duplicate"
        : input.usedAiFallback
          ? "ai_fallback"
          : "processed",
      idempotencyKey: input.idempotencyKey,
      errorMessage: input.usedAiFallback
        ? "Regex trả null — đã bóc tách thành công bằng Gemini AI Fallback"
        : null,
      payload: input.rawPayload ?? null,
    });
  }

  return {
    success: true,
    duplicate: res.duplicate,
    bank: input.bankCode,
    transactionId: res.transactionId,
    usedAiFallback: input.usedAiFallback,
  };
}

/**
 * Primary v1 Email-to-Webhook Ingestion Pipeline:
 * 1. Route email to matching parser in Registry (v1: acbEmailParser for mailalert@acb.com.vn)
 * 2. Fallback to Gemini 2.5 Flash Structured Output if bank template changed unexpectedly
 * 3. Compute deterministic idempotency key (`email:{messageId}` or `email:{sha256(...)}`)
 * 4. Atomically write transaction, match rules/counterparties, update balance & log webhook
 */
export async function ingestEmailWebhook(
  payload: RawEmailWebhook,
  options: {
    store?: IngestionStore;
    sourceOverride?: "email_webhook" | "dev_simulator";
    fallbackParser?: (payload: RawEmailWebhook) => Promise<
      import("@/lib/ingestion/types").ParsedBankEmail | null
    >;
  } = {}
): Promise<IngestResult> {
  const store = options.store ?? createDrizzleIngestionStore();
  const source = options.sourceOverride ?? "email_webhook";

  let { parsed } = parseBankEmailWithRegistry(payload);
  let usedAiFallback = false;

  if (!parsed) {
    const fallbackFn = options.fallbackParser ?? parseFallbackBankEmailWithAi;
    parsed = await fallbackFn(payload);
    if (parsed) {
      usedAiFallback = true;
    }
  }

  if (!parsed) {
    await store.logWebhook({
      source,
      status: "ignored",
      idempotencyKey: payload.messageId ? `email:${payload.messageId}` : null,
      errorMessage:
        "Email không phải thông báo biến động số dư hoặc chưa có parser hỗ trợ.",
      payload: payload as unknown as Record<string, unknown>,
    });

    return {
      success: true,
      duplicate: false,
      bank: "UNKNOWN",
      transactionId: null,
      ignoredReason: "non_transaction_or_unrecognized_email",
    };
  }

  const idempotencyKey = buildEmailIdempotencyKey(payload, parsed);

  return await ingestNormalizedTransaction(
    {
      idempotencyKey,
      bankCode: parsed.bankCode,
      bankName: parsed.bankName,
      accountNumber: parsed.accountNumber,
      direction: parsed.direction,
      amountVnd: parsed.amountVnd,
      balanceAfterVnd: parsed.balanceAfterVnd,
      occurredAt: parsed.occurredAt,
      rawContent: parsed.rawContent,
      referenceCode: parsed.referenceCode,
      externalId: payload.messageId ?? null,
      source,
      rawPayload: payload as unknown as Record<string, unknown>,
      usedAiFallback,
    },
    store,
    {
      skipWebhookLog: false,
      allowAiMetadataEnrichment: true,
    }
  );
}
