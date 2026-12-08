# Owner Actions Required Before Launch (`OWNER_ACTIONS.md`)

This list contains **only** actions that legally or contractually require **Yegor Grebennykov's** personal identity, signature, government filing, bank/tax registration, or commercial approval. *(Never place your EGN in source code, Git, or public website fields.)*

---

## 1. Company, Tax & Regulatory Registrations (Bulgaria)

1. **Register a Bulgarian ЕООД** in the Commercial Register (obtain **EIK / ЕИК**), open a corporate bank account, and obtain a **Qualified Electronic Signature (QES / КЕП)**.
2. **Engage a Bulgarian accountant** and complete **NRA VAT registration** (confirm Voluntary Full VAT under Art. 100 vs. Art. 97a / Art. 99 for purchasing from Germany and paying foreign SaaS/hosting providers) and confirm your `BG` VAT ID appears as valid in **EU VIES**.
3. **Register as self-insured manager** (NRA declaration OKd-5) within 7 days of commencing commercial activity.
4. **Register the online store with NRA under Ordinance N-18 (Annex No. 33)** declaring domain `al-warda.egor-grebennykov.workers.dev` (or your final custom domain), Cloudflare hosting, and PayPal as the payment method; confirm monthly audit XML file workflow with your accountant.
5. **Register for Packaging EPR:** Register the ЕООД in **ExEA NWIS (НИСО)** and sign a packaging recovery contract with **Ecopack Bulgaria**, **Ecobulpack**, **Bulecopack**, or **Eco Partners**.

## 2. Supplier & Cosmetics Compliance (AromaDeal + Reg. 1223/2009)

6. **Register/convert your AromaDeal (`aromadeal.de` / Luxus Aroma GmbH) account** to your Bulgarian ЕООД with your VIES-valid `BG` VAT ID (do not place commercial wholesale orders under a personal account).
7. **Obtain written SKU compliance confirmation from `info@aromadeal.de`** before ordering: confirm dispatch warehouse country, authenticity/invoices, and that each SKU is already lawfully placed on the EU market with an **EU Responsible Person** and **CPNP notification**.
8. **Verify physical labels & prepare BG/RO/EL over-stickers** for every SKU you intend to sell (RP name/address, INCI, batch code, PAO/expiry, country of origin, flammability warnings in Bulgarian, Romanian, and Greek) and sign off each verified SKU in the Al-Warda admin/database.

## 3. Couriers & Payment / Infrastructure Accounts

9. **Sign B2B courier contracts with Econt and/or Speedy** under the ЕООД with **explicit written approval** for road-only perfume shipments (**UN 1266, Class 3 / Limited Quantities**) in **Bulgaria, Romania, and Greece**, plus verified tariffs, packaging rules, and return procedures. *(Confirm whether you actually want to use "GoBox" and provide its exact legal entity/URL if so; otherwise ignore it.)*
10. **Align PayPal Business Live with the ЕООД** (company legal entity & corporate bank account), configure the production webhook URL (`https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/webhook`), and add `PAYPAL_LIVE_CLIENT_ID`, `PAYPAL_LIVE_CLIENT_SECRET`, and `PAYPAL_WEBHOOK_ID` as secrets in Cloudflare Workers.
11. **Configure EmailJS** by setting the existing service ID, universal template ID, and public key as Cloudflare Worker variables, then verify delivery through the protected email test endpoint.
12. **Accept Data Processing Agreements (DPAs)** in the Cloudflare, Nhost, EmailJS, and Google (Gemini API) dashboards.

## 4. Final Legal Sign-Off & Go-Live Authorization

13. **Have a Bulgarian/EU lawyer review** the final legal pages and any Bulgarian, Romanian, and Greek legal translations before marking them `"Approved for publication"`.
14. **Provide the verified ЕООД details** (company name, EIK, VAT ID, registered seat, confirmed support hours, and verified courier tariffs) to update `Al-Warda/src/data/operatorConfig.js` and authorize production deployment (`LAUNCH_STAGE.APPROVED_FOR_PRODUCTION`).
