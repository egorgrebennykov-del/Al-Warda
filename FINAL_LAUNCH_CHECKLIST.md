# Al-Warda — Final Launch Go / No-Go Checklist

**Date:** 2026-12-02  
**Current Verdict:** **`CONDITIONALLY READY — SPECIFIC BLOCKERS REMAIN.`**

---

## Category A — Implemented and Locally Verified (Done)

- [x] Server-side `POST /api/auth/login` with HMAC-SHA256 `HttpOnly; Secure; SameSite=Lax` cookie (`alwarda_session`).
- [x] `GET /api/auth/me` session hydration (JS-accessible `user` cookie removed; `password_hash` never exposed).
- [x] Persistent Cloudflare KV session revocation (`SESSION_REVOCATION_KV`) with production fail-closed enforcement.
- [x] Strict `/api/rest/v1/*` RBAC & ownership enforcement + global `/api/admin/*` admin gate.
- [x] Exclusive server-side `POST /api/orders` checkout (DB price/stock recomputation, immutable `priceSnapshot`, DB-backed scoped idempotency, `paymentStatus: "payment_pending"`, legacy REST order creation blocked `403`, unintegrated `card_payment` rejected `400`).
- [x] Checkout legal controls (separate unchecked Terms checkbox, informational Privacy notice, optional Marketing checkbox, `"Order with obligation to pay"` button).
- [x] Opt-in Cookie Consent banner & footer `"Cookie Settings"` re-opener; optional categories off by default.
- [x] Server-side PII redaction before Gemini + `DISABLE_EXTERNAL_AI` kill switch; unofficial Google Translate disabled in prod; external Google Fonts removed; TLS verification enforced.
- [x] Enforced CSP, HSTS (`max-age=31536000; includeSubDomains`), `Permissions-Policy`, strict CORS allowlist.
- [x] GDPR `/api/gdpr/request` and `/api/gdpr/delete-account` endpoints (preserving statutory order records).
- [x] Cosmetics Reg. (EC) 1223/2009 `NOT VERIFIED` publication gate ([cosmeticsCompliance.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/utils/cosmeticsCompliance.js)).
- [x] Production build passes (`npm --prefix Al-Warda run build`) and automated tests pass (**170 / 170**, 0 failed, 0 skipped).

---

## Category B — Requires Production Administrator Action (Blocking Launch)

- [ ] Provision `SESSION_REVOCATION_KV` in Cloudflare and bind its ID in `Al-Warda/wrangler.jsonc`.
- [ ] Set production secrets (`SESSION_SECRET`, `NHOST_GRAPHQL_URL`, `NHOST_ADMIN_SECRET`, optional `EMAILJS_PRIVATE_KEY` and `GEMINI_API_KEY`), EmailJS variables (`VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID`, `VITE_EMAILJS_PUBLIC_KEY`), and env vars (`ENVIRONMENT="production"`, `DISABLE_EXTERNAL_TRANSLATE="true"`, `DISABLE_EXTERNAL_AI="true"` until Google DPA signed).
- [ ] Configure Cloudflare WAF rate-limiting rules (login, registration, orders, GDPR, inquiries, admin) and verify log redaction.
- [ ] Take Nhost PostgreSQL backup, apply [001_order_idempotency.sql](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/migrations/001_order_idempotency.sql), reload Hasura metadata, and run post-migration verification queries.
- [ ] Audit Nhost/Hasura Console permissions to verify `public`/`anonymous` direct GraphQL access to `user`, `orders_in_progress`, `cart`, `inquiries`, and `coupons` is completely disabled (`NOT VERIFIED` locally).
- [x] Legacy Supabase removed from `Al-Warda/wrangler.jsonc` and `/privacy-policy` (owner confirmed Nhost only).

---

## Category C — Requires Lawyer or Accountant Approval (Blocking Launch)

- [ ] **Owner / Lawyer:** Confirm registered Bulgarian legal entity (EIK, address, email, phone, VAT status) and replace all `[INSERT ...]` placeholders across all 7 legal pages; remove `Awaiting business information` banners.
- [ ] **Lawyer:** Approve **Bulgarian + English** legal pages, checkout disclosures, Model Withdrawal Form, sealed-perfume hygiene exception wording, and KZP/ADR dispute resolution text (removing discontinued EU ODR link).
- [ ] **Accountant:** Sign off on Bulgarian VAT (Art. 96, **Art. 97a for foreign B2B cloud/AI services**, Art. 99 ICA from Germany) and future EU €10,000 OSS / SME VAT scheme.
- [ ] **Accountant:** Sign off on **Ordinance N-18** NRA e-shop registration (Annex 33) and fiscal receipt rules for Bank Transfer, COD-ППП, and future VPOS card payments.
- [ ] **Accountant / Lawyer:** Confirm Bulgarian Packaging & EPR compliance (recovery organization or PUDOOS fees).
- [ ] **Lawyer / Owner:** Approve [CUSTOMER_DATA_PROCESSING_MAP.md](file:///c:/Users/testuser/Desktop/Al-Warda/CUSTOMER_DATA_PROCESSING_MAP.md) retention periods and execute DPAs with Cloudflare, Nhost, EmailJS, Google (or disable AI), and couriers.

---

## Category D — Requires Supplier or Courier Confirmation (Blocking Launch)

- [ ] **Supplier (Aromadeal):** Obtain written EU entity/VAT details, authenticity & EEA exhaustion confirmation, EU Responsible Person contact info, and CPNP compliance confirmation for every launch SKU.
- [ ] **Owner / Fulfillment:** Physically inspect launch SKUs, apply Bulgarian supplementary labels where required, archive label photos & wholesale invoices, and mark verified SKUs in `info.cosmeticsCompliance`.
- [ ] **Couriers (Econt / Speedy / Blazo):** Obtain signed contracts permitting **UN 1266 / Class 3 flammable liquid perfumes** (ADR Limited Quantities), confirm locker rules, and sign ППП annex if COD is enabled.
- [ ] **Owner:** Confirm actual stock location (BG vs. DE) matches advertised `1–2 business days` ETA.

---

## Category E — Not Implemented and Blocking Launch

- [ ] Disable non-EU `intl_courier` (`DHL Express`, €9.90) in [blazoDelivery.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/utils/blazoDelivery.js) and update shipping rates to match signed BG courier contracts.
- [ ] Enable `requireCosmeticsVerified: true` publication gate for commercial launch SKUs once Reg. 1223/2009 verification records are populated.
- [ ] *(Only if offering online card payments at launch)* Implement PCI-compliant payment provider integration (`POST /api/payments/create-session`, signed `POST /api/payments/webhook`, duplicate webhook idempotency, strict payment state machine).

---

## Category F — Optional Improvements (Can Be Postponed Post-Launch)

- [ ] Self-host licensed `.woff2` `Cinzel` / `Montserrat` fonts under `public/assets/fonts/`.
- [ ] Integrate automated courier API waybill generation, live office/locker picker, and tracking webhooks.
- [ ] Add automated scheduled GDPR purge job for old guest inquiries.
- [ ] Prepare EU cross-border rollout (`RO`, `GR`, `HU`, wider EU) with OSS/SME VAT, road-only ADR shipping tariffs, and national PPWR/EPR registrations.
