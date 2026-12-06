# Al-Warda — Legal Compliance Audit (`LEGAL_COMPLIANCE_AUDIT.md`)

**Audit Date:** 6 December 2026  
**Target Markets:** Bulgaria (BG), Romania (RO), Greece (GR) *(Hungary disabled)*  
**Operator (Current Status):** Yegor Grebennykov (Егор Гребенников) — Individual, Bulgaria *(no Bulgarian commercial entity registered yet)*

---

## 1. Executive Summary & Separate Readiness Statuses

| Readiness Dimension | Status | Summary |
|---|---|---|
| **Technical Readiness** | **READY FOR OWNER REVIEW / STAGING** | Single authoritative config (`operatorConfig.js`), server-side PayPal Orders v2 & signed webhook verification, server-side price/destination/cosmetics compliance gates, cookie consent with policy-version invalidation, SSR HTML on all 7 legal routes, and security headers are implemented and tested. |
| **Legal Readiness** | **NOT READY (BLOCKED BY OWNER REGISTRATIONS)** | Commercial entity registration (EOOD recommended), EIK/BULSTAT, VAT registration (Art. 97a / ICA / voluntary full VAT for B2B German supplier), NRA Ordinance N-18 e-shop registration (Annex No. 33), EPR packaging registration, signed DPAs, and legal review of localized BG/RO/EL consumer texts are pending. |
| **Operational Readiness** | **NOT READY (BLOCKED BY SUPPLIER, COURIER & SKU CHECKS)** | AromaDeal (`Luxus Aroma GmbH`) requires a registered B2B entity and VIES-valid VAT ID; no written courier contract or UN 1266 Class 3 perfume shipping approval exists with Econt/Speedy; per-SKU EU Cosmetics Regulation (EC) No 1223/2009 verification and BG/RO/EL over-labelling are not yet completed. |

---

## 2. Official Legal Sources Relied Upon

1. **EU Cosmetics Regulation (EC) No 1223/2009** (Articles 4, 6, 7, 11, 13, 19) — Distributor verification, language requirements, Responsible Person, INCI, and traceability.
2. **EU Consumer Rights Directive 2011/83/EU** (Articles 6, 8, 9, 13, 14, 16(e)) & **Bulgarian Consumer Protection Act (ЗЗП / ZZP)** — Pre-contractual disclosures, "order with obligation to pay", 14-day withdrawal right, narrow hygiene exception for unsealed sealed cosmetics, and KZP enforcement.
3. **EU Sale of Goods Directive (EU) 2019/771** & **Bulgarian Consumer Protection / Digital Content & Goods Conformity Law** — Mandatory 2-year legal guarantee of conformity.
4. **E-Commerce Directive 2000/31/EC** & **Bulgarian Electronic Commerce Act (ЗЕТ)** — Mandatory operator/seller identification disclosures.
5. **General Data Protection Regulation (EU) 2016/679 (GDPR)** (Articles 5, 6, 12–22, 28, 32–34, 44–49) & **Bulgarian CPDP (КЗЛД)** — Lawful bases, processor disclosures, international transfers, retention, data-subject rights, and breach notification.
6. **ePrivacy Directive 2002/58/EC (Article 5(3))** & **Bulgarian Electronic Communications Act** — Opt-in consent for non-essential cookies/scripts.
7. **Bulgarian VAT Act (ЗДДС)** (General €51,130 calendar-year threshold in 2026 Euro regime; Art. 97a cross-border services; Art. 99 ICA goods €10,225 threshold; EU Union OSS €10,000 distance-sales threshold) & **Bulgarian NRA (НАП) Ordinance N-18** (Annex No. 33 e-shop registration, electronic sales receipts, and monthly audit file for PayPal/non-cash online payments).
8. **Bulgarian Accountancy Act (Закон за счетоводството, Article 12(1))** & **Council Regulation (EU) No 282/2011 (OSS)** — Mandatory 10-year retention of invoices, tax control documents, and OSS records from 1 January of the following year.
9. **Bulgarian Waste Management Act & EU Packaging and Packaging Waste Regulation (PPWR)** — MOEW / ExEA NWIS registration and PRO membership (Ecopack / Ecobulpack) from the first gram of packaging placed on the market.
10. **ADR (European Agreement concerning the International Carriage of Dangerous Goods by Road)** — Classification of alcohol-based perfumes as **UN 1266, Class 3 Flammable Liquids** and Limited Quantities (LQ) road-transport rules.

---

## 3. Audit Findings, Severity & Implemented Fixes

| ID | Area | Severity | Finding | Implemented Fix |
|---|---|---|---|---|
| **A-01** | Operator & Legal Config | **Critical** | `operatorConfig.js` and `LegalPage.jsx` contained raw bracketed placeholders (`[FULL LEGAL NAME]`, `[POSTAL ADDRESS]`, `[PHONE NUMBER]`) and duplicated seller blocks across multiple sections. | Consolidated all confirmed owner details (`Yegor Grebennykov / Егор Гребенников`, `alwardaperf@gmail.com`, `+359879485078`, `ВК „Ясен“, к.к. Слънчев бряг, 8240, Bulgaria`) into `Al-Warda/src/data/operatorConfig.js` without fabricating EIK/VAT or exposing EGN. Added `LAUNCH_STAGE` and `evaluateLaunchReadiness()`. |
| **A-02** | Payment Disclosure Mismatch | **Critical** | `LegalPage.jsx` Terms claimed *"Online card payment"* and *"Cash on delivery"*, contradicting the actual checkout which uses **PayPal Business** exclusively. | Updated `LegalPage.jsx` and `server/legalSsrHtml.js` to accurately disclose PayPal (`PayPal (Europe) S.à r.l. et Cie, S.C.A.`) as the sole integrated payment method and explicitly state that Cash on Delivery and standalone card gateways are not offered. |
| **A-03** | Destination Country Enforcement | **Critical** | `Checkout.jsx` defaulted to Italy (`IT`), and `blazoDelivery.js` + `server/worker.js` allowed orders to Hungary (`HU`) and arbitrary EU/international countries without verification. | Restricted allowed destinations in `operatorConfig.js`, `blazoDelivery.js`, `Checkout.jsx` (default `BG`), and server-side `worker.js` (`/api/orders` & `/api/payments/paypal/create-order`) to **BG, RO, GR** only. Hungary (`HU`) and unsupported countries are rejected with HTTP `400 UNSUPPORTED_DESTINATION_COUNTRY`. |
| **A-04** | Cosmetics Compliance Gate | **Critical** | `utils/cosmeticsCompliance.js` existed as a utility but was not enforced during server-side order creation in `server/worker.js`. | Wired `evaluateCosmeticsCompliance()` into `resolveAuthoritativeOrderStocks()` in `server/worker.js` so unverified SKUs are rejected (`400 PRODUCT_COMPLIANCE_NOT_VERIFIED`) in production and whenever `REQUIRE_COSMETICS_COMPLIANCE=true`. |
| **A-05** | Legal Page SSR Coverage | **High** | `server/legalSsrHtml.js` only rendered SSR HTML for 3 routes (`/privacy-policy`, `/cookie-policy`, `/legal-information`), leaving 4 legal routes without SSR content and still showing raw bracketed placeholders. | Extended `server/legalSsrHtml.js` to serve accurate, `OPERATOR_CONFIG`-backed SSR HTML for **all 7 legal routes** (`/terms`, `/privacy-policy`, `/cookie-policy`, `/returns-refunds`, `/shipping`, `/legal-information`, `/contact`). |
| **A-06** | Cookie Consent Policy Versioning | **High** | `src/utils/cookieConsent.js` accepted any stored consent record regardless of `COOKIE_CONSENT_VERSION`, failing to re-prompt users when the policy version changes. | Updated `normalizeConsent()` in `cookieConsent.js` to reject records whose `version !== COOKIE_CONSENT_VERSION` (`"1.1"`), re-triggering consent prompt and blocking optional scripts until renewed consent. |
| **A-07** | Privacy & Retention Placeholders | **High** | `PrivacyPolicyContent` contained unfinished bracketed placeholders (`[IDENTIFY THE ACTUAL FIELDS]`, `[AWAITING ACCOUNTANT CONFIRMATION UNDER BULGARIAN LAW]`, `[LIST ACTUAL TRANSFERS]`). | Replaced all placeholders with the verified application data inventory, actual providers (Cloudflare, Nhost `eu-central-1`, PayPal, Resend, PII-redacted Gemini, optional GA4/Meta), EU–U.S. transfer mechanisms, and statutory retention periods (10 years under Art. 12 Bulgarian Accountancy Act & OSS; 30 days pre-launch KV TTL). |
| **A-08** | Shipping Claims Without Contract | **High** | `ShippingContent` and `index.html` FAQ implied EU-wide delivery without disclosing that courier contracts and ADR perfume shipping approvals are pending. | Updated `LegalPage.jsx` (`/shipping`), `legalSsrHtml.js`, and `index.html` FAQ JSON-LD to accurately state initial target markets (BG, RO, GR) and note that Econt/Speedy contracts and UN 1266 Class 3 perfume shipping conditions are pending verification. |
| **A-09** | Launch Readiness Visibility | **Medium** | No machine-readable endpoint exposed technical vs. legal vs. operational readiness blockers. | Added `GET /api/store/readiness` in `server/worker.js` returning `evaluateLaunchReadiness(OPERATOR_CONFIG)` with exact blockers, supported countries (`BG`, `RO`, `GR`), and disabled countries (`HU`). |
| **A-10** | Stale Test Assertions | **Low** | `tests/compliance.test.js` and `tests/workerSeoAndSecurity.test.js` asserted pre-PayPal `payment=()` and `COOP: same-origin` headers. | Updated assertions to verify PayPal-scoped `Permissions-Policy` and `Cross-Origin-Opener-Policy: same-origin-allow-popups` while preserving strict `CSP`, `HSTS`, `X-Frame-Options: DENY`, and `frame-ancestors 'none'`. |
