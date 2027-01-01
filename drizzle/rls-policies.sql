-- ============================================================================
-- BankPulse Personal (Money-Management) — Row Level Security & Realtime Setup
-- Run this SQL in Supabase SQL Editor after `pnpm db:push`
-- Replace 'your-owner-email@gmail.com' with your actual ALLOWED_OWNER_EMAIL
-- if you want browser-side Supabase Realtime subscriptions to receive rows.
-- ============================================================================

-- 1. Enable RLS on every public table (blocks all anonymous PostgREST access)
ALTER TABLE public.bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counterparties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categorization_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_chat_messages ENABLE ROW LEVEL SECURITY;

-- 2. Revoke direct table privileges from anon role (Defense in Depth)
REVOKE ALL ON public.bank_accounts FROM anon;
REVOKE ALL ON public.categories FROM anon;
REVOKE ALL ON public.counterparties FROM anon;
REVOKE ALL ON public.transactions FROM anon;
REVOKE ALL ON public.categorization_rules FROM anon;
REVOKE ALL ON public.webhook_logs FROM anon;
REVOKE ALL ON public.ai_chat_sessions FROM anon;
REVOKE ALL ON public.ai_chat_messages FROM anon;

-- 3. Owner-only policies for authenticated role (used by Supabase Realtime & Auth)
-- NOTE: Server-side Drizzle connects as postgres/service role; client Realtime uses authenticated JWT.
-- Update the email below to match your ALLOWED_OWNER_EMAIL in .env.local!

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'bank_accounts',
    'categories',
    'counterparties',
    'transactions',
    'categorization_rules',
    'webhook_logs',
    'ai_chat_sessions',
    'ai_chat_messages'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS owner_select_%I ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY owner_select_%I ON public.%I FOR SELECT TO authenticated USING ((select auth.uid()) IS NOT NULL AND lower(coalesce((select auth.jwt()) ->> ''email'', '''')) = lower(current_setting(''app.allowed_owner_email'', true)));',
      tbl,
      tbl
    );
  END LOOP;
END $$;

-- Alternative direct single-owner policy (uncomment & replace your email for Supabase Realtime):
-- DROP POLICY IF EXISTS owner_realtime_tx ON public.transactions;
-- CREATE POLICY owner_realtime_tx ON public.transactions
--   FOR SELECT TO authenticated
--   USING (lower((select auth.jwt()) ->> 'email') = lower('email-ca-nhan-cua-ban@gmail.com'));
--
-- DROP POLICY IF EXISTS owner_realtime_accounts ON public.bank_accounts;
-- CREATE POLICY owner_realtime_accounts ON public.bank_accounts
--   FOR SELECT TO authenticated
--   USING (lower((select auth.jwt()) ->> 'email') = lower('email-ca-nhan-cua-ban@gmail.com'));

-- 4. Enable Supabase Realtime on transactions and bank_accounts
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'transactions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'bank_accounts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.bank_accounts;
  END IF;
END $$;
