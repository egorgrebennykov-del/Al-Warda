# Bulgaria Business Registration & Tax Plan (`BULGARIA_BUSINESS_REGISTRATION_PLAN.md`)

**Prepared for:** Yegor Grebennykov (Егор Гребенников)  
**Intended Activity:** Purchasing original perfumes wholesale from Germany (`Luxus Aroma GmbH` / `aromadeal.de`), storing inventory in Bulgaria, and selling B2C online to consumers in Bulgaria (BG), Romania (RO), and Greece (GR) via PayPal Business.  
**Date of Legal & Tax Verification:** 6 December 2026 *(reflecting 2026 Bulgarian Euro regime thresholds)*

> **Important:** This document is a practical compliance roadmap based on current Bulgarian NRA (НАП), Registry Agency, MOEW, and EU rules. Confirm final filings and VAT elections with a licensed Bulgarian accountant before submitting applications. **No registration applications have been submitted.**

---

## 1. Comparison of Bulgarian Legal Forms (ЕТ vs. ЕООД)

| Criterion | ЕООД (Single-Member LLC) — **RECOMMENDED** | ЕТ (Sole Trader) |
|---|---|---|
| **Personal Liability** | **Limited** to company assets (personal residence & assets protected). Critical for cosmetics/perfume retail (product liability, flammable goods, consumer/KZP claims). | **Unlimited personal liability** with all personal assets (including residence). High risk for cosmetics & cross-border e-commerce. |
| **Minimum Share Capital** | **€1** (deposited in a capital-raising bank account prior to filing). | None. |
| **Registry Agency State Fee** | **€28.12** (electronic via QES) / **€56.24** (paper) + ~€10–€15 notary specimen + bank account fee. | **€7.67** (electronic) / **€15.34** (paper). |
| **Income / Corporate Tax** | **10% flat corporate income tax** on net profit + **5% dividend tax** upon distribution (effective ~14.5% only when distributed; retained profit taxed at 10%). | **15% flat tax** on annual net profit regardless of whether profit is withdrawn. |
| **Social & Health Insurance** | Manager/owner registers as self-insured (or under management contract). Minimum insurable income (2026): **€620.20/month** (ceiling **€2,300/month**); combined self-insured rate ~27.8%–31.3% (~€172–€194/month baseline). | Same mandatory self-insured minimum (**€620.20/month**), PLUS annual final equalization (*изравняване*) up to the €2,300/month cap based on total annual profit — significantly more expensive as profit grows. |
| **Accounting & Annual Reporting** | Double-entry bookkeeping, annual financial statement (ГФО) published in the Commercial Register, annual corporate tax return (by 30 June). | Simpler bookkeeping below thresholds, but annual tax return & social security equalization still required. |
| **B2B Supplier & Courier Credibility** | Standard corporate entity accepted smoothly by German B2B wholesalers (`Luxus Aroma GmbH`), PayPal Business, and B2B ADR courier contracts (Econt/Speedy). | Accepted legally, but carries unlimited personal exposure and weaker commercial separation. |

### Practical Recommendation: **Register an ЕООД (Single-Member Limited Liability Company)**
**Why ЕООД is clearly superior for Al-Warda:**
1. **Asset protection:** Selling alcohol-based cosmetics across three EU countries carries product safety, customs/ADR transport, and consumer dispute risks. An ЕООД separates business liability from the owner's personal assets.
2. **Lower tax & social security burden:** 10% corporate tax + 5% dividend tax (with no annual social security equalization on dividends) outperforms ЕТ's 15% tax + profit-based social security equalization.
3. **Clean B2B supplier & PayPal alignment:** `aromadeal.de` (`Luxus Aroma GmbH`) sells strictly B2B and requires a registered business with a VIES-validated VAT ID; PayPal Business Live accounts must match the legal seller entity.

---

## 2. VAT Registration & Cross-Border EU Tax Rules (2026)

| VAT Mechanism | Legal Basis & 2026 Threshold | Relevance to Al-Warda |
|---|---|---|
| **General Mandatory VAT Registration** | **€51,130** taxable turnover within a **calendar year** (NRA / ЗДДС, converted from BGN 100,000). Filing deadline: within 7 days of crossing. Standard BG VAT rate: **20%**. | Mandatory once calendar-year turnover reaches €51,130. |
| **Art. 97a VAT Registration (Foreign Digital Services)** | **€0 threshold** (mandatory *at least 7 days before* receiving taxable foreign B2B services). | **LIKELY REQUIRED IMMEDIATELY** if Al-Warda uses paid foreign B2B digital services (e.g., Cloudflare paid plans, Nhost paid plans, EmailJS paid plans, Google/Meta Ads). Grants a `BG` VAT number for reverse-charge reporting (monthly VAT return required), without full input VAT credit. |
| **Art. 99 VAT Registration (Intra-Community Acquisitions — ICA)** | **€10,225** calendar-year threshold (converted from BGN 20,000) for buying goods from EU suppliers (e.g., Germany). Filing deadline: at least 7 days before the purchase that crosses the limit. | Purchasing perfume stock from `Luxus Aroma GmbH` (Germany) is an ICA. Crossing €10,225/year triggers mandatory Art. 99 registration. |
| **Voluntary Full VAT Registration (Art. 100 ЗДДС)** | Optional at any time (even €0 turnover). | **STRONGLY CONSIDER WITH ACCOUNTANT BEFORE FIRST AROMADEAL ORDER:** Because `aromadeal.de` requires a VIES-valid EU VAT ID for B2B tax-free intra-Community supplies (0% German VAT reverse charge), voluntary full VAT registration gives you a full `BG` VAT ID immediately, lets you buy net (0% DE VAT) from Germany, and lets you deduct input VAT on domestic expenses (couriers, packaging, accounting). Trade-off: you charge 20% VAT on B2C sales from day 1 and file monthly VAT returns. |
| **EU Union OSS (One-Stop Shop)** | **€10,000** EU-wide cumulative net threshold for cross-border B2C distance sales of goods (RO + GR combined). | Below €10,000/year in RO+GR sales: treat under BG VAT rules. Once RO+GR B2C sales exceed **€10,000/year** (or earlier if you opt in), register for **Union OSS** via NRA portal, charge destination-country VAT (Romania / Greece), file 1 quarterly OSS return, and retain transaction location proof for **10 years**. |

---

## 3. E-Shop, Payment & Packaging Registrations

### 3.1. NRA Ordinance N-18 (E-Shop Registration & PayPal Compliance)
- **Before the first live sale:** Submit **Annex No. 33 (Приложение № 33)** electronically via the Bulgarian NRA portal (using QES) to register the online store domain, hosting provider (Cloudflare), and payment method (PayPal).
- **Fiscal Receipt Exemption for PayPal:** Because Al-Warda accepts **only non-cash online payments via a licensed payment institution (PayPal)** and does **not** accept cash or non-postal-money-transfer CoD, Ordinance N-18 allows operating **without a physical fiscal cash register**, provided you:
  1. Issue a compliant electronic sales document/receipt containing a unique order/sale number to the customer for every paid order.
  2. Maintain auditable payment reconciliation logs (PayPal Order ID, Capture ID, settlement statements, refunds).
  3. Submit the **monthly standardized audit XML file** to the NRA by the statutory deadline.

### 3.2. Packaging & Extended Producer Responsibility (EPR)
- Under the **Bulgarian Waste Management Act** and **EU PPWR**, placing packaged goods (both product boxes/glass bottles imported from Germany and outbound cardboard shipping boxes/bubble wrap/tape) onto the Bulgarian market triggers EPR obligations from the **first gram** (no de minimis exemption).
- **Required before first commercial sales:**
  1. Register the ЕООД in the **ExEA National Waste Information System (NWIS / НИСО)**.
  2. Conclude a compliance contract with a licensed Bulgarian Producer Responsibility Organization (**Ecopack Bulgaria**, **Ecobulpack**, **Bulecopack**, or **Eco Partners**) and report packaging weights by material fraction (paper/cardboard, glass, plastic, metal).
- **Cross-border EPR note:** Monitor Romania and Greece packaging EPR rules if direct B2C shipments scale into RO/GR.

---

## 4. Phased Registration Timeline

### Phase A — Mandatory BEFORE First Supplier Order or First Sale
1. **Register ЕООД** with the Bulgarian Commercial Register (obtain **EIK / ЕИК**).
2. **Open a business bank account** in the ЕООД's name (and update PayPal Business Live to the ЕООД entity & business bank account).
3. **Obtain a Qualified Electronic Signature (QES / КЕП)** for the company manager.
4. **Engage a Bulgarian accountant** and decide between **Voluntary Full VAT (Art. 100)** vs. **Art. 97a / Art. 99** (note: verify with `aromadeal.de` whether they accept Art. 97a/99 VIES numbers or require full VAT).
5. **Register the e-shop with NRA** under Ordinance N-18 (Annex No. 33).
6. **Register for Packaging EPR** (ExEA NWIS + Ecopack/Ecobulpack contract).
7. **Register self-insured manager status** with NRA (declaration OKd-5) within 7 days of starting commercial activity.

### Phase B — Obligations Arising as Sales Grow
1. **Cross-border RO + GR B2C sales approaching €10,000/year:** Register for **EU Union OSS** via NRA portal and enable destination VAT rate calculation (RO / GR).
2. **Domestic + EU turnover approaching €51,130/calendar year** *(if not already voluntarily full-VAT registered)*: Submit mandatory full VAT registration within 7 days.
3. **Monthly ongoing filings:** Monthly VAT/VIES returns (by the 14th), monthly social security declarations & payments (by the 25th), Ordinance N-18 monthly XML audit file, and PRO packaging declarations.
4. **Annual filings:** Corporate tax return (by 30 June), Annual Financial Statement (ГФО) in the Commercial Register (by 30 September), and annual NWIS packaging report (by 31 March).
