# Al-Warda — Shipping, Logistics & Dangerous Goods Readiness

**Verification Date:** 2026-12-02  
**Audited Code:** [Al-Warda/utils/blazoDelivery.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/utils/blazoDelivery.js), [Al-Warda/worker.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/worker.js), [Al-Warda/src/components/checkout/Checkout.jsx](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/src/components/checkout/Checkout.jsx)

---

## 1. Current Shipping Implementation Audit (`blazoDelivery.js`)

| Destination Zone | Countries | Configured Couriers (Indicative) | Configured Price (EUR) | Configured ETA | Launch Readiness |
|---|---|---|---|---|---|
| `BG` | Bulgaria | Econt / Speedy (address or office/locker) | 3.90 (office) / 4.90 (address) | 1–2 business days | **Requires signed courier contract + UN 1266 confirmation** |
| `RO` | Romania | Sameday easybox / FAN Courier | 4.90 / 5.90 | 2–3 business days | **Phase 2 (EU) — Requires LQ/ADR contract & locker check** |
| `GR` | Greece | Box Now / ACS | 4.90 / 5.90 | 2–3 business days | **Phase 2 (EU) — Requires LQ/ADR contract & locker check** |
| `EU` | Other 24 EU Member States | DPD / GLS / DHL | 5.00 | 3–5 business days | **Phase 2 (EU) — Flat €5.00 rate likely underprices cross-border ADR shipping** |
| `NON_EU` (`intl_courier`) | Rest of World | DHL Express | 9.90 | 5–8 business days | **BLOCKED / MUST DISABLE** before launch (air DGR restrictions, customs, €9.90 is unrealistic for DHL Express) |

### Key Technical & Operational Findings
1. **Indicative Rates Only:** `blazoDelivery.js` explicitly stores hardcoded indicative EUR rates (`getBlazoDeliveryOptions`) rather than live courier tariffs or weight/zone tables.
2. **Non-EU Destination Exposed:** `blazoDelivery.js` includes a fallback `intl_courier` (`DHL Express`, `€9.90`). For a Bulgaria-first launch (and subsequent EU launch), non-EU destinations should be **disabled** in checkout until customs export, VAT zero-rating proof, and IATA DGR air-courier contracts exist.
3. **No Automated Courier API / Tracking Sync:** Checkout creates an order record with a static Blazo tracking link pattern (`https://yey2ss.blazo.bg/track?order=...`). There is **no** automated waybill/AWB creation, live tracking webhook, failed-delivery status sync, or automated return-label workflow.
4. **Address & Phone Validation:** Basic required-field validation exists in checkout, but there is no postal-code format verification per country or live Econt/Speedy office/locker selector API.
5. **Fulfillment Model Clarity Needed:** Because products are sourced from Aromadeal (`aromadeal.de`, Germany) while shipping labels reference Blazo (`BG`), the Business Owner must confirm whether orders are fulfilled from **local Bulgarian inventory** (1–2 business days) or **back-to-back ordered from Germany** (in which case 1–2 business days is inaccurate and would violate Directive 2011/83/EU pre-contractual delivery-time accuracy).

---

## 2. Critical Perfume Shipping Requirement: Dangerous Goods (UN 1266 — Flammable Liquids)

Alcohol-based perfumes (EDP, EDT, Extrait, cologne) are classified as **Dangerous Goods**:
- **UN Number:** `UN 1266` — *Perfumery products with flammable solvents*
- **Hazard Class:** Class 3 — Flammable Liquids (typically Packing Group II or III, flash point < 60°C)
- **Road Transport (EU / Bulgaria):** **ADR** (*Agreement Concerning the International Carriage of Dangerous Goods by Road*) — Chapter 3.4 (**Limited Quantities — LQ**)
- **Air Transport:** **IATA Dangerous Goods Regulations (DGR)** (strictly restricted; most standard air-express consumer tariffs prohibit Class 3 liquids without a dedicated DG shipper account and trained DG declarant).

### Mandatory Courier & Packaging Checklist Before Shipping First Perfume Parcel
| Check | Requirement | Owner |
|---|---|---|
| **1. Signed Courier Contract Accepting UN 1266** | Obtain written confirmation from **Econt**, **Speedy**, **Blazo**, and any EU courier (DPD/GLS/Sameday/ACS) that retail perfume bottles (`UN 1266`) are permitted under their terms of carriage (standard consumer contracts often prohibit flammable liquids). | Business Owner / Courier |
| **2. Parcel Locker Restrictions** | Confirm whether parcel lockers (Econtomat, Speedy Automats, Sameday easybox, Box Now) permit flammable liquid perfumes — especially during **summer heat** in Bulgaria/Greece/Romania. | Courier |
| **3. ADR Chapter 3.4 Limited Quantities (LQ) Compliance** | Confirm inner bottle limits (≤ 1 L for PG II / ≤ 5 L for PG III — standard 30–200 ml bottles qualify), gross package mass ≤ 30 kg, strong leak-proof cushioning, and **black-and-white LQ diamond label** where required by the carrier/ADR. | Business Owner / Fulfillment |
| **4. Air Freight Prohibition / Road-Only Routing** | Ensure EU cross-border shipments travel strictly by **road (ADR)**, not air, and disable `DHL Express` / non-EU air shipping unless a certified IATA DGR contract is signed. | Business Owner / Developer |
| **5. COD / Postal Money Transfer (ППП) Agreement** | If offering Cash on Delivery in Bulgaria, sign an official **ППП (Пощенски паричен превод)** annex with Econt/Speedy and confirm Ordinance N-18 compliance with the Bulgarian accountant. | Business Owner / Accountant |
| **6. Returns, Refusals & Damaged-in-Transit SOP** | Document who pays return shipping on 14-day withdrawals (consumer vs. seller, clearly stated in `/returns-refunds`), how damaged/leaking bottles are claimed with the courier, and how uncollected COD parcels are handled. | Business Owner / Lawyer |

---

## 3. Recommended Pre-Launch Code & Process Actions

1. **Restrict Checkout Countries to Bulgaria (`BG`) for Phase 1 Launch** (or `BG` + confirmed EU countries only), disabling `intl_courier` (`DHL Express`) until supported.
2. **Align Delivery Timeframes with Actual Stock Location:** Only advertise `1–2 business days` for SKUs physically held in Bulgaria.
3. **Update Shipping Tariffs** in `blazoDelivery.js` to match signed Econt/Speedy/Blazo contract prices before enabling real orders.
4. **Post-Launch Improvement (Category F):** Integrate live courier office/locker selection and automated tracking webhook updates once order volume justifies API integration.
