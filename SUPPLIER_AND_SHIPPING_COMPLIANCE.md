# Supplier & Shipping Compliance Report (`SUPPLIER_AND_SHIPPING_COMPLIANCE.md`)

**Last Verified:** 6 December 2026  
**Primary Supplier:** AromaDeal (`https://aromadeal.de/`)  
**Target Shipping Destinations:** Bulgaria (BG), Romania (RO), Greece (GR) *(Hungary disabled)*  
**Potential Couriers:** Econt, Speedy *(no contract signed yet)*; GoBox *(unverified)*

---

## 1. AromaDeal (`https://aromadeal.de/`) Supplier Verification

*(Note: Verified strictly against `aromadeal.de` — not conflated with similarly named sites such as `aroma-deal.com`.)*

### 1.1. Publicly Verified Legal Entity & Business Terms
- **Legal Entity:** **Luxus Aroma GmbH**
- **Registered Address:** Am Burgberg 1, 76777 Neupotz, Germany
- **Commercial Register:** HRB 34358, Amtsgericht Landau in der Pfalz
- **VAT ID:** `DE456341229`
- **Managing Directors:** Alexandru-Iulian Capilnean, Remus-Andrei Miron
- **Contact:** `info@aromadeal.de` | `+49 162 7471509`
- **Dispatch & Shipping:** Ships to 25 EU countries from an EU logistics partner's warehouse (typical transit 2–5 business days, billed per box up to 26 kg; pallet quotes > 120 kg; visible transport damage must be noted with driver and reported within 2 business days; discrepancies within 5 business days).

### 1.2. Customer Eligibility, VAT ID & Individual Account Implications
- **Strictly B2B ("Sales to businesses only"):** AromaDeal's public terms state it supplies **registered commercial businesses only** (retailers, perfumeries, online stores). Statutory consumer withdrawal rights (*Widerrufsrecht*) do not apply.
- **VAT ID & VIES Verification:** Trade account approval and tax-free intra-Community supply (0% German VAT reverse charge) require a registered business and a **VIES-validated EU VAT ID**.
- **Minimum Order:** Typical net minimum order is **€250 net**.
- **Impact on Owner's Current Personal Account:** Because the owner currently has only a personal account and no registered Bulgarian company yet, **the owner MUST NOT place commercial wholesale orders under a personal account**. After registering the Bulgarian ЕООД and obtaining a VIES-valid `BG` VAT ID, the owner must re-register / convert the AromaDeal trade account to the ЕООД so invoices are issued legally to the company.

### 1.3. Missing Evidence Requiring Direct Supplier Confirmation (Owner Action)
Public website pages alone do **not** prove per-SKU cosmetics legality. Before placing the first purchase order, the owner must obtain written confirmation from `info@aromadeal.de`:
1. Exact warehouse dispatch country for orders shipped to Bulgaria.
2. Whether **every** SKU ordered is already **lawfully placed on the EU market** with a named **EU Responsible Person** printed on the packaging and an active **CPNP notification** (critical for Middle Eastern brands like Lattafa, Armaf, Afnan, Rasasi, Al Haramain).
3. Confirmation of authenticity/chain of custody and whether batch/EAN traceability appears on invoices.
4. Whether an Art. 97a / Art. 99 VIES-valid BG VAT ID is accepted or if full VAT registration is preferred.

---

## 2. Shipping & Fulfilment Compliance (Econt, Speedy, GoBox & ADR)

### 2.1. Why Perfumes Are Restricted Goods (UN 1266, Class 3)
- Standard alcohol-based perfumes (EDP/EDT/Parfum) contain high ethanol concentrations with a low flash point and are classified under ADR/IATA as **UN 1266, Class 3 Flammable Liquids**.
- **Air Transport:** Strictly prohibited on standard express air parcel services (including Speedy Air Express, which explicitly bans perfumes *"even in limited quantities"*).
- **Road Transport (BG, RO, GR):** Cross-border road transit between Bulgaria, Romania, and Greece is legally possible under **ADR Limited Quantities (LQ)** provisions (e.g., compliant inner/outer packaging, gross weight limits, and the black-and-white LQ diamond marking where required), **ONLY IF the carrier's B2B contract explicitly authorizes flammable cosmetics**.
- **Never ship undeclared perfume ("hidden hazmat")** via consumer parcel services — this risks parcel confiscation, regulatory fines, and immediate courier account termination.

### 2.2. Carrier Assessment

| Carrier / Tool | Verified Public Position on Perfumes | Current Status for Al-Warda | Required Owner Action |
|---|---|---|---|
| **Econt (`econt.com`)** | Standard consumer terms restrict flammable liquids / hazardous goods unless approved under a specific B2B logistics agreement. Supports domestic BG + RO/GR road networks and offers a Web Services API for offices/Econtomats/door delivery. | **No contract signed.** | Contact Econt B2B sales as registered ЕООД; obtain **written** confirmation of perfume (UN 1266 Class 3 / LQ) acceptance for BG, RO, GR road delivery, packaging rules, tariffs, and return handling. |
| **Speedy (`speedy.bg`)** | Explicitly prohibits ADR hazardous goods and perfumes on Air Express; road parcel acceptance of alcohol-based perfumes requires explicit B2B contract clearance under ADR/LQ rules. Offers BG/RO/GR road networks (DPD group) and Web Services API. | **No contract signed.** | Contact Speedy B2B sales as registered ЕООД; obtain **written** approval for road-only perfume shipments (BG, RO, GR), packaging specs, verified tariffs, and return workflow. |
| **GoBox** | **Identity unconfirmed.** No authoritative Bulgarian courier or official Econt/Speedy integration platform named "GoBox" could be verified (may refer to a third-party fulfillment/aggregator or be confused with **Box Now** parcel lockers). | **Do not integrate.** | Owner to confirm the exact legal entity, website URL, and perfume/ADR terms if they still wish to evaluate it; otherwise use direct Econt/Speedy APIs. |

### 2.3. Destination Restrictions Enforced in Codebase
- **Enabled Target Countries:** `BG` (Bulgaria), `RO` (Romania), `GR` (Greece).
- **Explicitly Disabled:** `HU` (Hungary) and all other countries — enforced in `Al-Warda/src/data/operatorConfig.js`, `Al-Warda/utils/blazoDelivery.js`, `Al-Warda/src/components/checkout/Checkout.jsx`, and server-side in `Al-Warda/server/worker.js` (`400 UNSUPPORTED_DESTINATION_COUNTRY`).
- **Cash on Delivery (CoD):** Not currently enabled in checkout (PayPal only). If CoD is ever added later, it must use a licensed postal operator's **postal money transfer (ППП)** service under NRA Ordinance N-18 to remain exempt from a physical fiscal cash register.
