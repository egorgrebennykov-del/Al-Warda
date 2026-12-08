# Al-Warda — Final Launch Readiness Report

**Date:** 2026-12-02  
**Target Website:** `https://al-warda.egor-grebennykov.workers.dev`  
**Target Market:** Phase 1 — Bulgaria (`BG`); Phase 2 — European Union  
**Scope:** Independent final pre-launch verification & preparation (local codebase only — no production deployment, no live infrastructure edits, no live DB modifications, no real orders/payments).

---

## Final Decision

> **`CONDITIONALLY READY — SPECIFIC BLOCKERS REMAIN.`**

The application codebase has completed technical security remediation, server-side checkout hardening, persistent KV session revocation, DB-backed order idempotency, AI PII redaction, GDPR request/deletion endpoints, and cosmetics compliance gating (`170/170` automated tests passing, production Vite build clean). However, **commercial launch is blocked** until the production infrastructure configuration (Cloudflare KV/secrets/WAF + Hasura direct-access lockdown), database migration (`001_order_idempotency.sql`), Regulation (EC) No 1223/2009 supplier/label verification, UN 1266 perfume courier contracts, and Bulgarian lawyer/accountant approvals (seller identity, Bulgarian legal translations, VAT/Art. 97a/Ordinance N-18, and payment provider integration) are completed.

---

## 1. Local Build & Automated Test Evidence

| Verification Command | Result | Details |
|---|---|---|
| `npm --prefix Al-Warda run build` | **PASS** (exit `0`) | 234 modules transformed; `dist/index.html` 89.95 kB (17.75 kB gzip) with inlined entry CSS. |
| `node --use-system-ca --test Al-Warda/tests/*.test.js` | **PASS** (exit `0`) | **170 / 170 passed**, **0 failed**, **0 skipped**, **9 suites** (17.1s), including full TLS verification, auth/RBAC negative tests, server-side `POST /api/orders` idempotency & anti-tampering tests, KV revocation tests, PII redaction tests, CSP/HSTS tests, and Reg. (EC) 1223/2009 cosmetics compliance gate tests. |

---

## 2. Status Classification (Categories A–F)

### A. Implemented and Locally Verified
- **Authentication & Session Security ([authGuard.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/server/authGuard.js), [worker.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/worker.js), [auth.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/utils/auth.js)):**
  - Server-side `POST /api/auth/login` with HMAC-SHA256 signed `HttpOnly; Secure; SameSite=Lax` `alwarda_session` cookie (`iss`, `aud`, `jti`, `exp`).
  - `GET /api/auth/me` replaces JS-accessible `user` cookie; `password_hash` is never exposed.
  - Persistent Cloudflare KV session revocation (`SESSION_REVOCATION_KV`) that fails closed in `ENVIRONMENT === "production"` when KV is missing or unreachable.
- **Authorization & Proxy Hardening ([authGuard.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/server/authGuard.js), [hasuraProxy.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/server/hasuraProxy.js)):**
  - Strict table/method/ownership enforcement on `/api/rest/v1/*`; blocks duplicate query params, `or=` bypasses, `PUT`, bulk registration, IDOR on `user`/`orders_in_progress`/`cart`/`inquiries`, and legacy customer `POST /api/rest/v1/orders_in_progress` (`403`).
  - Global admin session gate on `/api/admin/*`, `/api/send-inquiry-email`, `/api/email/test`, `/api/translate-announcement`, and `/api/enrich-perfume`.
- **Server-Side Checkout & Order Idempotency ([worker.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/worker.js), [orders.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/utils/orders.js), [Checkout.jsx](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/src/components/checkout/Checkout.jsx)):**
  - Frontend exclusively posts to `POST /api/orders` without sending unit prices or `paymentStatus`.
  - Server recomputes prices from `stocks`, validates stock & coupons server-side (blocking `TEST`/`>=100%` coupons for non-admins), computes shipping, locks an immutable `priceSnapshot`, enforces DB-backed scoped idempotency (`200` on identical retry, `409` on conflicting payload), enforces `paymentStatus: "payment_pending"`, and rejects unintegrated `card_payment`.
  - Separate unchecked Terms checkbox, informational Privacy Policy notice, optional Marketing consent checkbox, and `"Order with obligation to pay"` button.
- **Privacy, AI Redaction & Browser Security ([piiRedaction.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/server/piiRedaction.js), [wardaAssistantService.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/server/wardaAssistantService.js), [CookieConsent.jsx](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/src/components/legal/CookieConsent.jsx)):**
  - Server-side PII redaction before Gemini calls + `DISABLE_EXTERNAL_AI` kill switch; unofficial Google Translate `client=gtx` disabled in production; external Google Fonts removed from `index.html`; TLS certificate verification enforced everywhere.
  - Enforced `Content-Security-Policy`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `Permissions-Policy`, and strict origin CORS allowlist.
  - `warda_assistant_history_v5` and `warda_guest_inquiry_email` scoped to `sessionStorage`.
  - Opt-in Cookie Consent banner with `"Cookie Settings"` footer trigger; `/api/gdpr/request` and `/api/gdpr/delete-account` (preserving accounting records).
- **Cosmetics Compliance Gate ([cosmeticsCompliance.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/utils/cosmeticsCompliance.js)):**
  - `evaluateCosmeticsCompliance()` and `canPublishProductCommercially(..., { requireCosmeticsVerified: true })` default all unverified SKUs to `NOT VERIFIED` and block commercial publication until explicit human verification with complete Article 19 & traceability fields.

### B. Requires Production Administrator Action (Not Executed — Blocking Launch)
1. Provision Cloudflare KV namespace `SESSION_REVOCATION_KV` and bind it in `wrangler.jsonc`.
2. Set production Cloudflare secrets (`SESSION_SECRET`, `NHOST_GRAPHQL_URL`, `NHOST_ADMIN_SECRET`, optional `EMAILJS_PRIVATE_KEY`, optional `GEMINI_API_KEY` or `DISABLE_EXTERNAL_AI=true`) and EmailJS variables (`VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID`, `VITE_EMAILJS_PUBLIC_KEY`) plus (`ENVIRONMENT="production"`, `DISABLE_EXTERNAL_TRANSLATE="true"`).
3. Configure Cloudflare WAF rate-limiting rules (login, registration, orders, GDPR, email/inquiries, admin) and log redaction.
4. Apply [Al-Warda/migrations/001_order_idempotency.sql](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/migrations/001_order_idempotency.sql) in Nhost PostgreSQL and track `idempotency_key` & `payload_hash` in Hasura metadata.
5. Verify in Nhost/Hasura Console that anonymous/public direct GraphQL access to `user`, `orders_in_progress`, `cart`, `inquiries`, and `coupons` is **disabled** (`NOT VERIFIED` locally — cannot inspect live Nhost).
6. Confirm legacy Supabase project is empty/archived and remove legacy `SUPABASE_*` vars from `wrangler.jsonc`.

### C. Requires Lawyer or Accountant Approval (Blocking Launch)
1. Register/confirm Bulgarian legal entity (EIK) and replace all `[INSERT ...]` placeholders across all 7 legal pages ([legalPagesData.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/src/data/legalPagesData.js)) — then remove `Awaiting business information` banners.
2. Provide lawyer-approved **Bulgarian-language** versions of all 7 legal pages, pre-contractual checkout disclosures, and Model Withdrawal Form (mandatory under Bulgarian Consumer Protection Act / ЗЗП for BG sales).
3. Update dispute-resolution wording to cite Bulgarian KZP Conciliation Commissions / ADR (removing any reference to the discontinued EU ODR platform, repealed July 2025).
4. Accountant sign-off on Bulgarian VAT (Art. 96, **Art. 97a for foreign B2B cloud/AI services**, Art. 99 ICA from Germany), EU €10,000 OSS / SME VAT scheme, **Ordinance N-18** NRA e-shop registration & fiscal receipt rules (IBAN vs. COD/ППП vs. future VPOS), and Bulgarian Packaging/EPR fees.
5. Execute/confirm GDPR Data Processing Agreements (DPAs) with Cloudflare, Nhost, EmailJS, Google (Gemini API, or keep `DISABLE_EXTERNAL_AI=true`), and Blazo/couriers.

### D. Requires Supplier or Courier Confirmation (Blocking Launch)
1. Written supplier confirmation from Aromadeal (`aromadeal.de`) on EU legal entity/VAT, authenticity & EEA exhaustion, EU Responsible Person (Art. 4 Reg. 1223/2009), and CPNP compliance for every launched SKU.
2. Physical/batch label inspection and Bulgarian supplementary labeling (`INCI`, EU RP, country of origin, batch code, PAO/expiry, Bulgarian warnings) before flipping any SKU from `NOT VERIFIED` to `VERIFIED`.
3. Signed courier contracts (Econt, Speedy, Blazo) explicitly permitting **UN 1266 / Class 3 flammable liquid perfumes** (ADR Limited Quantities), confirming parcel-locker policy (including summer heat), and signing a **ППП** annex if COD is offered.
4. Confirm physical stock fulfillment location vs. advertised `1–2 business days` ETA.

### E. Not Implemented and Blocking Launch
1. **Real Online Card Payment Gateway Integration** (if card payments are desired at launch): `card_payment` is intentionally rejected server-side (`400`) until a PCI-compliant provider (e.g., Stripe, myPOS, Borica VPOS) is integrated per Section 3 below. *(Launch can proceed initially with Bank Transfer / approved COD-ППП only if approved by the accountant.)*
2. **Restricting Checkout Destinations to Supported Countries:** `blazoDelivery.js` currently exposes non-EU `intl_courier` (`DHL Express`, €9.90), which must be disabled before commercial launch.
3. **Activating `requireCosmeticsVerified: true` in Catalog Publication:** Currently available as a tested gate in `cosmeticsCompliance.js` but not yet enforced on live catalog queries because 0 SKUs have verified Reg. 1223/2009 records.

### F. Optional Improvements That Can Be Postponed
- Self-hosted `.woff2` fonts (`Cinzel` / `Montserrat`) under `public/assets/fonts/` (purely visual; system serif/sans fallback works with zero Google IP leaks).
- Automated courier API waybill generation, live locker picker, and tracking webhooks (manual fulfillment & tracking links suffice for initial BG soft launch).
- Automated GDPR retention cron/cleanup job for old guest inquiries and expired sessions beyond KV TTL.
- EU cross-border expansion (`RO`, `GR`, `HU`, wider EU) after BG soft launch, OSS/SME VAT setup, and national EPR registrations (PPWR).

---

## 3. Checkout & Payment Integration Readiness Specification (Phase 4)

Before enabling `card_payment` (Stripe / myPOS / Borica VPOS), the following server-side architecture **must** be implemented:

1. **Server-Side Payment Session Creation (`POST /api/payments/create-session`):**
   - Accepts only `orderId` (created via `POST /api/orders` with immutable `priceSnapshot`).
   - Verifies authenticated session owns `orderId` and `paymentStatus === "payment_pending"`.
   - Creates a hosted checkout session with the payment provider using `priceSnapshot.finalTotal` and `priceSnapshot.currency` (never client-supplied amounts), storing `providerSessionId` on the order.
2. **Signed Webhook Verification (`POST /api/payments/webhook`):**
   - Verifies raw-body cryptographic signature (e.g., Stripe `Stripe-Signature` HMAC-SHA256 with timestamp tolerance ≤ 5 min) using `PAYMENT_WEBHOOK_SECRET`. Rejects invalid/missing signatures with `400`/`401`.
3. **Duplicate Webhook Idempotency:**
   - Persists processed `providerEventId` in a unique DB table/column (`payment_webhook_events`) so replayed webhooks return `200 OK` without double-transitioning state or double-sending confirmation emails.
4. **Strict Payment Status State Machine:**
   - Allowed transitions only:
     - `payment_pending` -> `payment_authorized` -> `payment_received`
     - `payment_pending` -> `payment_failed` | `payment_expired` | `cancelled`
     - `payment_received` -> `refund_pending` -> `refunded` | `partially_refunded` | `disputed`
   - Never allow client/frontend endpoints to set `payment_received` or `refunded`.
5. **Reconciliation & Accounting Export:**
   - Store `providerTransactionId`, `paidAt`, `paidAmount`, `currency`, and `paymentMethodType` alongside `orderNumber` for monthly NRA/accountant reconciliation.

---

## 4. Customer Journey Verification Summary (Phase 9)

| Journey Step | Local Status | Pre-Launch Note |
|---|---|---|
| Browse catalog, filter, view product details | **Verified locally** | Transparent cutouts + loading animation preserved; cosmetics `NOT VERIFIED` gate ready. |
| Cookie consent (accept / reject / customize / withdraw) | **Verified locally** | Optional categories off by default; `"Cookie Settings"` in footer. |
| Register / Login / Logout / Refresh (`GET /api/auth/me`) | **Verified locally** | HttpOnly HMAC session; KV revocation active once bound in prod. |
| Checkout (`POST /api/orders`) + consents + idempotency | **Verified locally** | Server-recomputed prices, Terms checkbox, `"Order with obligation to pay"`, `payment_pending`. Disable `intl_courier` before launch. |
| Yasmin AI Assistant | **Verified locally** | PII redacted before Gemini; `sessionStorage`-only history; set `DISABLE_EXTERNAL_AI=true` until Google DPA confirmed. |
| Legal pages (`/terms`, `/privacy-policy`, etc.) & GDPR rights | **Verified locally** | All 7 routes return `200`; still contain `[INSERT ...]` placeholders & English-only drafts. |

---

## 5. Numbered Pre-Launch Action Plan by Role

### Business Owner
1. Confirm registered Bulgarian legal entity details (EIK, address, bank IBAN, official support email/phone) and custom commercial domain.
2. Sign written agreements with **Aromadeal** (authenticity, EU RP, CPNP confirmation) and **Econt/Speedy/Blazo** (UN 1266 perfume carriage, locker rules, ППП annex if COD).
3. Confirm physical inventory location (Bulgaria vs. Germany) so advertised delivery times are accurate.
4. Inspect initial launch SKUs physically, archive label photos & invoices, and populate `cosmeticsCompliance` records.
5. Sign/confirm GDPR DPAs with Cloudflare, Nhost, EmailJS, Google (or keep `DISABLE_EXTERNAL_AI=true`), and couriers.

### Bulgarian Accountant
6. Confirm VAT status (**Art. 96**, mandatory **Art. 97a** for Cloudflare/Nhost/EmailJS/AI services, **Art. 99** ICA from Germany) and future EU €10,000 OSS / SME VAT scheme plan.
7. Confirm **Ordinance N-18** NRA e-shop registration (Annex 33) and fiscal receipt requirements for Bank Transfer, COD-ППП, and future VPOS card payments.
8. Confirm Bulgarian Packaging/EPR organization registration and statutory accounting retention workflow.

### Bulgarian / EU Lawyer
9. Finalize and approve all 7 legal pages in **Bulgarian and English** (replacing all `[INSERT ...]` placeholders, updating ADR/KZP wording to remove discontinued EU ODR, confirming sealed-perfume withdrawal exception and 2-year legal guarantee).
10. Review and sign off on `CUSTOMER_DATA_PROCESSING_MAP.md`, cookie classifications, retention periods, and processor DPAs.

### Supplier (Aromadeal)
11. Provide EU company/VAT details, authenticity/EEA-exhaustion confirmation, EU Responsible Person contact details, and CPNP compliance confirmation per brand/SKU.

### Payment Provider (if enabling card payments)
12. Complete merchant KYB onboarding (Stripe / myPOS / Borica VPOS), issue sandbox & production API keys + webhook signing secret, and confirm Ordinance N-18 / Annex 38 compatibility with the accountant.

### Developer (only after approvals above)
13. Replace legal placeholders with lawyer-approved BG/EN texts and remove `Awaiting business information` banners; disable non-EU `intl_courier` in `blazoDelivery.js` and sync approved shipping rates; enable `requireCosmeticsVerified: true` for commercial launch SKUs.
14. Provision Cloudflare `SESSION_REVOCATION_KV`, set all production secrets/vars & WAF rate limits per `PRODUCTION_CONFIGURATION_GUIDE.md`, verify Hasura direct-access permissions, and run `001_order_idempotency.sql` per `DATABASE_MIGRATION_GUIDE.md`.
15. Deploy to staging/production, execute end-to-end verification checks, and only then open public commercial orders.
