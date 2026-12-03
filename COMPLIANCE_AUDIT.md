# Al-Warda — Compliance Audit Report

**Website:** https://al-warda.egor-grebennykov.workers.dev  
**Audit Date:** 2026-12-02  
**Scope:** EU GDPR, ePrivacy / Cookies, EU & Bulgarian Consumer Protection, Cosmetics Regulation (EC) No 1223/2009, VAT & Cross-Border Sales, Bulgarian Ordinance N-18, Packaging & EPR (Regulation (EU) 2025/40), Payment & Application Security.

---

## 1. Original Critical Security Issues Identified

| # | Severity | Finding | Location | Remediation Status |
|---|---|---|---|---|
| 1 | **Critical** | `password_hash` was exposed in `PUBLIC_COLUMNS.user` and fetched directly to the browser by `findByEmail()` for client-side bcrypt comparison. | `Al-Warda/server/hasuraProxy.js`, `Al-Warda/utils/auth.js` | **Fixed** — removed `password_hash` from `PUBLIC_COLUMNS.user` and `findByEmail`; moved login verification to server-side `POST /api/auth/login`. |
| 2 | **High** | Session cookies (`user`, `alwarda_theme`) lacked the `Secure` attribute on HTTPS and lacked an `HttpOnly` server session cookie. | `Al-Warda/utils/cookies.js`, `Al-Warda/utils/auth.js` | **Fixed** — added `Secure` on HTTPS and introduced `HttpOnly; SameSite=Lax` `alwarda_session` cookie set/cleared by `/api/auth/login` and `/api/auth/logout`. |
| 3 | **High** | Public 100% discount `TEST` coupon could be redeemed by unprivileged public users. | `Al-Warda/utils/coupons.js`, `Al-Warda/utils/announcements.js` | **Partially Fixed / Blocker** — client/shared validation now restricts `TEST` and `>=100%` coupons to privileged accounts only; live database coupon/announcement rows must also be deactivated before launch. |
| 4 | **High** | Direct `/api/rest/v1/*` PostgREST-to-Hasura proxy routes do not yet enforce signed per-user row-level authorization on `orders_in_progress`, `user`, `coupons`, or `inquiries`. | `Al-Warda/server/hasuraProxy.js`, `Al-Warda/server/worker.js` | **Open Blocker** — requires signed HMAC session enforcement across all mutating and PII-returning `/api/rest/v1/*` tables before production launch (see `COMPLIANCE_BLOCKERS.md`). |
| 5 | **High** | Checkout previously displayed `VISA / Mastercard / Apple Pay / Google Pay` footer badges and marked orders as successfully paid on a frontend button click without any verified payment gateway. | `Al-Warda/src/components/checkout/Checkout.jsx`, `Footer.jsx` | **Fixed** — removed unverified card badges, limited checkout to Cash on Delivery, enforced `payment_pending` status, added idempotency key, and replaced confirmation copy with exact Section 4.10 wording. |
| 6 | **Medium** | `Content-Security-Policy` is currently configured as `Content-Security-Policy-Report-Only` and includes `'unsafe-inline'`. | `Al-Warda/server/worker.js` | **Open Blocker** — review and transition to enforced CSP before launch. |
| 7 | **Medium** | No rate limiting on `/api/auth/login`, `/api/gdpr/request`, or `/api/email/send`. | `Al-Warda/server/worker.js` | **Open Blocker** — configure Cloudflare WAF / Rate Limiting rules before launch. |

---

## 2. Original Legal & Consumer Protection Gaps

- **Missing legal pages**: `/terms`, `/privacy-policy`, `/cookie-policy`, `/returns-refunds` (+ Model Withdrawal Form), `/shipping`, `/legal-information`, and `/contact` did not exist.
- **Missing cookie consent management**: No initial consent banner, no preference modal, no footer `"Cookie Settings"` link, no consent version/timestamp recording, and no script-gating utility.
- **Missing separate checkout consents**: No unchecked Terms acceptance checkbox, no Privacy Policy informational notice, no optional Marketing consent checkbox, and no `"Order with obligation to pay"` final button label.
- **Missing GDPR data rights workflow**: No `Personal Data Request` form or account deletion workflow with statutory record retention notice in Profile.
- **Unconfirmed seller identity & operational facts**: Legal seller name, legal form, EIK, VAT status/number, registered address, return address, official customer service email/phone, working hours, payment gateway, and accounting/N-18 setup remain unconfirmed (documented in `COMPLIANCE_BLOCKERS.md`).

---

## 3. Cosmetics, VAT, Ordinance N-18 & Packaging/EPR Audit Summary

- **Cosmetics (Regulation (EC) No 1223/2009)**: Product database rows (`stocks.info`) do not yet store structured fields for EU Responsible Person, full INCI ingredients, warnings, batch number, PAO/expiry, proof of purchase, or label photographs. Must be populated from verified supplier documentation before sale.
- **VAT & Cross-Border Sales**: Seller VAT status (non-registered vs. Bulgarian VAT / Art. 97a / OSS / EU SME scheme) is unconfirmed. Prices do not yet apply jurisdiction-specific VAT logic.
- **Bulgarian Ordinance N-18**: Order records now store distinct `paymentMethod` (`cash_on_delivery`, `card_payment`, `postal_money_transfer`) and `paymentStatus` (`payment_pending`, `payment_received`, `refund`, `cancellation`), but legal qualification of courier COD vs. postal money transfer (ППП) and NRA/SUPTO reporting must be confirmed with a Bulgarian accountant and courier.
- **Packaging & EPR (Regulation (EU) 2025/40)**: No Bulgarian packaging recovery organization membership or destination-country EPR registrations are confirmed.
