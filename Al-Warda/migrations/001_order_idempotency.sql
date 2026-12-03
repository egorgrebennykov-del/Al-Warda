-- Migration: 001_order_idempotency.sql
-- Purpose: Enforce database-level order idempotency scoped to customer (or guest)
--          so concurrent duplicate requests or retries across Cloudflare Worker isolates
--          cannot create duplicate orders.
-- DO NOT APPLY AUTOMATICALLY TO PRODUCTION. Review and execute manually in Nhost/PostgreSQL.

BEGIN;

ALTER TABLE public.orders_in_progress
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS payload_hash TEXT;

-- Unique index scoped to authenticated user_id (or 'guest' when user_id IS NULL)
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_in_progress_user_idempotency
  ON public.orders_in_progress (COALESCE(user_id::text, 'guest'), idempotency_key)
  WHERE idempotency_key IS NOT NULL;

COMMIT;

-- ROLLBACK INSTRUCTIONS:
-- BEGIN;
-- DROP INDEX IF EXISTS public.idx_orders_in_progress_user_idempotency;
-- ALTER TABLE public.orders_in_progress
--   DROP COLUMN IF EXISTS payload_hash,
--   DROP COLUMN IF EXISTS idempotency_key;
-- COMMIT;
