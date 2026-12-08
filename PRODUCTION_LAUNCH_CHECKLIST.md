# Production Launch Checklist (`PRODUCTION_LAUNCH_CHECKLIST.md`)

**Rule:** Never combine Technical, Legal, and Operational readiness into a single misleading "READY" status. Live public sales may begin **ONLY** when all three checklists are 100% green and `OPERATOR_CONFIG.launchStage` is explicitly updated to `"approved_for_production"`.

---

## 1. Technical Readiness — Current Status: **READY FOR OWNER REVIEW / STAGING**

- [x] Single authoritative config (`Al-Warda/src/data/operatorConfig.js`) with confirmed owner details and zero EGN / zero fabricated EIK or VAT.
- [x] All 7 legal routes return HTTP 200 with accurate SSR fallback HTML and mobile-responsive layouts.
- [x] PayPal Orders v2 server-side creation, server-side retail price computation, capture verification, signed webhook verification, and duplicate webhook protection implemented.
- [x] Destination country restriction enforced client- and server-side (`BG`, `RO`, `GR` allowed; `HU` and other countries blocked with `400 UNSUPPORTED_DESTINATION_COUNTRY`).
- [x] EU Cosmetics Regulation (EC) No 1223/2009 product compliance gate enforced server-side in production (`400 PRODUCT_COMPLIANCE_NOT_VERIFIED`).
- [x] Cookie consent blocks GA4/Meta Pixel before opt-in, supports withdraw/custom/reload, and invalidates stale consent on policy version updates.
- [x] Security headers (`HSTS`, `CSP`, `X-Frame-Options: DENY`, `COOP: same-origin-allow-popups`, PayPal-scoped `Permissions-Policy`) and `SESSION_REVOCATION_KV` fail-closed auth verified.
- [ ] **Owner Infrastructure Step:** Add `PAYPAL_LIVE_CLIENT_ID`, `PAYPAL_LIVE_CLIENT_SECRET`, and `PAYPAL_WEBHOOK_ID` secrets in Cloudflare Workers dashboard (and register production webhook URL `https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/webhook`).
- [ ] **Owner Email Step:** Configure the existing EmailJS service ID, universal template ID, and public key as Cloudflare Worker variables, then verify delivery using the protected email test endpoint.
- [ ] **Owner QA Step:** Run a clean incognito browser check on production to confirm zero pre-consent third-party trackers and verify live PayPal checkout end-to-end (after company/legal approvals).

---

## 2. Legal Readiness — Current Status: **NOT READY (BLOCKED)**

- [ ] **Bulgarian Entity Registration:** Register **ЕООД** (recommended) in the Bulgarian Commercial Register and obtain **EIK / ЕИК**.
- [ ] **VAT Registration:** Register for VAT with NRA (Art. 100 voluntary full VAT recommended for German B2B supplier, or Art. 97a/99 per accountant's advice) and verify `BG` VAT ID in EU VIES.
- [ ] **NRA Ordinance N-18 E-Shop Registration:** File **Annex No. 33 (Приложение № 33)** electronically with NRA (domain, Cloudflare hosting, PayPal payment method) and configure monthly XML audit file reporting + electronic sales receipts.
- [ ] **Packaging EPR Registration:** Register in ExEA NWIS and sign a PRO recovery contract (Ecopack / Ecobulpack / Bulecopack / Eco Partners).
- [ ] **DPAs Executed:** Verify and accept Data Processing Agreements with Cloudflare, Nhost, EmailJS, and Google (Gemini API).
- [ ] **Legal & Localized Text Review:** Have a qualified Bulgarian/EU e-commerce lawyer review the final Terms, Privacy Policy, Cookie Policy, Returns/Withdrawal Policy, and localized Bulgarian/Romanian/Greek consumer texts before marking pages `"Approved for publication"`.
- [ ] **Update `operatorConfig.js`:** Enter verified ЕООД name, EIK, VAT number, registered company seat, and confirmed working hours.

---

## 3. Operational Readiness — Current Status: **NOT READY (BLOCKED)**

- [ ] **AromaDeal B2B Account:** Convert/re-register AromaDeal (`Luxus Aroma GmbH`) account under the ЕООД + VIES-valid `BG` VAT ID; obtain written confirmation of EU market placement, EU Responsible Person, and CPNP notification per SKU.
- [ ] **Per-SKU Cosmetics Verification:** Inspect physical packaging of every SKU to be sold, photograph labels (RP, INCI, batch, PAO, country of origin, warnings), prepare compliant **Bulgarian, Romanian, and Greek** over-stickers where needed, and mark verified SKUs (`info.cosmeticsCompliance.verified = true`) in the database.
- [ ] **Courier Contracts & Perfume ADR Approval:** Sign written B2B courier contracts with **Econt** and/or **Speedy** explicitly authorizing road-only **UN 1266 Class 3** perfume shipments (Limited Quantities) for **BG, RO, and GR**, confirm exact tariffs/transit times, and update `blazoDelivery.js` + `operatorConfig.js` (`courierContractConfirmed: true`).
- [ ] **PayPal Business Live Entity Alignment:** Ensure the PayPal Business Live account is registered under the Bulgarian ЕООД and linked to the ЕООД business bank account.
- [ ] **Final Owner Launch Approval:** Set `launchStage: LAUNCH_STAGE.APPROVED_FOR_PRODUCTION` in `Al-Warda/src/data/operatorConfig.js` and deploy to production.
