# Al-Warda — Pre-Launch GDPR, Cookie Consent & Tracking Compliance Report

**Date:** 2026-12-03  
**Website:** `https://al-warda.egor-grebennykov.workers.dev/`  
**Operational Stage:** Pre-Launch / Demand-Measurement (company **not yet registered**; **no commercial orders or payments accepted**)  
**Deployment Status:** Implemented and verified **locally only** — **NOT deployed to production**.

---

## Final Verdict

> **`CONDITIONALLY READY — CONFIGURATION REQUIRED`**

All technical GDPR, consent-gating, Meta Pixel/GA4 integration hooks, pre-launch launch-notification controls, and pre-launch legal disclosures are implemented and verified locally (`173 / 173` automated tests passing; Vite production build passing). Before running live pre-launch Instagram ads or collecting real visitor emails, the operator must supply real contact/operator details (replacing `[PLACEHOLDERS]`), bind `PRELAUNCH_NOTIFY_KV` (and `SESSION_REVOCATION_KV` / `SESSION_SECRET`), configure optional `VITE_META_PIXEL_ID` / `VITE_GA4_MEASUREMENT_ID` (and allowlist their domains in CSP if activated), and confirm pre-launch privacy text with Bulgarian legal counsel.

---

## Phase 1 — Codebase Audit Findings

| Area | Existing Implementation Found | Gaps Identified | Resolution Implemented |
|---|---|---|---|
| **Personal-data forms** | Sign-up (`SignUp.jsx`), Login (`Login.jsx`), Profile (`Profile.jsx`), Checkout (`Checkout.jsx`), Contact/Inquiries (`Contacts.jsx`, `MessengerModal.jsx`), GDPR request (`PrivacyRightsSection.jsx`), Yasmin AI (`WardaAssistant.jsx`) | No dedicated minimal-data pre-launch notification form with separate newsletter consent & unsubscribe | Added [PreLaunchNotify.jsx](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/src/components/legal/PreLaunchNotify.jsx) + `POST /api/prelaunch/notify` & `POST /api/prelaunch/unsubscribe` |
| **Cookies & browser storage** | `alwarda_session` (`HttpOnly; Secure; SameSite=Lax`, 7d), `alwarda_theme` (365d), `warda_currency` (365d), `alwarda_cookie_consent` (cookie + localStorage), `sessionStorage` for `warda_assistant_history_v5` & `warda_guest_inquiry_email` | Accurate and minimized; legacy Supabase key already removed | Verified; documented in `/cookie-policy` |
| **Meta Pixel / GA4 / GTM / Cloudflare Analytics** | **None installed** (verified by full codebase scan — zero `fbq`, `gtag`, `googletagmanager`, `facebook.net`, or `cloudflareinsights` scripts) | No consent-gated integration point prepared for upcoming Instagram ads | Added [tracking.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/src/utils/tracking.js) gated by `VITE_META_PIXEL_ID` / `VITE_GA4_MEASUREMENT_ID` + explicit opt-in consent |
| **Third-party data recipients** | Cloudflare (edge/hosting), Nhost (`eu-central-1` DB/GraphQL), Resend (transactional email), optional Google Gemini (PII-redacted via `piiRedaction.js`, toggleable via `DISABLE_EXTERNAL_AI=true`). Google Fonts removed; unofficial Google Translate disabled in prod. | Pre-launch vs. future commercial stage distinction needed in Privacy Policy & Terms | Added explicit Pre-Launch Stage notices to `/privacy-policy`, `/terms`, and SSR HTML |
| **Technical security** | Enforced CSP, HSTS (`31536000`), `Permissions-Policy`, `X-Frame-Options: DENY`, `HttpOnly` HMAC sessions, KV revocation, strict `/api/rest/v1/*` & `/api/admin/*` RBAC, server-side `POST /api/orders`, no service-role keys in frontend | Production KV bindings, WAF rate limits, and Nhost/Hasura direct-access permissions remain administrator tasks | Documented in Section C below and [PRODUCTION_CONFIGURATION_GUIDE.md](file:///c:/Users/testuser/Desktop/Al-Warda/PRODUCTION_CONFIGURATION_GUIDE.md) |

---

## A. Changes Implemented

### Created Files
- [Al-Warda/src/utils/tracking.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/src/utils/tracking.js) — Consent-gated Meta Pixel (`VITE_META_PIXEL_ID`) & GA4 (`VITE_GA4_MEASUREMENT_ID`) manager supporting `PageView`, `ViewContent`, `Search`, `Lead`, event deduplication, PII stripping, and immediate revocation on consent withdrawal.
- [Al-Warda/src/components/legal/PreLaunchNotify.jsx](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/src/components/legal/PreLaunchNotify.jsx) & [PreLaunchNotify.css](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/src/components/legal/PreLaunchNotify.css) — Minimal-data pre-launch launch notification & unsubscribe widget (email-only, unchecked required launch-notification consent, separate optional unchecked newsletter checkbox, explicit "not a purchase or order" notice, 30-day post-launch retention notice).
- [PRELAUNCH_GDPR_COMPLIANCE_REPORT.md](file:///c:/Users/testuser/Desktop/Al-Warda/PRELAUNCH_GDPR_COMPLIANCE_REPORT.md) — This report.

### Modified Files
- [Al-Warda/src/App.jsx](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/src/App.jsx) — Wired `initConsentAwareTracking()` and consent-gated `trackPageView(pathname)` on route transitions.
- [Al-Warda/src/components/home/Home.jsx](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/src/components/home/Home.jsx) — Mounted `<PreLaunchNotify />` on the Home page.
- [Al-Warda/server/worker.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/server/worker.js) — Added `POST /api/prelaunch/notify` (validates email & explicit consent, stores minimal record in `PRELAUNCH_NOTIFY_KV` when bound, returns `isOrder: false`) and `POST /api/prelaunch/unsubscribe`.
- [Al-Warda/src/components/legal/LegalPage.jsx](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/src/components/legal/LegalPage.jsx) & [Al-Warda/server/legalSsrHtml.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/server/legalSsrHtml.js) — Added explicit **Pre-Launch & Testing** stage notices on `/terms` and `/privacy-policy` and strengthened GDPR Article 13(2)(e) statutory/contractual requirement wording.
- [Al-Warda/tests/compliance.test.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/tests/compliance.test.js) — Added automated tests covering consent-gated Meta Pixel/GA4 behavior, PII stripping, deduplication, consent withdrawal, and `/api/prelaunch/notify` + `/api/prelaunch/unsubscribe`.

---

## B. GDPR & Privacy Improvements

1. **Strict Technical Consent Enforcement:** Meta Pixel (`connect.facebook.net`) and GA4 (`googletagmanager.com`) **never load or fire** until explicit opt-in consent (`marketing` / `analytics`) is saved AND an operator-configured env var exists. Rejecting or withdrawing consent immediately revokes Meta consent (`fbq("consent", "revoke")`) and sets `window["ga-disable-<id>"] = true`.
2. **Zero-PII Event Sanitization & Deduplication:** `sanitizeTrackingPayload()` strips email/phone/name/address keys and email/phone-formatted values before any analytics/marketing event fires; rapid duplicate events are suppressed.
3. **Lawful Pre-Launch Demand Measurement:** Launch notifications collect only an email address, require an explicit unchecked consent checkbox, separate ongoing newsletters into a second optional unchecked checkbox, clearly state no order/payment is created, define a 30-day post-launch retention cap, and provide one-step self-service unsubscription.
4. **Honest Pre-Launch Legal Framing:** `/terms` and `/privacy-policy` explicitly state that the company is not yet registered and no commercial orders or payments are accepted during pre-launch — zero fabricated company details, EIK, or VAT numbers.

---

## C. Remaining Configuration (You Must Supply)

1. **Website Operator Identity (Pre-Launch):** Your real name (as natural-person operator before company registration) and a real contact/privacy email address + postal contact address to replace `[PLACEHOLDERS]` on `/privacy-policy`, `/cookie-policy`, and `/legal-information`.
2. **Cloudflare KV Bindings & Secrets:**
   - Bind `PRELAUNCH_NOTIFY_KV` in `Al-Warda/wrangler.jsonc` to persist pre-launch notification emails (with automatic 180-day TTL fallback).
   - Bind `SESSION_REVOCATION_KV` and set `SESSION_SECRET`, `ENVIRONMENT="production"`, `DISABLE_EXTERNAL_TRANSLATE="true"`, and `DISABLE_EXTERNAL_AI="true"` (until Google Gemini DPA is signed).
3. **Optional Tracking IDs (Only When Ready to Run Ads):**
   - `VITE_META_PIXEL_ID` (Meta Pixel ID from Meta Events Manager — **do not invent**).
   - `VITE_GA4_MEASUREMENT_ID` (GA4 ID `G-...`, if used).
   - *CSP Note:* Once you enable `VITE_META_PIXEL_ID` or `VITE_GA4_MEASUREMENT_ID`, add `https://connect.facebook.net` / `https://www.googletagmanager.com` (and their `connect-src`/`img-src` endpoints) to `Content-Security-Policy` in `Al-Warda/server/worker.js` so the browser allows loading them *after* consent.
4. **Third-Party DPAs & Retention Schedule:** Confirm signed GDPR DPAs with Cloudflare, Nhost, Resend, Meta (for Instagram/Pixel), and Google (if using GA4/Gemini), and finalize exact retention periods in `/privacy-policy`.

---

## D. Remaining Legal Obligations (Separated by Stage)

### 1. Before Pre-Launch Data Collection & Instagram Ads
- Publish real operator contact details (natural person operating the pre-launch site + working privacy email) on `/privacy-policy`, `/cookie-policy`, and `/legal-information` (remove `[PLACEHOLDERS]` and `Awaiting business information` banners once reviewed by a lawyer).
- Confirm Meta Pixel / GA4 privacy disclosures and DPAs before turning on paid Instagram ads.
- Keep checkout/commercial ordering disabled or clearly blocked while the company is unregistered.

### 2. Before Accepting Real Customer Orders
- Register the legal entity (e.g., Bulgarian EOOD/OOD) and obtain EIK/UIC.
- Obtain Bulgarian accountant sign-off on VAT (Art. 96, **Art. 97a ЗДДС for foreign B2B services like Cloudflare/Nhost/Meta/Google**, Art. 99 ICA), **Ordinance N-18** NRA e-shop registration & fiscal receipts, and Packaging/EPR fees.
- Obtain lawyer-approved **Bulgarian + English** Terms, Privacy Policy, Cookie Policy, Returns/Withdrawal Policy (including KZP/ADR wording), and Shipping Policy.
- Complete Regulation (EC) No 1223/2009 cosmetics compliance verification (EU Responsible Person, INCI, Bulgarian labels, CPNP confirmation) and sign UN 1266 perfume courier contracts.

### 3. After Company Registration
- Replace natural-person pre-launch operator details with the registered company's official legal name, legal form, EIK, registered address, and VAT number (if registered).
- Apply database migration `001_order_idempotency.sql` in Nhost, lock down Hasura anonymous permissions, and complete payment provider KYB + signed webhook integration (if enabling card payments).

---

## E. Local Verification & Testing Results

- **Production build (`npm --prefix Al-Warda run build`):** Passed (`237` modules transformed, `dist/index.html` `97.67 kB` / `20.01 kB` gzip).
- **Automated tests (`node --use-system-ca --test Al-Warda/tests/*.test.js`):** **173 / 173 passed** (`0` failed, `0` skipped across 9 suites; `compliance.test.js` **17 / 17 passed**).
- **Consent & Pre-Launch Matrix Verified:**
  - First visit -> banner appears, 0 optional scripts load (`marketingActive: false`, `analyticsActive: false`).
  - Reject all -> optional scripts stay blocked.
  - Custom preferences (`analytics: true, marketing: false`) -> only GA4 loads; Meta Pixel stays blocked.
  - Accept all -> permitted scripts load; rapid duplicate `PageView`/`Lead` events deduplicated; PII stripped.
  - Withdraw consent -> `fbq("consent", "revoke")` called, `ga-disable-<id> = true`, future events blocked.
  - Pre-launch form & API -> invalid email (`400`), missing consent (`400`), valid launch-only signup (`201`, `isOrder: false`, `marketingNewsletterConsent: false`), unsubscribe (`200`, deleted from KV).
  - Legal routes (`/privacy-policy`, `/cookie-policy`, `/legal-information`, `/terms`, `/returns-refunds`, `/shipping`, `/contact`) all return `200 OK` with zero fabricated company details.
