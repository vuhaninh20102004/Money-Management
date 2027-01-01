CREATE TABLE "ai_chat_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"role" text NOT NULL,
	"parts" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_chat_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bank_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_type" text DEFAULT 'bank' NOT NULL,
	"bank_code" text NOT NULL,
	"bank_name" text NOT NULL,
	"account_number" text NOT NULL,
	"display_name" text NOT NULL,
	"sync_method" text DEFAULT 'gmail_script' NOT NULL,
	"current_balance_vnd" bigint DEFAULT 0 NOT NULL,
	"credit_limit_vnd" bigint,
	"include_in_net_worth" boolean DEFAULT true NOT NULL,
	"last_synced_at" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"direction" text NOT NULL,
	"color_hex" text DEFAULT '#64748b' NOT NULL,
	"icon_name" text DEFAULT 'tag' NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categorization_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pattern" text NOT NULL,
	"match_type" text DEFAULT 'contains' NOT NULL,
	"direction_filter" text DEFAULT 'both' NOT NULL,
	"category_id" uuid,
	"counterparty_id" uuid,
	"priority" integer DEFAULT 100 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "counterparties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"display_name" text NOT NULL,
	"normalized_key" text NOT NULL,
	"default_category_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank_account_id" uuid,
	"idempotency_key" text NOT NULL,
	"external_id" text,
	"reference_code" text,
	"direction" text NOT NULL,
	"amount_vnd" bigint NOT NULL,
	"balance_after_vnd" bigint,
	"occurred_at" timestamp with time zone NOT NULL,
	"raw_content" text NOT NULL,
	"clean_content" text,
	"counterparty_raw" text,
	"counterparty_id" uuid,
	"category_id" uuid,
	"source" text DEFAULT 'email_webhook' NOT NULL,
	"is_internal_transfer" boolean DEFAULT false NOT NULL,
	"transfer_pair_id" uuid,
	"is_excluded" boolean DEFAULT false NOT NULL,
	"personal_note" text,
	"raw_payload" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhook_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"status" text NOT NULL,
	"idempotency_key" text,
	"error_message" text,
	"payload" jsonb,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_chat_messages" ADD CONSTRAINT "ai_chat_messages_session_id_ai_chat_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."ai_chat_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categorization_rules" ADD CONSTRAINT "categorization_rules_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categorization_rules" ADD CONSTRAINT "categorization_rules_counterparty_id_counterparties_id_fk" FOREIGN KEY ("counterparty_id") REFERENCES "public"."counterparties"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "counterparties" ADD CONSTRAINT "counterparties_default_category_id_categories_id_fk" FOREIGN KEY ("default_category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_bank_account_id_bank_accounts_id_fk" FOREIGN KEY ("bank_account_id") REFERENCES "public"."bank_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_counterparty_id_counterparties_id_fk" FOREIGN KEY ("counterparty_id") REFERENCES "public"."counterparties"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_ai_messages_session_created" ON "ai_chat_messages" USING btree ("session_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_bank_accounts_code_number" ON "bank_accounts" USING btree ("bank_code","account_number");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_categories_slug" ON "categories" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "idx_rules_active_priority" ON "categorization_rules" USING btree ("is_active","priority");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_counterparties_normalized_key" ON "counterparties" USING btree ("normalized_key");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_tx_idempotency_key" ON "transactions" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "idx_tx_occurred_at_desc" ON "transactions" USING btree ("occurred_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_tx_direction_occurred" ON "transactions" USING btree ("direction","occurred_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_tx_counterparty" ON "transactions" USING btree ("counterparty_id","occurred_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_tx_category" ON "transactions" USING btree ("category_id","occurred_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_tx_account_occurred" ON "transactions" USING btree ("bank_account_id","occurred_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_webhook_logs_received_desc" ON "webhook_logs" USING btree ("received_at" DESC NULLS LAST);