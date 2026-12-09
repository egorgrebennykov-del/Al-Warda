-- Return/refund management domain. Review and apply to STAGING manually first.
-- Do not apply automatically to production. Hasura tracking/relationships and
-- admin-only permissions are documented in migrations/README.md.

BEGIN;

CREATE TABLE IF NOT EXISTS public.return_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_reference TEXT NOT NULL UNIQUE,
  order_id UUID NOT NULL REFERENCES public.orders_in_progress(id) ON DELETE RESTRICT,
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
);

CREATE INDEX IF NOT EXISTS idx_return_requests_customer_submitted
  ON public.return_requests (customer_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_return_requests_order_id
  ON public.return_requests (order_id);
CREATE INDEX IF NOT EXISTS idx_return_requests_status_submitted
  ON public.return_requests (status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_return_requests_email
  ON public.return_requests (lower(customer_email));

CREATE TABLE IF NOT EXISTS public.return_request_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_request_id UUID NOT NULL REFERENCES public.return_requests(id) ON DELETE RESTRICT,
  order_item_index INTEGER NOT NULL CHECK (order_item_index >= 0),
  product_id TEXT NOT NULL DEFAULT '',
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  approved_quantity INTEGER CHECK (approved_quantity IS NULL OR approved_quantity BETWEEN 0 AND quantity),
  requested_refund_amount NUMERIC(12,2) NOT NULL CHECK (requested_refund_amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (return_request_id, order_item_index)
);
CREATE INDEX IF NOT EXISTS idx_return_request_items_request
  ON public.return_request_items (return_request_id);

-- Serialize requests for the same purchased order line and enforce the purchased
-- quantity in the database, including concurrent submissions through isolates.
CREATE OR REPLACE FUNCTION public.enforce_return_item_quantity()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_order_id UUID;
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

  PERFORM pg_advisory_xact_lock(hashtext(v_order_id::text), NEW.order_item_index);

  SELECT COALESCE((content->'items'->NEW.order_item_index->>'quantity')::INTEGER, 0)
    INTO v_purchased_quantity
    FROM public.orders_in_progress
    WHERE id = v_order_id;

  SELECT COALESCE(SUM(i.quantity), 0)
    INTO v_already_requested
    FROM public.return_request_items i
    JOIN public.return_requests r ON r.id = i.return_request_id
    WHERE r.order_id = v_order_id
      AND i.order_item_index = NEW.order_item_index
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
  BEFORE INSERT ON public.return_request_items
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
-- Track all six tables. Do not grant anonymous/public table permissions.
-- Worker uses only the server-side Hasura admin secret. Set customer/admin
-- GraphQL permissions to none unless a future scoped session role is designed.
-- Create relationships:
-- return_requests -> orders_in_progress (order_id), return_request_items,
-- return_request_events, return_refund_attempts, return_attachments,
-- return_email_outbox; each child -> return_requests.

-- Rollback (only if no return records exist):
-- DROP TRIGGER IF EXISTS return_request_events_immutable ON public.return_request_events;
-- DROP FUNCTION IF EXISTS public.prevent_return_event_mutation();
-- DROP TRIGGER IF EXISTS return_request_items_quantity_guard ON public.return_request_items;
-- DROP FUNCTION IF EXISTS public.enforce_return_item_quantity();
-- DROP TABLE IF EXISTS public.return_email_outbox, public.return_attachments,
--   public.return_refund_attempts, public.return_request_events,
--   public.return_request_items, public.return_requests CASCADE;
