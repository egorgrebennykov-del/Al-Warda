# Al-Warda — Independent Post-Implementation Security & Compliance Verification Report

**Audit Date:** 2026-12-02  
**Target:** Al-Warda Online Perfume Store (`https://al-warda.egor-grebennykov.workers.dev`)  
**Scope:** Independent adversarial verification of local codebase and worker runtime (no production deployment or external service modification performed).

---

## 1. Overall Verification Result

**RESULT: CONDITIONALLY HARDENED IN CODE — NOT READY FOR PUBLIC COMMERCIAL LAUNCH.**

The initial compliance implementation created the required legal pages, cookie banner, checkout consent UI, and GDPR forms, **but left multiple Critical and High security & privacy gaps** (unsigned `btoa` session cookies, forged `user` cookie fallback, completely unauthenticated `/api/rest/v1/*` proxy allowing cross-user data theft, privilege escalation, and price/payment tampering, inconsistent contact details across Footer/`/contacts`/`/contact`, unofficial Google Translate GTX endpoint transmitting customer inquiry text without a DPA, and over-broad "strictly necessary" storage classifications).

During this verification audit, the **Critical technical authorization, HMAC session signing, payment-status integrity, and TLS verification vulnerabilities were reproduced via negative tests and fixed in code**. Business, legal, accounting/N-18, Google/AI DPA, and production-infrastructure blockers remain open and require owner/lawyer/accountant/production-admin action before launch.

---

## 2. Findings by Severity

### CRITICAL

1. **Unauthenticated `/api/rest/v1/*` Proxy (Cross-User Data Exposure, Privilege Escalation & Price/Payment Tampering)** — *Reproduced & Fixed in Code*
   - **Finding**: `Al-Warda/server/worker.js` forwarded all `/api/rest/v1/*` and `/rest/v1/*` requests directly to `handleRestProxy()` using the server-side Hasura admin secret with **zero** authentication or ownership checks. Any anonymous user could dump `user`, `orders_in_progress`, and `inquiries`, modify `stocks` prices, self-escalate `user.status`/`role` to `privileged`/`admin`, or `PATCH` an order's payment status.
   - **Fix Applied**: Implemented `Al-Warda/server/authGuard.js` (`authorizeRestRequest`) wired ahead of `handleRestProxy` in `worker.js`. Enforces HMAC session verification, strict `user_id`/`id` row ownership for non-admins, admin-only mutations on catalog/coupons/orders, strips `status`/`role` from self-PATCH/registration, blocks `card_payment`, and forces `paymentStatus: "payment_pending"` on order creation.

2. **Unsigned `alwarda_session` Cookie & Forged JS-Accessible `user` Cookie Fallback** — *Reproduced & Fixed in Code*
   - **Finding**: The initial `/api/auth/login` encoded `alwarda_session` with plain `btoa(JSON.stringify(...))` without any cryptographic signature or expiration check, and `/api/gdpr/delete-account` fell back to reading the JS-accessible `user` cookie. An attacker could trivially forge a cookie for any `userId` and delete another customer's account.
   - **Fix Applied**: Implemented Web Crypto **HMAC-SHA256** signed session tokens (`signSessionToken` / `verifySessionToken`) with 7-day `exp` enforcement and server-side logout revocation (`REVOKED_JTIS`). Removed the `user` cookie fallback from `/api/gdpr/delete-account` completely.

### HIGH

3. **Unofficial Google Translate GTX Endpoint (`client=gtx`) & Unredacted PII to Google AI** — *Documented (Requires Architecture/DPA Action)*
   - **Finding**: `Al-Warda/server/wardaAssistantService.js` sends customer inquiry messages (`translateInquiryMessage`) and Yasmin chat history (`translateWardaDialog` / `processWardaChat`) server-side to `https://translate.googleapis.com/translate_a/single?client=gtx` (an unofficial free endpoint with **no Google Cloud DPA or GDPR processor contract**) and `https://generativelanguage.googleapis.com` (Gemini API). Customers can freely type names, emails, phone numbers, delivery addresses, or order numbers into Yasmin chat or support inquiries, resulting in unredacted PII transmission and international US data transfer.
   - **Partial Fix Applied**: Removed `{ rejectUnauthorized: false }` from the Node HTTPS fallback in `wardaAssistantService.js` (line 54) so TLS certificates are always verified.
   - **Remaining Action**: Replace unofficial `client=gtx` with a contracted EU-region translation provider (or paid Cloud Translation API under signed Google Cloud DPA with EU endpoint), add a clear PII warning & server-side PII redaction before sending chat text to Gemini, and document Google as a sub-processor.

4. **Frontend-Supplied Order Totals Not Yet Recomputed Against Database Prices Server-Side** — *Partially Mitigated / Open Blocker*
   - **Finding**: `POST /api/rest/v1/orders_in_progress` now enforces `paymentStatus = "payment_pending"`, `status = "in_progress"`, rejects `card_payment`, rejects negative totals, and binds `user_id` to the authenticated session, **but** `itemsSubtotal` / `finalTotal` are still supplied by the client payload rather than recomputed from `stocks` prices + server-side coupon validation inside a dedicated `POST /api/orders` endpoint.
   - **Remaining Action**: Before enabling live online payments or automated fulfillment, move order creation to a dedicated server-side `POST /api/orders` endpoint that looks up canonical item prices from `stocks`, validates coupons server-side, and enforces `idempotencyKey` uniqueness in the database.

5. **Inconsistent Business Contact Details Across Site Pages** — *Documented (Requires Owner Confirmation)*
   - **Finding**: Legal pages (`/terms`, `/privacy-policy`, `/legal-information`, `/contact`) properly display unresolved placeholders (`[OFFICIAL CUSTOMER SERVICE EMAIL]`, `[PHONE NUMBER]`, `[POSTAL ADDRESS]`), **whereas** `Footer.jsx` displays `alwardaparfumes@gmail.com`, `+359879405078`, `ул. „Первая“, 8240 Несебр, Болгария`, and `/contacts` (`Contacts.jsx`) displays a *different* email (`egor.grebennykov@gmail.com`) alongside `+359879405078` and the same Nessebar address.
   - **Remaining Action**: Owner must confirm the single official legal contact email, phone, and address and reconcile `Footer.jsx`, `Contacts.jsx`, and all 7 legal pages before launch.

### MEDIUM

6. **JS-Accessible `user` Cookie Contains PII and Privilege Indicators** — *Documented*
   - **Finding**: `Al-Warda/utils/auth.js` writes a JS-readable `user` cookie containing `id`, `firstName`, `lastName`, `email`, `status`, `role`, `roles`. Although server-side `authGuard.js` now completely ignores it (so tampering with `user` cannot escalate server privileges), storing PII and role flags in a non-HttpOnly cookie increases XSS impact.
   - **Remaining Action**: Replace JS-readable `user` cookie with a server-side `GET /api/auth/me` endpoint backed solely by the `HttpOnly` HMAC `alwarda_session` cookie.

7. **Google Fonts Direct Browser Requests (EU GDPR IP Transfer Risk)** — *Documented*
   - **Finding**: `Al-Warda/index.html` loads Google Fonts directly from `fonts.googleapis.com` / `fonts.gstatic.com`, exposing every visitor's IP address to Google LLC without prior consent.
   - **Remaining Action**: Self-host `Cinzel`, `Cinzel Decorative`, and `Montserrat` `.woff2` files from `Al-Warda/public/assets/fonts/`.

8. **Unrestricted CORS (`Access-Control-Allow-Origin: *`), Report-Only CSP & Missing Rate Limiting** — *Documented*
   - **Finding**: `worker.js` sets `Access-Control-Allow-Origin: *` on API responses, serves `Content-Security-Policy-Report-Only` (with `'unsafe-inline'`), and has no rate limiting on `/api/auth/login`, `/api/gdpr/request`, or `/api/email/send`.
   - **Remaining Action**: Restrict CORS to the canonical site origin, enforce CSP, and configure Cloudflare WAF / Rate Limiting rules.

9. **GDPR Privacy Requests Are Stored, Not Automatically Fulfilled** — *Verified & Clarified*
   - **Finding**: `POST /api/gdpr/request` validates input and persists an inquiry record (`interlocutors_info.type = "gdpr_request"`) in Hasura `inquiries` for admin review — it does **not** automatically export, correct, or erase data. This matches the confirmation copy (`"Your request has been submitted. We may contact you to verify your identity before processing it."`), but requires an internal operational SLA (30 days under Art. 12(3) GDPR) and identity verification procedure.
   - **Account Deletion**: `POST /api/gdpr/delete-account` now deletes both `cart` and `app_user` rows for the HMAC-verified `session.uid` while intentionally preserving `orders_in_progress` for statutory accounting obligations. Note: Historical `inquiries` and `feedbacks` rows containing the user's name/email are not yet automatically anonymized during account deletion and should be handled in the admin deletion SOP or a follow-up mutation.

### LOW

10. **Storage Classification & Retention Gaps** — *Corrected in `COOKIE_INVENTORY.md`*
    - **Finding**: `warda_guest_inquiry_email` (contains email PII) and `warda_assistant_history_v5` (may contain user-entered PII) persist indefinitely in `localStorage` without TTL. `COOKIE_INVENTORY.md` has been updated with accurate classifications instead of blanket "strictly necessary" labels.
11. **Hardcoded Supabase Publishable Key in `utils/auth.js` & `wrangler.jsonc`** — *Documented*
    - **Finding**: Legacy `VITE_SUPABASE_ANON_KEY` (`sb_publishable_...`) and `SUPABASE_URL` remain in `wrangler.jsonc` and `utils/auth.js` even though the backend migrated to Nhost Hasura. Confirm legacy Supabase project is disabled/empty and remove dead credentials.
12. **Legal Text Verification (`LegalPage.jsx`)** — *Verified*
    - All 7 pages match Section 4 source wording verbatim, all internal links (`/terms`, `/privacy-policy`, `/cookie-policy`, `/returns-refunds`, `/shipping`, `/legal-information`, `/contact`) resolve to HTTP 200, no page with unresolved placeholders is marked approved, and the Model Withdrawal Form explicitly notes `"This form is optional."`. (Implementation instructions such as `"Do not require customers to use this specific form."` are intentionally retained in the `.txt` template / omitted from customer-facing copy where appropriate as instructions.)

---

## 3. Vulnerabilities Actually Reproduced (Before Fix)

Using negative test requests against `worker.fetch`:
1. Unauthenticated `GET /api/rest/v1/user`, `GET /api/rest/v1/orders_in_progress`, `GET /api/rest/v1/inquiries`, `PATCH /api/rest/v1/stocks`, `DELETE /api/rest/v1/coupons` previously bypassed auth -> **now return `401`**.
2. Forged unsigned `alwarda_session` (`btoa(...)`) and forged JS `user` cookie (`status: "privileged", role: "admin"`) previously passed `/api/gdpr/delete-account` -> **now return `401`**.
3. Ordinary customer `user-A` requesting `user-B`'s orders/profile, patching `stocks` prices, patching order payment status, or deleting `user-B`'s account -> **now return `403` / `401`**.
4. Ordinary customer self-PATCHing `status: "privileged", role: ["admin"]` on `/api/rest/v1/user` -> **fields now stripped server-side**.
5. Submitting `card_payment` or `paymentStatus: "payment_received"` to `/api/rest/v1/orders_in_progress` -> **`card_payment` rejected (`400`), `paymentStatus` forced to `"payment_pending"`**.
6. Reusing a session token after `POST /api/auth/logout` -> **token now revoked and rejected (`null`)**.

---

## 4. Fixes Applied During Verification

- Created `Al-Warda/server/authGuard.js` (HMAC-SHA256 `signSessionToken` / `verifySessionToken`, `exp` enforcement, logout `jti` revocation, and full `/api/rest/v1/*` per-table RBAC + row-ownership + order integrity guard).
- Updated `Al-Warda/server/worker.js` to enforce `authorizeRestRequest` before `handleRestProxy`, issue/verify/revoke HMAC `alwarda_session` tokens, remove the insecure `user` cookie fallback from `/api/gdpr/delete-account`, and clean up `cart` rows alongside `app_user` on account deletion while preserving `orders_in_progress`.
- Fixed `Al-Warda/server/wardaAssistantService.js` to remove `{ rejectUnauthorized: false }` from Node HTTPS requests.
- Corrected `COOKIE_INVENTORY.md` classifications and retention/PII disclosures.
- Added adversarial negative security tests in `Al-Warda/tests/compliance.test.js`.

---

## 5. Tests Executed & Results

- `node --test Al-Warda/tests/compliance.test.js` — **10 / 10 passed (0 failed)**.
- `npm --prefix Al-Warda run build` & `node --test Al-Warda/tests/*.test.js` — executed in Step 6 (see final summary).

---

## 6. Remaining Blockers

1. Dedicated server-side `POST /api/orders` endpoint with DB price recomputation, server-side coupon validation, and DB-level idempotency key constraint.
2. Replace unofficial Google Translate `client=gtx` endpoint and add Yasmin PII warning/redaction + signed Google Cloud DPA.
3. Self-host Google Fonts (`.woff2`) to eliminate direct browser IP transfers to Google LLC.
4. Migrate UI profile hydration off JS-accessible `user` cookie to `GET /api/auth/me`.
5. Reconcile inconsistent contact details in `Footer.jsx`, `Contacts.jsx`, and `/contact` once official business details are confirmed.
6. Restrict CORS from `*` to canonical origin, enforce CSP (remove Report-Only), and add rate limiting.
7. Anonymize `inquiries`/`feedbacks` PII on account deletion where no legal retention basis applies.

---

## 7. Items Requiring Access to Production Infrastructure (Cannot Be Verified from Source Alone)

- Live Cloudflare Worker secrets (`SESSION_SECRET`, `NHOST_ADMIN_SECRET`, `RESEND_API_KEY`, `GEMINI_API_KEY`) — confirm `SESSION_SECRET` is a strong random secret in production and not the dev fallback.
- Live Nhost / Hasura database tables — verify whether public test accounts, `TEST` 100% coupons, or `testPromo` announcements are currently active in production DB, and verify Hasura role permissions.
- Live legacy Supabase project (`mfvenfrmlkxqgvdtedet.supabase.co`) — confirm whether it still holds any customer data or active anon-key access.
- Cloudflare WAF, Rate Limiting, TLS/HSTS, and KV/D1 persistence for distributed session revocation across Worker isolates (note: in-memory `REVOKED_JTIS` resets per isolate; production revocation should use Cloudflare KV or DB).

---

## 8. Items Requiring Legal, Accounting, Supplier or Payment-Provider Confirmation

- **Seller Identity & Legal Review**: Legal name, legal form, EIK, VAT status/number, registered/return addresses, official email/phone, working hours, Bulgarian-language legal texts, Art. 30 RoPA, retention schedule, DPAs.
- **Accountant & Courier**: VAT registration (Art. 97a / OSS / EU SME scheme), Bulgarian Ordinance N-18 (licensed postal money transfer ППП vs. fiscal device / СУПТО / NRA e-shop registration), and Packaging/EPR (Reg. EU 2025/40).
- **Suppliers**: Cosmetics Regulation (EC) No 1223/2009 documentation (EU Responsible Person, INCI, warnings, batch/PAO, authenticity invoices).
- **Payment Provider**: Licensed PCI-DSS gateway integration with verified server-side webhooks before enabling online card payments.
