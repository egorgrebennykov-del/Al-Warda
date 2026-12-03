# Al-Warda — Legal Text Requirements & Publication Status

All legal pages are implemented using the **exact supplied draft wording** from Section 4 of the compliance specification without alteration, omission, or invented claims.

---

## Publication Status Registry

| Page | Route | Version | Publication Status | Unresolved Placeholders |
|---|---|---|---|---|
| Terms and Conditions | `/terms` | 1.0 | **Awaiting business information** | `[DATE]`, `[FULL LEGAL NAME]`, `[LEGAL FORM]`, `[EIK, IF APPLICABLE]`, `[VAT NUMBER, IF APPLICABLE]`, `[REGISTERED ADDRESS]`, `[OFFICIAL CUSTOMER SERVICE EMAIL]`, `[PHONE NUMBER, IF APPLICABLE]`, `[POSTAL ADDRESS]` |
| Privacy Policy | `/privacy-policy` | 1.0 | **Awaiting business information** | `[DATE]`, `[FULL LEGAL NAME]`, `[LEGAL FORM]`, `[EIK, IF APPLICABLE]`, `[REGISTERED ADDRESS]`, `[PRIVACY CONTACT EMAIL]`, `[POSTAL ADDRESS]` |
| Cookie Policy | `/cookie-policy` | 1.0 | **Awaiting business information** | `[DATE]`, `[PRIVACY CONTACT EMAIL]` |
| Returns and Refunds (+ Model Withdrawal Form) | `/returns-refunds` | 1.0 | **Awaiting business information** | `[DATE]`, `[RETURNS EMAIL]`, `[RETURN POSTAL ADDRESS]`, `[FULL LEGAL SELLER NAME]`, `[SELLER POSTAL ADDRESS]` |
| Shipping and Delivery | `/shipping` | 1.0 | **Awaiting business information** | `[DATE]`, `[CUSTOMER SERVICE EMAIL]`, `[PHONE NUMBER, IF AVAILABLE]` |
| Legal Information | `/legal-information` | 1.0 | **Awaiting business information** | `[FULL LEGAL NAME]`, `[LEGAL FORM]`, `[EIK, IF APPLICABLE]`, `[VAT NUMBER, IF APPLICABLE]`, `[REGISTERED ADDRESS]`, `[POSTAL ADDRESS]`, `[EMAIL]`, `[PHONE]` |
| Contact Al-Warda | `/contact` | 1.0 | **Awaiting business information** | `[OFFICIAL CUSTOMER SERVICE EMAIL]`, `[PHONE NUMBER, IF AVAILABLE]`, `[POSTAL ADDRESS]`, `[CONFIRMED WORKING HOURS]` |

---

## Approval Workflow Before Final Publication

1. **Draft** — Exact supplied legal text implemented in `Al-Warda/src/components/legal/LegalPage.jsx`.
2. **Awaiting business information** *(current status)* — Seller entity registration, EIK, VAT status, addresses, contact details, payment provider, courier, and retention schedule must be confirmed.
3. **Awaiting legal review** — Qualified Bulgarian/EU counsel reviews completed texts (including Bulgarian-language versions if targeting Bulgarian consumers).
4. **Approved for publication** — Only after steps 2 and 3 are signed off may `publicationStatus` in `Al-Warda/src/data/legalPagesData.js` be updated to `Approved for publication` and the draft status banner removed.
