# Al-Warda — Bulgaria & EU Legal, Tax & Consumer Requirements

**Verification Date:** 2026-12-02  
**Target Rollout:** Phase 1 — Bulgaria (`BG`); Phase 2 — European Union (`RO`, `GR`, `HU`, and other EU Member States)  
**Document Purpose:** Practical compliance checklist for the **Bulgarian accountant**, **Bulgarian/EU legal counsel**, and **Business Owner**. This document does **not** constitute legal or tax advice and does **not** invent seller details, VAT numbers, or approvals.

> [!IMPORTANT]
> Every item marked **Requires Lawyer / Accountant Approval** is a **pre-launch blocker** until formally signed off by a licensed Bulgarian accountant and/or lawyer.

---

## 1. Company Registration & Seller Identification (Bulgaria)

| Requirement | Legal Basis & Official Source | Status | Owner |
|---|---|---|---|
| Registered legal entity (e.g. EOOD / OOD / ET) with valid UIC (ЕИК) in the Bulgarian Commercial Register | Commercial Act (Търговски закон) & Electronic Commerce Act (ЗЕТ, Art. 4) — [Commercial Register (portal.registryagency.bg)](https://portal.registryagency.bg/) | **Requires Owner + Lawyer** | Business Owner / Lawyer |
| Publish complete legal seller identity on `/legal-information`, `/terms`, `/privacy-policy`, `/returns-refunds`, `/contact` (legal name, legal form, EIK, registered address, email, phone, VAT number if registered, supervisory authorities) | Directive 2000/31/EC (E-Commerce Directive, Art. 5) — [EUR-Lex 32000L0031](https://eur-lex.europa.eu/eli/dir/2000/31/oj); Bulgarian Electronic Commerce Act (ЗЕТ) | **Blocked — Placeholders remain** (pages carry `Awaiting business information` banner) | Business Owner / Lawyer |
| Domain & brand ownership confirmation (custom commercial domain recommended over `*.workers.dev` before commercial launch) | General commercial & consumer trust best practice | **Requires Owner** | Business Owner |

---

## 2. VAT, Cross-Border EU Tax & SME Schemes

| Requirement | Legal Basis & Official Source | Practical Check for Bulgarian Accountant | Status |
|---|---|---|---|
| **Bulgarian Mandatory VAT Registration** | Bulgarian VAT Act (ЗДДС, Art. 96) — [National Revenue Agency (nra.bg)](https://nra.bg/) | Confirm current statutory taxable-turnover threshold in BGN/EUR (post-2025/2026 amendments and eurozone transition rules) and whether voluntary registration is advisable given EU B2B supplier purchases (Aromadeal GmbH, Germany). | **Requires Accountant Approval** |
| **VAT Registration for Cross-Border B2B Services (Art. 97a ЗДДС)** | Bulgarian VAT Act (ЗДДС, Art. 97a) — [NRA (nra.bg)](https://nra.bg/) | **CRITICAL:** Using foreign B2B digital/cloud services (Cloudflare, Nhost, Google Gemini, EmailJS, EU ad platforms) triggers mandatory **Art. 97a** VAT registration **at least 7 days before** the first taxable service receipt/supply even if domestic turnover is below the Art. 96 threshold. | **Requires Accountant Approval** |
| **Intra-Community Acquisitions (ICA / ВОП) from Germany (Aromadeal)** | Bulgarian VAT Act (ЗДДС, Art. 99) & EU VAT Directive 2006/112/EC — [EUR-Lex 32006L0112](https://eur-lex.europa.eu/eli/dir/2006/112/oj) | Confirm whether wholesale purchases from Germany (`aromadeal.de`) exceed the statutory ICA threshold or require VAT registration to apply reverse-charge zero-rating. | **Requires Accountant Approval** |
| **EU €10,000 Distance-Sales Threshold & One-Stop Shop (OSS)** | Council Directive (EU) 2017/2455 & Council Implementing Regulation (EU) 2019/2026 — [European Commission VAT One-Stop Shop](https://vat-one-stop-shop.ec.europa.eu/) | Below €10,000 total annual B2C cross-border EU sales (if established only in BG), BG VAT rules apply. Once annual B2C EU distance sales exceed €10,000, VAT must be charged at the **destination Member State rate** via the **Union OSS** portal (registered via NRA) or local VAT registrations. | **Requires Accountant Approval** |
| **EU Cross-Border SME VAT Scheme (from 1 Jan 2025)** | Council Directive (EU) 2020/285 — [European Commission SME VAT Scheme](https://sme-vat-rules.ec.europa.eu/) | Confirm eligibility if operating below the €100,000 EU-wide annual turnover cap and each destination Member State's national exemption threshold, using the `EX` suffix registration via NRA. | **Requires Accountant Approval** |

---

## 3. Bulgarian E-Commerce Reporting, Fiscal Receipts & Ordinance N-18

| Requirement | Legal Basis & Official Source | Practical Check for Bulgarian Accountant | Status |
|---|---|---|---|
| **NRA E-Shop Registration (Annex No. 33 / Приложение № 33)** | Ordinance No. N-18 of 13.12.2006 (Наредба № Н-18), Art. 52м — [NRA E-Shops (nra.bg)](https://nra.bg/) | Determine whether Al-Warda must be declared in the NRA public register of e-shops **before** accepting the first paid order (depends on whether payments include non-exempt methods such as card/COD without ППП or bank-transfer-only). | **Requires Accountant Approval** |
| **Fiscal Receipts (Касов бон) vs. Exempt Payments** | Ordinance No. N-18 (Наредба № Н-18), Art. 3 | Confirm exact fiscal-receipt rules for each enabled payment method: (1) **Bank transfer (IBAN)** — generally exempt from fiscal printer receipt if paid strictly by bank transfer; (2) **Cash on Delivery via Postal Money Transfer (Пощенски паричен превод — ППП)** via licensed postal operator (e.g., Econt/Speedy) — confirm current ППП exemption & courier receipt wording; (3) **Online Card Payments (VPOS / Stripe / Borica / myPOS)** — confirm whether standard fiscal device or **Alternative Reporting (Annex 38 / Приложение № 38 — monthly XML audit file)** applies. | **Requires Accountant Approval** |
| **Invoicing, Accounting & 5–10 Year Retention** | Bulgarian Accountancy Act (Закон за счетоводството, Art. 12) | Ensure order records, credit notes, and payment reconciliations are retained for statutory tax/accounting periods (10 years for accounting registers/financial statements; 5–10 years for tax/audit documents). *Code status:* `/api/gdpr/delete-account` preserves order/accounting records while anonymizing account access (`IMPLEMENTED LOCALLY`). | **Accountant Confirmation Required** |

---

## 4. EU & Bulgarian Consumer Protection Rules

| Requirement | Legal Basis & Official Source | Implementation & Verification Status | Owner |
|---|---|---|---|
| **14-Day Right of Withdrawal & Model Withdrawal Form** | Directive 2011/83/EU (CRD, Arts. 9–16) — [EUR-Lex 32011L0083](https://eur-lex.europa.eu/eli/dir/2011/83/oj); Bulgarian Consumer Protection Act (ЗЗП, Arts. 50–56) — [KZP (kzp.bg)](https://kzp.bg/) | `/returns-refunds` includes the draft policy and downloadable/interactive Model Withdrawal Form (`IMPLEMENTED LOCALLY`). Sealed cosmetics/perfumes hygiene exception (Art. 16(e) CRD) must be reviewed by counsel for exact Bulgarian wording. | Lawyer |
| **2-Year Statutory Legal Guarantee of Conformity** | Directive (EU) 2019/771 (Sale of Goods Directive) — [EUR-Lex 32019L0771](https://eur-lex.europa.eu/eli/dir/2019/771/oj); Bulgarian Act on the Supply of Digital Content and Digital Services and Sale of Goods (ЗПЦСЦУПС) | Draft legal guarantee disclosures are included in `/terms` and `/returns-refunds`. Must be confirmed by Bulgarian lawyer. | Lawyer |
| **Mandatory Pre-Contractual Info & "Order with obligation to pay" Button** | Directive 2011/83/EU, Art. 6 & Art. 8(2) | Checkout displays itemized totals, shipping cost, separate unchecked Terms checkbox, informational Privacy Policy notice, optional Marketing checkbox, and explicit `"Order with obligation to pay"` button (`IMPLEMENTED LOCALLY`). | Lawyer |
| **Bulgarian-Language Mandatory Consumer Disclosures** | Bulgarian Consumer Protection Act (ЗЗП, Art. 4 & Art. 47) | **CRITICAL FOR BG LAUNCH:** All mandatory pre-contractual info, checkout consents, legal pages, and withdrawal forms presented to Bulgarian consumers must be available in **accurate, lawyer-approved Bulgarian** (not only English drafts). Currently `legalPagesData.js` contains the supplied English draft texts. | Lawyer + Developer |
| **Price Display & Promotional Price Reduction Rules (Omnibus Directive)** | Directive (EU) 2019/2161 (Omnibus Directive) — [EUR-Lex 32019L2161](https://eur-lex.europa.eu/eli/dir/2019/2161/oj); Bulgarian ЗЗП Art. 64 | Whenever a price reduction / strike-through discount is announced, the prior price must be the lowest price applied during the preceding **30 days**. Verify before enabling any promotional strikethrough pricing. | Business Owner / Lawyer |
| **ODR Platform Discontinuation Check** | Regulation (EU) 2024/3228 repealing Regulation (EU) No 524/2013 — [EUR-Lex 32024R3228](https://eur-lex.europa.eu/eli/reg/2024/3228/oj) | **NOTE:** The EU Online Dispute Resolution (ODR) platform was formally discontinued on **20 July 2025**. Lawyer must ensure final legal texts cite the competent **Bulgarian ADR bodies / Conciliation Commissions at KZP** (`kzp.bg`) rather than a defunct EU ODR link. | Lawyer |

---

## 5. Data Protection & ePrivacy (GDPR & Bulgarian PDPA)

| Requirement | Legal Basis & Official Source | Implementation & Verification Status | Owner |
|---|---|---|---|
| **GDPR Legal Bases, Transparency & Data Subject Rights (Arts. 12–22)** | Regulation (EU) 2016/679 (GDPR) — [EUR-Lex 32016R0679](https://eur-lex.europa.eu/eli/reg/2016/679/oj); Bulgarian PDPA (ЗЗЛД) — [CPDP (cpdp.bg)](https://www.cpdp.bg/) | Privacy Policy draft, `/api/gdpr/request`, `/api/gdpr/delete-account`, and `CUSTOMER_DATA_PROCESSING_MAP.md` prepared (`IMPLEMENTED LOCALLY`). Controller identity, DPO/privacy contact, retention schedules, and processor DPAs require lawyer sign-off. | Lawyer + Owner |
| **ePrivacy Cookie & Local Storage Consent** | Directive 2002/58/EC (ePrivacy Directive, Art. 5(3)) — [EUR-Lex 32002L0058](https://eur-lex.europa.eu/eli/dir/2002/58/oj); Bulgarian Electronic Communications Act (ЗЕС) | Opt-in cookie consent banner, `"Cookie Settings"` footer re-opener, optional categories disabled by default, Google Fonts removed, unofficial Google Translate disabled in production (`IMPLEMENTED LOCALLY`). | Lawyer |
| **Data Processing Agreements (DPAs) & International Transfers (Chapter V GDPR)** | GDPR Arts. 28 & 44–49 | Execute/confirm DPAs and EU Standard Contractual Clauses (SCCs) / EU-US DPF coverage with: **Cloudflare**, **Nhost** (`eu-central-1`), **EmailJS**, **Google (Gemini API — paid tier with no training, or disable via `DISABLE_EXTERNAL_AI=true`)**, and **Blazo / couriers**. | Business Owner / Lawyer |

---

## 6. Packaging, Extended Producer Responsibility (EPR) & Accessibility

| Requirement | Legal Basis & Official Source | Practical Check | Status |
|---|---|---|---|
| **Bulgarian Packaging & EPR Obligations (Опаковки и ПЕП)** | Bulgarian Waste Management Act (ЗУО) & Ordinance on Packaging and Packaging Waste (НОВА) — [MOEW (moew.government.bg)](https://www.moew.government.bg/) | Businesses placing packaged goods or shipping boxes/bubble-wrap onto the Bulgarian market must either join an authorized Packaging Recovery Organization (e.g., Ecobulpack, Ecopack, Bulecopack) or pay product fees to PUDOOS, and submit periodic packaging reports. | **Requires Accountant / Lawyer** |
| **EU Packaging and Packaging Waste Regulation (PPWR)** | Regulation (EU) 2025/40 — [EUR-Lex 32025R0040](https://eur-lex.europa.eu/eli/reg/2025/40/oj) | Applies across the EU from **12 August 2026** (empty-space limits on e-commerce parcels, recyclability, labeling, and EPR registration in each destination EU Member State — e.g., LUCID in Germany, national EPR registers in RO/GR/HU before cross-border expansion). | **Requires Lawyer / Owner (EU expansion)** |
| **EU Accessibility Act (EAA) — E-Commerce Services** | Directive (EU) 2019/882 — [EUR-Lex 32019L0882](https://eur-lex.europa.eu/eli/dir/2019/882/oj); Bulgarian transposition effective **28 June 2025** | Confirm whether Al-Warda qualifies for the **microenterprise exemption** (fewer than 10 employees AND annual turnover/balance sheet ≤ €2 million) for e-commerce services; regardless, WCAG 2.1 AA accessibility checks (keyboard nav, contrast, labels, ARIA) are recommended. | **Requires Lawyer Confirmation** |

---

## Summary of Legal & Tax Blockers Before First Commercial Sale

1. **Company registration & published seller identity** (replacing all `[INSERT ...]` placeholders across all 7 legal pages and removing `Awaiting business information` banners).
2. **Bulgarian accountant sign-off** on VAT (Art. 96 / Art. 97a / Art. 99 ЗДДС), Ordinance N-18 e-shop registration & fiscal receipts (COD/ППП, IBAN, and future VPOS), and packaging/EPR fees.
3. **Bulgarian lawyer sign-off** on finalized **Bulgarian + English** legal texts (Terms, Privacy Policy, Cookie Policy, Returns & Refunds, Shipping, Legal Info), processor DPAs, and ADR/KZP disclosures.
