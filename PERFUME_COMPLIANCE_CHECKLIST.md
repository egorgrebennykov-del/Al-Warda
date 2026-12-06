# EU Cosmetics & Perfume Compliance Checklist (`PERFUME_COMPLIANCE_CHECKLIST.md`)

**Regulatory Framework:** Regulation (EC) No 1223/2009 on Cosmetic Products  
**Target Markets:** Bulgaria (BG), Romania (RO), Greece (GR)  
**Last Updated:** 6 December 2026

---

## 1. Al-Warda's Legal Role: Distributor vs. Importer / Responsible Person

Under **Regulation (EC) No 1223/2009**:
- **If products are purchased from `Luxus Aroma GmbH` (`aromadeal.de`, Germany) and were ALREADY lawfully placed on the EU market** with a named **EU Responsible Person (RP)** and valid **CPNP notification**:
  - Al-Warda acts as a **Distributor (Article 6)**.
  - **Al-Warda does NOT have to personally create a Product Information File (PIF), commission a Cosmetic Product Safety Report (CPSR), or submit a new CPNP notification.**
  - Under **Article 6(3)**, translating mandatory label information (e.g., applying a compliant Bulgarian, Romanian, or Greek sticker) does **not** turn Al-Warda into the Responsible Person, provided the translation is accurate and does not affect compliance.
- **CRITICAL WARNING — When Al-Warda WOULD Become the Responsible Person (Article 4 & Article 6(4)):**
  - If a SKU purchased from a wholesaler was **never** lawfully placed on the EU market (e.g., grey-market/parallel non-EU stock lacking an EU Responsible Person or CPNP notification), OR if Al-Warda sells a product under its own name/trademark or modifies/decants it, Al-Warda legally becomes the **Responsible Person / Importer** and would be personally liable for creating a PIF, CPSR, and CPNP notification.
  - **Rule:** **Never purchase or list any SKU unless the supplier confirms in writing that it is already lawfully placed on the EU market with a named EU Responsible Person and CPNP notification.**

---

## 2. Mandatory Distributor Verification Obligations (Article 6 Reg. 1223/2009)

Before making **any** perfume SKU available for commercial purchase in BG, RO, or GR, Al-Warda MUST verify:

### A. On-Label / Consumer-Facing Requirements (Article 19)
1. **EU Responsible Person Name & Address** printed on the container and outer packaging.
2. **Country of Origin** (mandatory for products imported into the EU, e.g., UAE / France).
3. **Nominal Content** (weight or volume, e.g., `100 ml` / `3.4 fl. oz.`).
4. **Durability / PAO:** Date of minimum durability (if <= 30 months) OR **Period After Opening (PAO)** open-jar symbol (e.g., `36M`) for products with > 30 months durability.
5. **Particular Precautions / Warnings** (e.g., *"Flammable. Keep away from heat, sparks, open flames. Avoid spraying in eyes."*).
6. **Batch Number** (or reference for identifying the cosmetic product).
7. **Product Function** (unless clear from presentation).
8. **INCI Ingredient List** (prefixed with `"Ingredients"`, listing fragrance allergens above statutory thresholds in standard INCI nomenclature).

### B. Destination-Country Language Requirements (Article 6(3) & National Law)
While INCI ingredient names remain in uniform Latin/English INCI nomenclature, the following elements **MUST** appear in the official language of the destination market (via original packaging or a securely affixed, accurate secondary over-sticker):
- **Bulgaria:** **Bulgarian (Cyrillic)** — function, precautions/flammability warnings, PAO/durability text, leaflets.
- **Romania:** **Romanian** — function, precautions/flammability warnings, PAO/durability text, leaflets.
- **Greece:** **Greek** — function, precautions/flammability warnings, PAO/durability text, leaflets.

### C. Storage, Transport & Traceability (Article 6(4) & Article 7)
- Store perfumes in a dry, cool area away from direct sunlight and ignition sources so compliance/stability is not jeopardized.
- Maintain **3-year supply-chain traceability records** (supplier invoices identifying every SKU and batch received from `Luxus Aroma GmbH`).

---

## 3. Per-SKU Supplier & Product Documentation Checklist

Complete and archive the following for **every single SKU** before setting `info.cosmeticsCompliance.verified = true`:

- [ ] Commercial invoice / proof of purchase from `Luxus Aroma GmbH` (or verified EU distributor) showing SKU, EAN/GTIN, and quantity.
- [ ] Written supplier confirmation that the SKU is authentic, lawfully placed on the EU market, and has an active EU Responsible Person & CPNP notification.
- [ ] Clear photographs of the actual physical outer box and bottle showing:
  - [ ] EU Responsible Person name and EU address
  - [ ] Full INCI ingredient list
  - [ ] Batch code
  - [ ] Nominal volume (`ml`)
  - [ ] PAO symbol (e.g., `36M`) or expiry date
  - [ ] Country of origin
  - [ ] Flammability / safety warnings
- [ ] Verified local-language compliance sticker prepared for **Bulgarian** (for BG orders), **Romanian** (for RO orders), and **Greek** (for GR orders) if not already printed on the factory box.
- [ ] Human compliance sign-off recorded in database (`verified: true`, `verifiedBy`, `verifiedAt`).

---

## 4. Implemented Technical Product-Compliance Gate

- **Model (`Al-Warda/utils/cosmeticsCompliance.js`):** Evaluates every product against all 7 mandatory label fields (`inciIngredients`, `responsiblePersonName`, `responsiblePersonAddress`, `countryOfOrigin`, `batchNumber`, `paoOrExpiry`, `warnings`), all 4 business traceability fields (`manufacturerName`, `supplierName`, `proofOfPurchaseRef`, `labelPhotoUrls`), and explicit human sign-off (`verified === true && verifiedBy`). Incomplete products **always default to `NOT VERIFIED`**.
- **Server-Side Checkout Enforcement (`Al-Warda/server/worker.js`):** `resolveAuthoritativeOrderStocks()` enforces `evaluateCosmeticsCompliance()` in production (`ENVIRONMENT === "production"`) and whenever `REQUIRE_COSMETICS_COMPLIANCE=true`, rejecting any `NOT VERIFIED` SKU with HTTP `400 PRODUCT_COMPLIANCE_NOT_VERIFIED` before order creation or PayPal payment capture.
