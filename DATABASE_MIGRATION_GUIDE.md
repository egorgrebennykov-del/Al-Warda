# Al-Warda — Database Migration Guide

**Migration File:** [Al-Warda/migrations/001_order_idempotency.sql](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/migrations/001_order_idempotency.sql)  
**Status:** Validated locally — **NOT applied to production**.

---

## 1. Migration Validation Summary

| Check | Result | Notes |
|---|---|---|
| Target table & schema | **Valid** (`public.orders_in_progress`) | Matches Hasura `orders_in_progress` mutations/queries in `Al-Warda/worker.js`. |
| Column types & names | **Valid** (`idempotency_key TEXT`, `payload_hash TEXT`) | Nullable `TEXT` columns — safe for all existing rows (`ADD COLUMN IF NOT EXISTS`). |
| Existing `NULL` rows | **Safe** | Partial unique index `WHERE idempotency_key IS NOT NULL` ignores all historical rows where `idempotency_key IS NULL`. |
| `user_id` column type compatibility | **Safe** | Expression `COALESCE(user_id::text, 'guest')` works cleanly whether `user_id` is `uuid`, `integer`, or `text`. |
| Concurrent duplicate inserts | **Safe** | PostgreSQL enforces uniqueness atomically at the index level; simultaneous duplicate `POST /api/orders` requests with the same `(user_id, idempotency_key)` cause the second insert to fail with unique-constraint violation, which `worker.js` resolves by returning the original order (`200`) or `409 Conflict` on payload mismatch. |
| Transaction atomicity | **Safe** | Wrapped in `BEGIN; ... COMMIT;`. |

---

## 2. Pre-Migration Checks (Run in Nhost SQL Editor Before Applying)

1. **Create a full PostgreSQL backup/snapshot** in Nhost Console before executing any DDL.
2. **Verify table structure and check for existing columns/indexes:**
```sql
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'orders_in_progress'
ORDER BY ordinal_position;

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'orders_in_progress';
```
3. **Confirm no unexpected locks or long-running transactions** are active on `public.orders_in_progress`.

---

## 3. Apply Migration & Track in Hasura

1. Execute the full contents of [Al-Warda/migrations/001_order_idempotency.sql](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/migrations/001_order_idempotency.sql) in Nhost SQL Editor.
2. Open **Hasura Console -> Data -> `public` -> `orders_in_progress`** and click **Reload Metadata** so Hasura exposes `idempotency_key` and `payload_hash` to server-side `InsertOrder` and `LookupOrderIdempotency` GraphQL operations.
3. Confirm Hasura **does not** grant `public`/`anonymous` role access to these columns (only `admin` via `NHOST_ADMIN_SECRET`).

---

## 4. Post-Migration Verification Queries

Run immediately after applying the migration:

```sql
-- 1. Confirm both columns exist with type text and are nullable
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'orders_in_progress'
  AND column_name IN ('idempotency_key', 'payload_hash');

-- 2. Confirm partial unique index exists
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'orders_in_progress'
  AND indexname = 'idx_orders_in_progress_user_idempotency';

-- 3. Confirm existing rows are intact
SELECT COUNT(*) AS total_orders,
       COUNT(idempotency_key) AS orders_with_idempotency_key
FROM public.orders_in_progress;
```

---

## 5. Rollback Instructions

If the migration must be reverted:
```sql
BEGIN;
DROP INDEX IF EXISTS public.idx_orders_in_progress_user_idempotency;
ALTER TABLE public.orders_in_progress
  DROP COLUMN IF EXISTS payload_hash,
  DROP COLUMN IF EXISTS idempotency_key;
COMMIT;
```
After running the rollback SQL, reload Hasura metadata and roll back the Cloudflare Worker deployment if `POST /api/orders` expects those columns.

---

## 6. Failure Recovery Procedure

- **If `BEGIN; ... COMMIT;` fails mid-execution:** PostgreSQL automatically rolls back the entire transaction; no partial schema state is left behind. Inspect the error message (e.g., lock timeout or pre-existing incompatible column type) and retry during a low-traffic window.
- **If the SQL succeeds but `POST /api/orders` returns Hasura GraphQL errors (`field 'idempotency_key' not found`):** Hasura metadata has not been reloaded yet — run **Settings -> Metadata Actions -> Reload Metadata** in Hasura Console.
- **If an unexpected issue affects checkout after deployment:** Temporarily revert the Cloudflare Worker release to the previous version or enable maintenance mode while restoring from the pre-migration Nhost snapshot.
