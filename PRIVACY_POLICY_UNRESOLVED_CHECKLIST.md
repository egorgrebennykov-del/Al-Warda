# Al-Warda — Unresolved Legal & Privacy Policy Checklist

**Date:** 2026-12-03  
**Purpose:** Lists every remaining placeholder and legal decision across `/privacy-policy`, `/cookie-policy`, `/legal-information`, `/terms`, and the Footer that **cannot** be inferred from code and requires the operator's real details or Bulgarian legal counsel approval before commercial/advertising publication.

---

## 1. Personal / Operator Information Required From You (`Al-Warda/src/data/operatorConfig.js`)

| Field in `operatorConfig.js` | Current Placeholder | Required Before Pre-Launch Ads? |
|---|---|---|
| `legalName` | `[FULL LEGAL NAME OF OPERATOR]` | **YES** (GDPR Art. 13(1)(a) controller identity) |
| `postalAddress` | `[FULL POSTAL ADDRESS: STREET, NUMBER, POSTCODE, CITY, COUNTRY]` | **YES** (GDPR Art. 13(1)(a) / E-Commerce Dir. Art. 5) |
| `contactEmail` | `[OFFICIAL CONTACT EMAIL]` | **YES** (GDPR Art. 13(1)(a) / E-Commerce Dir. Art. 5) |
| `privacyEmail` | `[PRIVACY CONTACT EMAIL]` | **YES** (can match `contactEmail`) |
| `phone` | `[TELEPHONE NUMBER, IF PROVIDED]` | Optional during pre-launch (remove or fill) |
| `workingHours` | `[CONFIRMED WORKING HOURS]` | Optional during pre-launch (remove or fill) |

---

## 2. Privacy Policy Items Requiring Operator Confirmation & Bulgarian Legal Review

| Section in `/privacy-policy` | Remaining Unresolved Item | Why It Cannot Be Auto-Filled |
|---|---|---|
| **Section 5 (International Transfers)** | Exact EEA/US transfer safeguards for each active provider (Cloudflare, Nhost, EmailJS, optional Google Gemini/GA4, optional Meta Pixel) | Requires verifying executed DPAs & SCCs / EU-US DPF coverage with each vendor. |
| **Section 6 (Retention Table)** | Retention periods for future **Customer account data**, **Order & accounting records** (Bulgarian Accountancy Act 5–10 years), **Customer support messages**, **Security logs**, and **Consent records** | Only **Pre-launch notification emails** (`30 days after submission, or immediately upon unsubscribe`) is technically enforced in KV today; other periods require lawyer/accountant sign-off. |
| **Section 4 (Recipients)** | Payment provider & delivery/fulfilment provider names (once commercial sales start) | No payment provider or courier contract is active during pre-launch. |
| **Bulgarian Translation** | Approved Bulgarian-language version of Privacy Policy, Cookie Policy, and Legal Information | Requires Bulgarian legal counsel review if targeting Bulgarian consumers via Instagram ads. |

---

## 3. Cookie Policy & Legal Information Items

| Page | Remaining Unresolved Item | Action Required |
|---|---|---|
| `/cookie-policy` (Sec. 6) | Third-party cookies list (Meta Pixel / GA4) | Update ONLY if/when `VITE_META_PIXEL_ID` or `VITE_GA4_MEASUREMENT_ID` is configured; otherwise state none are active after verifying the deployed site. |
| `/legal-information` (Sec. 5 & 6) | Future checkout/tax disclosure & Accessibility Statement link | Confirm with Bulgarian lawyer/accountant prior to commercial launch. |
| `/terms`, `/returns-refunds`, `/shipping` | Commercial seller EIK, VAT number, return address, and commercial terms | Required **only** after company registration and before accepting real orders. |
