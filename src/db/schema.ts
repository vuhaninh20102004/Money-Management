import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export type AccountType =
  | "bank"
  | "ewallet"
  | "credit_card"
  | "cash"
  | "savings"
  | "investment";

export type SyncMethod =
  | "gmail_script"
  | "email_webhook"
  | "sepay"
  | "android_notif"
  | "ios_shortcut"
  | "csv_import"
  | "manual";

export type TransactionDirection = "in" | "out";
export type CategoryDirection = "in" | "out" | "both";
export type RuleMatchType = "contains" | "starts_with" | "exact" | "regex";

export const bankAccounts = pgTable(
  "bank_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    // Reserved v2 Unified Money Hub columns included from Phase 1 (Zero-Rewrite Foundation)
    accountType: text("account_type").$type<AccountType>().default("bank").notNull(),
    bankCode: text("bank_code").notNull(),
    bankName: text("bank_name").notNull(),
    accountNumber: text("account_number").notNull(),
    displayName: text("display_name").notNull(),
    syncMethod: text("sync_method").$type<SyncMethod>().default("gmail_script").notNull(),
    currentBalanceVnd: bigint("current_balance_vnd", { mode: "bigint" })
      .default(sql`0`)
      .notNull(),
    creditLimitVnd: bigint("credit_limit_vnd", { mode: "bigint" }),
    includeInNetWorth: boolean("include_in_net_worth").default(true).notNull(),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_bank_accounts_code_number").on(table.bankCode, table.accountNumber),
  ]
);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    direction: text("direction").$type<CategoryDirection>().notNull(),
    colorHex: text("color_hex").default("#64748b").notNull(),
    iconName: text("icon_name").default("tag").notNull(),
    isSystem: boolean("is_system").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("uq_categories_slug").on(table.slug)]
);

export const counterparties = pgTable(
  "counterparties",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    displayName: text("display_name").notNull(),
    normalizedKey: text("normalized_key").notNull(),
    defaultCategoryId: uuid("default_category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("uq_counterparties_normalized_key").on(table.normalizedKey)]
);

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bankAccountId: uuid("bank_account_id").references(() => bankAccounts.id, {
      onDelete: "set null",
    }),
    idempotencyKey: text("idempotency_key").notNull(),
    externalId: text("external_id"),
    referenceCode: text("reference_code"),
    direction: text("direction").$type<TransactionDirection>().notNull(),
    amountVnd: bigint("amount_vnd", { mode: "bigint" }).notNull(),
    balanceAfterVnd: bigint("balance_after_vnd", { mode: "bigint" }),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    rawContent: text("raw_content").notNull(),
    cleanContent: text("clean_content"),
    counterpartyRaw: text("counterparty_raw"),
    counterpartyId: uuid("counterparty_id").references(() => counterparties.id, {
      onDelete: "set null",
    }),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    source: text("source").default("email_webhook").notNull(),
    isInternalTransfer: boolean("is_internal_transfer").default(false).notNull(),
    // Reserved v2 auto transfer pairing column
    transferPairId: uuid("transfer_pair_id"),
    isExcluded: boolean("is_excluded").default(false).notNull(),
    personalNote: text("personal_note"),
    rawPayload: jsonb("raw_payload").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_tx_idempotency_key").on(table.idempotencyKey),
    index("idx_tx_occurred_at_desc").on(table.occurredAt.desc()),
    index("idx_tx_direction_occurred").on(table.direction, table.occurredAt.desc()),
    index("idx_tx_counterparty").on(table.counterpartyId, table.occurredAt.desc()),
    index("idx_tx_category").on(table.categoryId, table.occurredAt.desc()),
    index("idx_tx_account_occurred").on(table.bankAccountId, table.occurredAt.desc()),
  ]
);

export const categorizationRules = pgTable(
  "categorization_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pattern: text("pattern").notNull(),
    matchType: text("match_type").$type<RuleMatchType>().default("contains").notNull(),
    directionFilter: text("direction_filter")
      .$type<CategoryDirection>()
      .default("both")
      .notNull(),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "cascade",
    }),
    counterpartyId: uuid("counterparty_id").references(() => counterparties.id, {
      onDelete: "set null",
    }),
    priority: integer("priority").default(100).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_rules_active_priority").on(table.isActive, table.priority)]
);

export const webhookLogs = pgTable(
  "webhook_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    source: text("source").notNull(),
    status: text("status").notNull(),
    idempotencyKey: text("idempotency_key"),
    errorMessage: text("error_message"),
    payload: jsonb("payload").$type<Record<string, unknown> | null>(),
    receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_webhook_logs_received_desc").on(table.receivedAt.desc())]
);

export const aiChatSessions = pgTable("ai_chat_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const aiChatMessages = pgTable(
  "ai_chat_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .references(() => aiChatSessions.id, { onDelete: "cascade" })
      .notNull(),
    role: text("role").notNull(),
    parts: jsonb("parts").$type<unknown[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_ai_messages_session_created").on(table.sessionId, table.createdAt),
  ]
);

// Relations
export const bankAccountsRelations = relations(bankAccounts, ({ many }) => ({
  transactions: many(transactions),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  transactions: many(transactions),
  counterparties: many(counterparties),
  rules: many(categorizationRules),
}));

export const counterpartiesRelations = relations(counterparties, ({ one, many }) => ({
  defaultCategory: one(categories, {
    fields: [counterparties.defaultCategoryId],
    references: [categories.id],
  }),
  transactions: many(transactions),
  rules: many(categorizationRules),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  bankAccount: one(bankAccounts, {
    fields: [transactions.bankAccountId],
    references: [bankAccounts.id],
  }),
  counterparty: one(counterparties, {
    fields: [transactions.counterpartyId],
    references: [counterparties.id],
  }),
  category: one(categories, {
    fields: [transactions.categoryId],
    references: [categories.id],
  }),
}));

export const categorizationRulesRelations = relations(categorizationRules, ({ one }) => ({
  category: one(categories, {
    fields: [categorizationRules.categoryId],
    references: [categories.id],
  }),
  counterparty: one(counterparties, {
    fields: [categorizationRules.counterpartyId],
    references: [counterparties.id],
  }),
}));

export const aiChatSessionsRelations = relations(aiChatSessions, ({ many }) => ({
  messages: many(aiChatMessages),
}));

export const aiChatMessagesRelations = relations(aiChatMessages, ({ one }) => ({
  session: one(aiChatSessions, {
    fields: [aiChatMessages.sessionId],
    references: [aiChatSessions.id],
  }),
}));

export type BankAccount = typeof bankAccounts.$inferSelect;
export type NewBankAccount = typeof bankAccounts.$inferInsert;
export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type Counterparty = typeof counterparties.$inferSelect;
export type NewCounterparty = typeof counterparties.$inferInsert;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type CategorizationRule = typeof categorizationRules.$inferSelect;
export type NewCategorizationRule = typeof categorizationRules.$inferInsert;
export type WebhookLog = typeof webhookLogs.$inferSelect;
export type AiChatSession = typeof aiChatSessions.$inferSelect;
export type AiChatMessage = typeof aiChatMessages.$inferSelect;
