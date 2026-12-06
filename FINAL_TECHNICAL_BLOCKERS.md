# Final Technical Blockers (`FINAL_TECHNICAL_BLOCKERS.md`)

**Date:** 6 December 2026  
**Status:** **0 Code-Level Technical Blockers for Staging / Owner Review**; **3 Environment / Infrastructure Configuration Items Required Before Live Production Sales**

---

## 1. Code-Level Technical Blockers
**None.** All 4 verified code/config defects discovered during post-implementation verification (live PayPal webhook endpoint routing, PayPal capture confirmation email trigger, production Cash-on-Delivery direct-API bypass, and retired Supabase vars in root `wrangler.jsonc`) have been fixed and verified with automated tests (`56/56 passed`) and a clean Vite production build.

---

## 2. Remaining Infrastructure / Configuration Items (Owner-Controlled)

| ID | Category | Item | Impact | Resolution Required |
|---|---|---|---|---|
| **TB-01** | Payments (Cloudflare Secrets) | `PAYPAL_LIVE_CLIENT_ID`, `PAYPAL_LIVE_CLIENT_SECRET`, and `PAYPAL_LIVE_WEBHOOK_ID` (or `PAYPAL_WEBHOOK_ID`) not yet configured in Cloudflare Production Secrets | Live public PayPal checkout returns `503 PAYPAL_NOT_CONFIGURED` and live webhooks return `401` until configured. | Owner adds PayPal Live credentials & registers production webhook URL in PayPal Business Live dashboard. |
| **TB-02** | Transactional Email (Resend) | Custom sending domain not yet verified in Resend (`DEFAULT_RESEND_FROM` uses `@gmail.com`, which Resend rejects in production) | Customer `order_confirmation` and GDPR emails will fail delivery on Resend until a verified domain sender is set via `RESEND_FROM`. | Owner verifies a custom domain in Resend and sets `RESEND_API_KEY` + `RESEND_FROM` in Cloudflare Secrets. |
| **TB-03** | Optional KV Binding (`PRELAUNCH_NOTIFY_KV`) | `PRELAUNCH_NOTIFY_KV` is not bound in `wrangler.jsonc` | Only affects `/api/prelaunch/notify` and `/api/prelaunch/unsubscribe` (which fail closed with `503` if called). Does **not** affect checkout, login, or `SESSION_REVOCATION_KV` (which IS permanently bound). | Bind `PRELAUNCH_NOTIFY_KV` in Cloudflare only if pre-launch email collection is used. |

---

## 3. Non-Technical (Legal & Operational) Blockers Remaining
Live public sales remain intentionally gated until the owner completes the items in `OWNER_ACTIONS.md` (Bulgarian ЕООД registration & EIK, VAT registration, NRA Ordinance N-18 Annex No. 33, EPR packaging registration, AromaDeal B2B account & per-SKU cosmetics verification, written Econt/Speedy perfume ADR contracts, and legal sign-off).
