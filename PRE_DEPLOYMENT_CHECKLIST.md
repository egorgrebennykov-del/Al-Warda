# Pre-Deployment Checklist (`PRE_DEPLOYMENT_CHECKLIST.md`)

**Date:** 6 December 2026

---

## 1. Completed Locally (Verified)
- [x] `wrangler.jsonc` (root) and `Al-Warda/wrangler.jsonc` aligned: `ENVIRONMENT="production"`, `PAYPAL_ENVIRONMENT="live"`, `keep_vars: true`, `SESSION_REVOCATION_KV` bound, retired Supabase vars removed.
- [x] `Al-Warda/wrangler.staging.jsonc` confirmed isolated on `ENVIRONMENT="staging"`, `PAYPAL_ENVIRONMENT="sandbox"`.
- [x] `Al-Warda/server/paypalService.js` & `Al-Warda/server/worker.js` verified to use `PAYPAL_LIVE_WEBHOOK_ID` against `api-m.paypal.com` for live webhooks and `PAYPAL_SANDBOX_WEBHOOK_ID` against `api-m.sandbox.paypal.com` for sandbox webhooks.
- [x] Direct-API bypasses closed: Cash on Delivery blocked in production (`400 PAYMENT_METHOD_NOT_ENABLED`), Hungary (`HU`) and unsupported countries blocked (`400 UNSUPPORTED_DESTINATION_COUNTRY`), unverified cosmetics SKUs blocked (`400 PRODUCT_COMPLIANCE_NOT_VERIFIED`).
- [x] Zero `.env`, `.env.*`, or `workerEnv.js` files tracked in Git (`git ls-files` verified empty).
- [x] Automated test suite passed (`56/56` passed, `0` failed).
- [x] Production frontend build (`npm --prefix Al-Warda run build`) and `wrangler deploy --dry-run` verified passing.

---

## 2. Required in Owner's Cloudflare & PayPal Accounts Before Production Deploy
- [ ] `SESSION_SECRET` set in Cloudflare Production Secrets.
- [ ] `NHOST_ADMIN_SECRET` set in Cloudflare Production Secrets.
- [ ] `PAYPAL_LIVE_CLIENT_ID`, `PAYPAL_LIVE_CLIENT_SECRET`, and `PAYPAL_LIVE_WEBHOOK_ID` set in Cloudflare Production Secrets.
- [ ] PayPal Live webhook registered at `https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/webhook`.
- [ ] Existing EmailJS service ID, template ID, and public key set as Cloudflare Production Worker variables; optional `EMAILJS_PRIVATE_KEY` set as a secret only if the EmailJS account requires it.
- [ ] Decide whether `PRE_LAUNCH_MODE` should be `"true"` during initial owner review (keeps orders blocked until legal/operational sign-off) or `"false"`.

---

## 3. Required Before Accepting Live Public Customer Orders (Legal & Operational)
- [ ] All items in `OWNER_ACTIONS.md` completed (Bulgarian ЕООД + EIK, VAT, NRA Ordinance N-18 Annex No. 33, EPR packaging registration, AromaDeal B2B + per-SKU cosmetics verification, written Econt/Speedy ADR perfume contracts, legal review).
- [ ] `Al-Warda/src/data/operatorConfig.js` updated with verified ЕООД details and `launchStage: LAUNCH_STAGE.APPROVED_FOR_PRODUCTION`.
- [ ] Real PayPal Live end-to-end test transaction & refund verified (only after legal readiness).
