-- Return/refund management domain (adapted to public.orders / public.order_items).
-- Review and apply to STAGING manually first. Do not apply automatically to production.
-- Hasura tracking/relationships and admin-only permissions are documented in
-- migrations/README.md.
--
-- Safety properties:
--   * Never creates, alters or deletes public.orders, public.order_items, payments
--     or any other existing order data. It only creates/replaces the six return_* tables.
--   * Does NOT create public.orders_in_progress.
--   * Re-runnable: every statement is idempotent. If an earlier (orders_in_progress or
--     order_item_index based) version left return_* tables behind, they are dropped and
--     recreated only when ALL of them are empty; otherwise the migration aborts so that
--     data is reviewed manually.
--   * orders.id / order_items.id types (uuid, integer, bigint...) are read from the live
--     catalog, so the foreign-key columns always match.

BEGIN;

SET LOCAL lock_timeout = '10s';
SELECT pg_advisory_xact_lock(hashtext('al-warda:003_return_refund_management'));

-- 1. Preflight: required existing structure.
DO $$
DECLARE
  v_orders regclass := to_regclass('public.orders');
  v_items  regclass := to_regclass('public.order_items');
BEGIN
  IF v_orders IS NULL THEN
    RAISE EXCEPTION 'public.orders does not exist; aborting (returns require it)';
  END IF;
  IF v_items IS NULL THEN
    RAISE EXCEPTION 'public.order_items does not exist; aborting (returns require it)';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = v_orders AND contype = 'p'
      AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = v_orders AND attname = 'id')]
  ) THEN
    RAISE EXCEPTION 'public.orders.id must be the primary key';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = v_items AND contype = 'p'
      AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = v_items AND attname = 'id')]
  ) THEN
    RAISE EXCEPTION 'public.order_items.id must be the primary key';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = v_items AND attname = 'quantity' AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'public.order_items.quantity is required to enforce return quantities';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = v_items AND contype = 'f' AND confrelid = v_orders
      AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = v_items AND attname = 'order_id')]
  ) THEN
    RAISE EXCEPTION 'public.order_items.order_id must reference public.orders(id)';
  END IF;
END $$;

-- 2. Recover from a partially applied earlier version (legacy structure only).
DO $$
DECLARE
  v_rows BIGINT := 0;
  v_table TEXT;
  v_legacy BOOLEAN := false;
BEGIN
  -- Nested IFs on purpose: ::regclass on a missing table would raise an error.
  IF to_regclass('public.return_requests') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'public.return_requests'::regclass AND contype = 'f'
        AND confrelid = 'public.orders'::regclass
    ) THEN
      v_legacy := true;
    END IF;
  END IF;
  IF to_regclass('public.return_request_items') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM pg_attribute
      WHERE attrelid = 'public.return_request_items'::regclass
        AND attname = 'order_item_index' AND NOT attisdropped
    ) THEN
      v_legacy := true;
    END IF;
  END IF;

  IF v_legacy THEN
    FOREACH v_table IN ARRAY ARRAY[
      'return_requests', 'return_request_items', 'return_request_events',
      'return_refund_attempts', 'return_attachments', 'return_email_outbox'
    ] LOOP
      IF to_regclass('public.' || v_table) IS NOT NULL THEN
        EXECUTE format('SELECT count(*) FROM public.%I', v_table) INTO v_rows;
        IF v_rows > 0 THEN
          RAISE EXCEPTION 'Legacy return table public.% contains % row(s); review manually before re-running', v_table, v_rows;
        END IF;
      END IF;
    END LOOP;
    -- Only empty return_* tables are removed; orders and payments are untouched.
    DROP TABLE IF EXISTS public.return_email_outbox, public.return_attachments,
      public.return_refund_attempts, public.return_request_events,
      public.return_request_items, public.return_requests CASCADE;
  END IF;
END $$;

-- 3. return_requests (order_id type follows public.orders.id).
DO $$
DECLARE
  v_order_type TEXT;
BEGIN
  SELECT format_type(a.atttypid, a.atttypmod) INTO v_order_type
    FROM pg_attribute a
    WHERE a.attrelid = 'public.orders'::regclass AND a.attname = 'id';

  EXECUTE format($sql$
    CREATE TABLE IF NOT EXISTS public.return_requests (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      return_reference TEXT NOT NULL UNIQUE,
      order_id %s NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
      customer_id UUID,
      customer_email TEXT NOT NULL,
      customer_name TEXT NOT NULL DEFAULT '',
      request_type TEXT NOT NULL CHECK (request_type IN (
        'withdrawal', 'damaged', 'incorrect', 'defective', 'other'
      )),
      status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN (
        'submitted', 'under_review', 'approved', 'rejected',
        'return_instructions_sent', 'in_transit', 'received',
        'refund_processing', 'refunded', 'closed'
      )),
      description TEXT NOT NULL DEFAULT '',
      order_number TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'EUR',
      requested_refund_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (requested_refund_amount >= 0),
      approved_refund_amount NUMERIC(12,2) CHECK (approved_refund_amount IS NULL OR approved_refund_amount >= 0),
      refund_status TEXT CHECK (refund_status IS NULL OR refund_status IN (
        'not_started', 'pending', 'completed', 'failed', 'reconciliation_required', 'manual_required'
      )),
      paypal_capture_id TEXT,
      paypal_refund_id TEXT,
      return_tracking_number TEXT,
      return_shipping_address TEXT,
      return_shipping_recipient TEXT,
      return_shipping_phone TEXT,
      return_shipping_method TEXT,
      return_shipping_cost_responsibility TEXT CHECK (
        return_shipping_cost_responsibility IS NULL OR
        return_shipping_cost_responsibility IN ('customer', 'store')
      ),
      return_packaging_instructions TEXT NOT NULL DEFAULT '',
      return_carrier_accepts_perfume BOOLEAN NOT NULL DEFAULT false,
      administrator_notes TEXT NOT NULL DEFAULT '',
      rejection_reason TEXT,
      delivered_at TIMESTAMPTZ,
      withdrawal_deadline TIMESTAMPTZ,
      idempotency_key TEXT NOT NULL UNIQUE,
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      refunded_at TIMESTAMPTZ,
      closed_at TIMESTAMPTZ
    )$sql$, v_order_type);
END $$;

CREATE INDEX IF NOT EXISTS idx_return_requests_customer_submitted
  ON public.return_requests (customer_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_return_requests_order_id
  ON public.return_requests (order_id);
CREATE INDEX IF NOT EXISTS idx_return_requests_status_submitted
  ON public.return_requests (status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_return_requests_email
  ON public.return_requests (lower(customer_email));

-- 4. return_request_items: one row per purchased order_items line (order_item_id type
--    follows public.order_items.id).
DO $$
DECLARE
  v_item_type TEXT;
BEGIN
  SELECT format_type(a.atttypid, a.atttypmod) INTO v_item_type
    FROM pg_attribute a
    WHERE a.attrelid = 'public.order_items'::regclass AND a.attname = 'id';

  EXECUTE format($sql$
    CREATE TABLE IF NOT EXISTS public.return_request_items (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      return_request_id UUID NOT NULL REFERENCES public.return_requests(id) ON DELETE RESTRICT,
      order_item_id %s NOT NULL REFERENCES public.order_items(id) ON DELETE RESTRICT,
      product_id TEXT NOT NULL DEFAULT '',
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
      approved_quantity INTEGER CHECK (approved_quantity IS NULL OR approved_quantity BETWEEN 0 AND quantity),
      requested_refund_amount NUMERIC(12,2) NOT NULL CHECK (requested_refund_amount >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (return_request_id, order_item_id)
    )$sql$, v_item_type);
END $$;

CREATE INDEX IF NOT EXISTS idx_return_request_items_request
  ON public.return_request_items (return_request_id);
CREATE INDEX IF NOT EXISTS idx_return_request_items_order_item
  ON public.return_request_items (order_item_id);

-- Serialize requests for the same purchased order line and enforce the purchased
-- quantity (order_items.quantity) in the database, including concurrent submissions
-- from different Worker isolates. The advisory lock is held until commit, and the
-- following SELECTs run in READ COMMITTED with a fresh snapshot, so a concurrent
-- transaction that committed first is always counted.
CREATE OR REPLACE FUNCTION public.enforce_return_item_quantity()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_order_id public.return_requests.order_id%TYPE;
  v_purchased_quantity INTEGER;
  v_already_requested INTEGER;
BEGIN
  SELECT order_id
    INTO v_order_id
    FROM public.return_requests
    WHERE id = NEW.return_request_id
    FOR UPDATE;

  IF v_order_id IS NULL THEN
    RAISE EXCEPTION 'return request does not exist';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('return-item:' || v_order_id::text || ':' || NEW.order_item_id::text, 0)
  );

  -- The line must belong to the same order as the return request.
  SELECT oi.quantity
    INTO v_purchased_quantity
    FROM public.order_items oi
    WHERE oi.id = NEW.order_item_id
      AND oi.order_id = v_order_id;

  IF v_purchased_quantity IS NULL THEN
    RAISE EXCEPTION 'order item does not belong to the returned order';
  END IF;

  SELECT COALESCE(SUM(i.quantity), 0)
    INTO v_already_requested
    FROM public.return_request_items i
    JOIN public.return_requests r ON r.id = i.return_request_id
    WHERE r.order_id = v_order_id
      AND i.order_item_id = NEW.order_item_id
      AND i.id <> NEW.id
      AND r.status <> 'rejected'
      AND (
        r.status <> 'closed'
        OR r.refund_status IN ('completed', 'pending', 'reconciliation_required')
      );

  IF v_purchased_quantity < 1 OR v_already_requested + NEW.quantity > v_purchased_quantity THEN
    RAISE EXCEPTION 'requested return quantity exceeds purchased quantity';
  END IF;

  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS return_request_items_quantity_guard ON public.return_request_items;
CREATE TRIGGER return_request_items_quantity_guard
  BEFORE INSERT OR UPDATE OF quantity, order_item_id, return_request_id ON public.return_request_items
  FOR EACH ROW EXECUTE FUNCTION public.enforce_return_item_quantity();

CREATE TABLE IF NOT EXISTS public.return_request_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_request_id UUID NOT NULL REFERENCES public.return_requests(id) ON DELETE RESTRICT,
  actor_id UUID,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('customer', 'guest', 'admin', 'system')),
  event_type TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  message TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_return_request_events_request
  ON public.return_request_events (return_request_id, created_at);

CREATE TABLE IF NOT EXISTS public.return_refund_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_request_id UUID NOT NULL REFERENCES public.return_requests(id) ON DELETE RESTRICT,
  capture_id TEXT NOT NULL,
  paypal_refund_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN (
    'pending', 'completed', 'failed', 'reconciliation_required'
  )),
  provider_response JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_return_refund_attempts_capture
  ON public.return_refund_attempts (capture_id, status);
CREATE INDEX IF NOT EXISTS idx_return_refund_attempts_request
  ON public.return_refund_attempts (return_request_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_return_refund_active_capture
  ON public.return_refund_attempts (capture_id)
  WHERE status IN ('pending', 'reconciliation_required');

CREATE TABLE IF NOT EXISTS public.return_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_request_id UUID NOT NULL REFERENCES public.return_requests(id) ON DELETE RESTRICT,
  object_key TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('image/jpeg', 'image/png', 'image/webp')),
  file_size BIGINT NOT NULL CHECK (file_size > 0 AND file_size <= 5242880),
  uploaded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_return_attachments_request
  ON public.return_attachments (return_request_id, created_at);

CREATE TABLE IF NOT EXISTS public.return_email_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_request_id UUID NOT NULL REFERENCES public.return_requests(id) ON DELETE RESTRICT,
  event_key TEXT NOT NULL UNIQUE,
  recipient_email TEXT NOT NULL,
  email_template TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'bg', 'ru', 'ro', 'el', 'hu')),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'sending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_return_email_outbox_queued
  ON public.return_email_outbox (delivery_status, created_at)
  WHERE delivery_status IN ('pending', 'failed');

-- Protect append-only audit history from accidental application updates/deletes.
CREATE OR REPLACE FUNCTION public.prevent_return_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'return_request_events are append-only';
END;
$$;
DROP TRIGGER IF EXISTS return_request_events_immutable ON public.return_request_events;
CREATE TRIGGER return_request_events_immutable
  BEFORE UPDATE OR DELETE ON public.return_request_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_return_event_mutation();

COMMIT;

-- Manual Hasura setup (after staging SQL review/application):
-- Track all six return_* tables. ALSO make sure public.orders and public.order_items
-- are tracked (root fields `orders` and `order_items`) - the Worker reads them with the
-- admin secret. Do not grant anonymous/public permissions on the return_* tables.
-- Worker uses only the server-side Hasura admin secret. Set customer/admin
-- GraphQL permissions to none unless a future scoped session role is designed.
-- Create relationships:
-- return_requests -> orders (object, order_id), return_request_items,
-- return_request_events, return_refund_attempts, return_attachments,
-- return_email_outbox; each child -> return_requests;
-- return_request_items -> order_items (object, order_item_id).

-- Rollback (only if no return records exist; orders/order_items are never touched):
-- DROP TRIGGER IF EXISTS return_request_events_immutable ON public.return_request_events;
-- DROP FUNCTION IF EXISTS public.prevent_return_event_mutation();
-- DROP TRIGGER IF EXISTS return_request_items_quantity_guard ON public.return_request_items;
-- DROP FUNCTION IF EXISTS public.enforce_return_item_quantity();
-- DROP TABLE IF EXISTS public.return_email_outbox, public.return_attachments,
--   public.return_refund_attempts, public.return_request_events,
--   public.return_request_items, public.return_requests CASCADE;