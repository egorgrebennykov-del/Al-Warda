-- Migration: 002_paypal_webhook_events.sql
-- Purpose: Persistent, database-backed PayPal webhook deduplication and safe retry state machine.
--          Replaces in-memory isolate sets so duplicate/concurrent webhook deliveries across
--          Cloudflare Worker isolates cannot double-process orders, while failed deliveries
--          can be safely retried by PayPal.
-- DO NOT APPLY AUTOMATICALLY TO PRODUCTION. Review and apply to STAGING first.

BEGIN;

CREATE TABLE IF NOT EXISTS public.paypal_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  paypal_order_id TEXT,
  capture_id TEXT,
  status TEXT NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing', 'processed', 'failed')),
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ,
  error_message TEXT
);

CREATE INDEX IF NOT EXISTS idx_paypal_webhook_events_order_id
  ON public.paypal_webhook_events (paypal_order_id)
  WHERE paypal_order_id IS NOT NULL;

COMMIT;

-- POST-MIGRATION HASURA STEP:
-- Track `public.paypal_webhook_events` in Hasura Console (admin-only; NO public/anonymous permissions).

-- ROLLBACK INSTRUCTIONS:
-- BEGIN;
-- DROP INDEX IF EXISTS public.idx_paypal_webhook_events_order_id;
-- DROP TABLE IF EXISTS public.paypal_webhook_events;
-- COMMIT;
