# GDPR Data Processing Inventory (`GDPR_DATA_PROCESSING_INVENTORY.md`)

**Controller:** Yegor Grebennykov (Егор Гребенников) — Individual, Bulgaria *(to be updated to registered ЕООД upon incorporation)*  
**Contact / Privacy Email:** `alwardaperf@gmail.com` | **Phone:** `+359879485078`  
**Address:** ВК „Ясен“, к.к. Слънчев бряг, 8240, Bulgaria  
**Supervisory Authority:** Commission for Personal Data Protection (CPDP / КЗЛД) — `https://cpdp.bg/`  
**Last Verified Against Codebase:** 6 December 2026

> **DPA Status Notice:** This inventory reflects the **actual code and technical integrations** present in the Al-Warda repository. **Do not treat Data Processing Agreements (DPAs) as executed until the owner verifies and signs/accepts each provider's DPA in their respective dashboards.**

---

## 1. Processing Activities & Processor Inventory

| System / Provider | Role | Purpose | Data Categories Processed | GDPR Legal Basis | Storage Region & Transfers | Retention Period | DPA Status |
|---|---|---|---|---|---|---|---|
| **Customer Accounts (`Nhost` / PostgreSQL + Hasura)** | Processor | User registration, login, profile, saved addresses & phones, order history | First name, last name, email, salted `password_hash` (server-only, never exposed to browser), saved addresses, phone numbers | Art. 6(1)(b) (Contract) | **EEA (`eu-central-1`, Frankfurt, DE)** | Active account lifetime; deleted/anonymised upon verified Art. 17 erasure request | **Pending owner verification** (accept Nhost DPA) |
| **Checkout & Orders (`Nhost` + `Cloudflare Worker`)** | Processor | Server-side order calculation, destination validation (BG/RO/GR), order persistence, idempotency | Recipient name, delivery address, country ISO, phone, order items, prices, coupon code, Terms/Marketing consent timestamps | Art. 6(1)(b) (Contract) & Art. 6(1)(c) (Accounting/Tax) | EEA (`eu-central-1`) + Cloudflare edge routing | **10 years** from 1 Jan of following year (Art. 12 Bulgarian Accountancy Act & EU OSS) | **Pending owner verification** |
| **PayPal Business (`PayPal (Europe) S.à r.l. et Cie, S.C.A.`)** | Independent Controller | Online payment authorization, capture, fraud prevention, refunds, signed webhooks | PayPal Order ID, Capture ID, payment status, EUR amount, payer email (returned by PayPal); **no card numbers stored by Al-Warda** | Art. 6(1)(b) (Contract) & Art. 6(1)(c) (Legal/Tax) | Luxembourg (EEA) + PayPal global BCRs / SCCs | PayPal transaction IDs kept **10 years** with accounting records | PayPal User Agreement / Data Protection Addendum (verify Business Live account) |
| **Cloudflare, Inc. (Workers, Pages/Assets, KV)** | Processor | Website hosting, TLS/HSTS, WAF/DDoS, `SESSION_REVOCATION_KV`, `PRELAUNCH_NOTIFY_KV` | IP/edge security metadata, signed `HttpOnly` session revocation keys, pre-launch notification emails & non-PII UTMs | Art. 6(1)(f) (Security) & Art. 6(1)(a) (Pre-launch opt-in) | Global edge network (EU-US DPF & SCCs) | Session revocation: <= 7 days (token TTL); Pre-launch emails: **30 days** (hard KV TTL) | **Pending owner verification** (accept Cloudflare DPA) |
| **Transactional Email (`EmailJS`)** | Processor | Sending verification codes, order confirmations, support replies, and notifications (when EmailJS is configured) | Recipient email, subject, message body | Art. 6(1)(b), Art. 6(1)(c), or Art. 6(1)(f) | Verify processing region and transfer safeguards in EmailJS account terms | Transient delivery logs per provider settings; support records <= 3 years | **Pending owner verification** (confirm EmailJS DPA and transfer safeguards) |
| **AI Sommelier "Yasmin" (`Google LLC — Gemini API`)** | Processor | Answering fragrance queries and recommending catalog perfumes | **PII-redacted** fragrance queries only (`server/piiRedaction.js` strips emails, phones, cards, addresses, order IDs, session tokens before API call) | Art. 6(1)(b) / Art. 6(1)(f) (User-initiated chat) | US / Global (Google Cloud/API DPA & SCCs) | Stateless API calls; no persistent customer profile stored in Gemini | **Pending owner verification** (confirm paid/API data-use terms & DPA) |
| **Customer Support & GDPR Requests (`/api/gdpr/request`, `/api/gdpr/delete-account`)** | Internal + Nhost/EmailJS | Handling Art. 15–21 privacy requests, account deletion, and customer inquiries | Full name, email, request type, details, verification correspondence | Art. 6(1)(c) (GDPR compliance) & Art. 6(1)(f) (Legal defence) | EEA (`eu-central-1`) plus EmailJS processing region to be confirmed | **3 years** for accountability & defence of claims (Art. 5(2) GDPR) | Covered by Nhost / EmailJS DPAs |
| **Google Analytics 4 (`VITE_GA4_MEASUREMENT_ID`)** | Processor *(Inactive unless configured + consented)* | Aggregated website analytics | Non-PII page/product/search events, IP anonymised (`anonymize_ip: true`), PII stripped via `sanitizeTrackingPayload()` | **Art. 6(1)(a) Explicit Opt-In Consent ONLY** | US (EU-US DPF / SCCs) | Per GA4 settings (recommend 2 or 14 months) | **Only needed if GA4 ID is configured** |
| **Meta Pixel (`VITE_META_PIXEL_ID`)** | Joint Controller / Processor *(Inactive unless configured + consented)* | Advertising attribution & conversion measurement | Non-PII `PageView`, `ViewContent`, `Search`, `Lead` events; PII stripped via `sanitizeTrackingPayload()` | **Art. 6(1)(a) Explicit Opt-In Consent ONLY** | US (EU-US DPF / SCCs) | Per Meta Business Tools settings | **Only needed if Meta Pixel ID is configured** |
| **Courier Partners (`Econt` / `Speedy` — NOT YET ACTIVE)** | Independent Controller / Processor | Physical delivery of perfume orders in BG, RO, GR | Recipient name, address, phone, parcel details *(not active until contract signed)* | Art. 6(1)(b) (Contract) | Bulgaria / Romania / Greece (EEA) | Delivery proofs kept with order records (**10 years** for OSS/accounting) | **Pending courier contract execution** |

---

## 2. Technical & Organizational Measures (TOMs) Implemented

- **Authentication & Access Control:** Server-side `POST /api/auth/login` with HMAC-signed `HttpOnly`, `Secure`, `SameSite=Lax` cookie (`alwarda_session`); cross-instance KV session revocation (`SESSION_REVOCATION_KV`, fail-closed in production); `password_hash` excluded from `hasuraProxy.js` `PUBLIC_COLUMNS`.
- **Data Minimization & PII Redaction:** `server/piiRedaction.js` strips emails, phones, cards, addresses, order numbers, and session cookies before calling Gemini API; `src/utils/tracking.js` strips all PII keys and email/phone patterns before any consented analytics/marketing event; `utmAttribution.js` stores UTMs in memory only (never `sessionStorage`).
- **Transport & Browser Security:** Enforced `Strict-Transport-Security` (1 year), `Content-Security-Policy` (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- **Data-Subject Rights Procedures:**
  - `POST /api/gdpr/request` validates and logs Art. 15–21 requests (accessible from `Profile -> Privacy Rights` or `alwardaperf@gmail.com`).
  - `POST /api/gdpr/delete-account` requires a verified session matching the target user ID, deletes/anonymises account profile data, revokes the session, and preserves statutory accounting records separately as required by Bulgarian law.
- **Data Breach Procedure (GDPR Art. 33–34):**
  1. Immediately contain breach (revoke `SESSION_SECRET` / `SESSION_REVOCATION_KV`, rotate Nhost/PayPal/Gemini/EmailJS credentials).
  2. Assess scope and risk to data subjects within 24 hours.
  3. Notify the Bulgarian **CPDP (КЗЛД)** within **72 hours** if risk to rights and freedoms exists.
  4. Notify affected individuals without undue delay if high risk exists, and log the incident in an internal breach register.
