# Al-Warda — Production Configuration & Verification Checklist

**Status Legend:** `VERIFIED` (confirmed in code/tests) | `NOT VERIFIED` (requires production access) | `ACTION REQUIRED` (must be completed before launch)

---

## Cloudflare Workers & WAF
- `[ACTION REQUIRED]` `SESSION_SECRET` exists in Cloudflare Secrets (>= 32 bytes random, distinct from `NHOST_ADMIN_SECRET`).
- `[ACTION REQUIRED]` `SESSION_REVOCATION_KV` namespace created and bound in `wrangler.jsonc`.
- `[ACTION REQUIRED]` `ENVIRONMENT = "production"` and `DISABLE_EXTERNAL_TRANSLATE = "true"` set in production environment.
- `[VERIFIED (code)]` / `[NOT VERIFIED (prod)]` Strict CORS allowlist enforced in `worker.js`.
- `[VERIFIED (code)]` / `[NOT VERIFIED (prod)]` Enforced `Content-Security-Policy`, `Strict-Transport-Security` (`max-age=31536000; includeSubDomains`), `Permissions-Policy`, `X-Frame-Options: DENY`.
- `[ACTION REQUIRED]` Cloudflare WAF Rate Limiting configured for login, registration, GDPR, orders, email, and admin routes (see `DEPLOYMENT_CONFIGURATION_GUIDE.md`).
- `[NOT VERIFIED]` Production environment exposes no debug endpoints or stack traces.

## Nhost / Hasura Database
- `[NOT VERIFIED]` Hasura `anonymous` / `public` role has zero direct access to `app_user`, `orders_in_progress`, `cart`, `inquiries`, and `coupons`.
- `[ACTION REQUIRED]` Apply `Al-Warda/migrations/001_order_idempotency.sql` and track `idempotency_key` & `payload_hash` in Hasura.
- `[ACTION REQUIRED]` Remove any live `TEST` 100% coupons, public test accounts, and `testPromo` announcements in production DB.
- `[VERIFIED (code)]` No `password_hash` or Hasura admin secret exposed in frontend bundles.

## Legacy Services (Supabase)
- `[VERIFIED (code)]` No active runtime feature depends on Supabase; only legacy fallback strings remain in `wrangler.jsonc` and `utils/auth.js`.
- `[NOT VERIFIED]` Legacy Supabase project (`mfvenfrmlkxqgvdtedet.supabase.co`) data status — do not delete without explicit owner authorization.
