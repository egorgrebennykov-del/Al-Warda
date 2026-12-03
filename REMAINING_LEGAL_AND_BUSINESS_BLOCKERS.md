# Al-Warda — Remaining Legal, Tax, Supplier & Business Blockers

Even after all local technical remediations are complete, **public commercial launch remains blocked** until the business owner, lawyer, accountant, suppliers, and payment provider resolve the following non-code items:

1. **Seller Legal Identity & Legal Page Approval (Owner + Bulgarian/EU Lawyer)**
   - Confirm `[FULL LEGAL NAME]`, `[LEGAL FORM]`, `[EIK, IF APPLICABLE]`, `[VAT NUMBER, IF APPLICABLE]`, `[REGISTERED ADDRESS]`, `[POSTAL ADDRESS]`, `[RETURN POSTAL ADDRESS]`, `[OFFICIAL CUSTOMER SERVICE EMAIL]`, `[PRIVACY CONTACT EMAIL]`, `[RETURNS EMAIL]`, `[PHONE NUMBER]`, `[CONFIRMED WORKING HOURS]`.
   - Update `Al-Warda/src/data/contactConfig.js` and all 7 pages in `Al-Warda/src/components/legal/LegalPage.jsx` + `Al-Warda/src/data/legalPagesData.js`.
   - Obtain legal counsel review (including Bulgarian-language versions if targeting Bulgarian consumers) before changing `publicationStatus` from `Awaiting business information` to `Approved for publication`.
2. **VAT & Cross-Border Tax Treatment (Accountant)**
   - Confirm Bulgarian VAT status, Art. 97a registration (for receiving cross-border EU services), €10,000 EU distance-sales threshold / OSS, or EU Cross-Border SME Scheme.
3. **Bulgarian Ordinance N-18 (Accountant + Courier)**
   - Confirm whether courier Cash on Delivery qualifies as a licensed **Postal Money Transfer (ППП)** or requires a fiscal device / СУПТО / NRA e-shop registration.
4. **Cosmetics Regulation (EC) No 1223/2009 (Suppliers + Owner)**
   - Obtain and verify EU Responsible Person, INCI ingredients, mandatory destination-language warnings, batch/PAO info, and supply-chain authenticity invoices from suppliers (Aromadeal / Qogita / others).
5. **Packaging & EPR — Regulation (EU) 2025/40 (Accountant + EPR Scheme)**
   - Confirm Bulgarian packaging recovery organization membership and destination-country EPR registrations prior to cross-border shipping.
6. **Payment Gateway (Payment Provider + Developer)**
   - Online card payments remain disabled. Integrate a licensed PCI-DSS payment gateway with server-side webhook verification before enabling card checkout.
7. **GDPR Governance & DPAs (Lawyer + Owner)**
   - Execute Data Processing Agreements and transfer assessments for Cloudflare, Nhost, Resend, Google (Gemini), and Blazo; adopt formal retention schedule and Art. 30 Record of Processing Activities (RoPA).
