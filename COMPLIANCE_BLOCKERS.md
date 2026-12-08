# Al-Warda — Compliance Blockers (Pre-Launch Checklist)

**Status:** NOT READY FOR PUBLIC COMMERCIAL LAUNCH until the blockers below are resolved and verified by the business owner, lawyer, accountant, and service providers.

---

## 1. Unresolved Seller Identity & Legal Placeholders (Owner + Lawyer)

Every legal page currently carries `Publication status: Awaiting business information` because the following mandatory facts are unconfirmed:
- `[FULL LEGAL NAME]` — Registered legal entity / sole trader name.
- `[LEGAL FORM]` — e.g., EOOD, OOD, ET (must match Bulgarian Commercial Register).
- `[EIK, IF APPLICABLE]` — Unified Identification Code (ЕИК).
- `[VAT NUMBER, IF APPLICABLE]` — Bulgarian VAT number (BG...) and VAT registration status.
- `[REGISTERED ADDRESS]` — Official registered office address.
- `[POSTAL ADDRESS]` / `[RETURN POSTAL ADDRESS]` / `[SELLER POSTAL ADDRESS]` — Confirmed correspondence & physical return address.
- `[OFFICIAL CUSTOMER SERVICE EMAIL]` / `[PRIVACY CONTACT EMAIL]` / `[RETURNS EMAIL]` — Confirmed official operational email(s).
- `[PHONE NUMBER, IF APPLICABLE]` — Confirmed customer support telephone.
- `[CONFIRMED WORKING HOURS]` — Confirmed customer support hours.
- `[DATE]` — Effective publication date after legal review.

---

## 2. Tax, VAT & Bulgarian Ordinance N-18 Blockers (Accountant + Courier)

- **VAT registration & cross-border treatment**: Confirm whether the seller is VAT-registered in Bulgaria, subject to Art. 97a VAT registration (for receiving cross-border EU services such as Cloudflare/Nhost/EmailJS/Google), approaching the €10,000 EU distance-sales threshold (OSS), or eligible for the EU Cross-Border SME Scheme.
- **Ordinance N-18 (Наредба Н-18)**:
  - Confirm with a Bulgarian accountant and courier (e.g., Blazo / Speedy / Econt) whether cash-on-delivery payments qualify as **Postal Money Transfer (Пощенски паричен превод — ППП)** under a licensed postal operator agreement, or require a fiscal device (касов апарат) / СУПТО / NRA e-shop registration.
  - Confirm fiscal receipt / electronic receipt issuance workflow for card payments (once a card gateway is integrated), COD, refunds, and cancellations.

---

## 3. Payment Gateway Blocker (Payment Provider + Developer)

- **No verified online card payment gateway is integrated yet.**
- Online card payments are intentionally disabled in checkout and unverified card logos were removed from the footer.
- Before enabling online card payments: integrate a licensed PCI-DSS payment provider (e.g., Stripe, Borica, myPOS), implement server-side webhook signature verification, idempotency, failure/cancellation handling, and update Terms/Privacy Policy with the actual provider name.

---

## 4. Cosmetics Compliance Blockers — Regulation (EC) No 1223/2009 (Supplier + Owner)

- Product records in `stocks.info` do not yet contain verified per-product fields for:
  - Manufacturer & EU Responsible Person name/address
  - Full INCI ingredients list & allergens
  - Mandatory warnings & usage instructions in destination-country languages (e.g., Bulgarian for Bulgaria)
  - Batch number & PAO / expiry date
  - Supplier invoices / proof of authenticity & supply-chain documentation
  - Label photographs
- Must be verified with suppliers (Aromadeal / Qogita / others) before commercial sale.

---

## 5. Packaging & EPR Blockers — Regulation (EU) 2025/40 (Accountant + EPR Scheme)

- Confirm Bulgarian packaging recovery organization membership / reporting obligations for shipping and product packaging placed on the Bulgarian market.
- Confirm destination-country EPR registrations (e.g., LUCID in Germany, CITEO in France, etc.) before shipping cross-border into other EU states.
- Review Regulation (EU) 2025/40 (PPWR) obligations generally applicable from 12 August 2026.

---

## 6. GDPR Governance & Technical Security Blockers (Lawyer + Developer)

- **Data Processing Agreements (DPAs) & International Transfers**: Execute DPAs and verify GDPR transfer mechanisms (SCCs / EU-US DPF) for Cloudflare (Workers/CDN), Nhost/Hasura (EU-Central-1), EmailJS (email), Google (Fonts, Gemini AI Sommelier, Translate), and Blazo (delivery).
- **Documented Retention Schedule & RoPA**: Establish formal retention periods (e.g., Bulgarian Accounting Act statutory retention for invoices/orders vs. inactive accounts and support chats) and internal Record of Processing Activities (Art. 30 GDPR).
- **Proxy Row-Level Authorization**: `/api/rest/v1/*` in `hasuraProxy.js` / `worker.js` should be tightened to require verified HMAC-signed `alwarda_session` cookies and enforce per-user `user_id` scoping on `orders_in_progress`, `cart`, `user`, and `inquiries`, plus admin-role enforcement on `coupons`, `announcements`, and `stocks` mutations.
- **Database Cleanup**: Delete/deactivate any live `TEST` 100% discount coupon rows, public test accounts, and the `testPromo` announcement banner in the production database prior to launch.
- **CSP & Rate Limiting**: Enforce `Content-Security-Policy` (currently Report-Only) and configure Cloudflare Rate Limiting on `/api/auth/login`, `/api/gdpr/*`, and `/api/email/*`.
- **Marketing Unsubscribe Endpoint**: Before sending any promotional emails to opted-in users, implement a working one-click unsubscribe link and suppression list.
