# Rules & Architecture Guide for AI Agents (`AGENTS.md`)

## 1. Critical Safety & Danger-Zone Rules (MUST FOLLOW)

- **NEVER** run, dispatch or trigger the **"Full Database Refresh"** process (`.github/workflows/full-database-refresh.yml`, action id `full-database-refresh`, or `qogita_weekly_sync_upscayl.py --all`). It is a danger-zone operation that only the owner may start manually from the privileged panel.
- **NEVER display unprocessed white-background supplier photos (`rawImage`) to customers**:
  - Customer-facing views (`BookDetails.jsx`, `Featured.jsx`, `SearchResults.jsx`, `Sets.jsx`, `Home.jsx`) must only display verified transparent cutouts (`/assets/img/generated-products/<sha256>.png` or `.webp`).
  - If a product's transparent cutout has not finished processing or publishing yet, render the luxury loading animation (`.warda-flacon-processing-loader` on the product page, `.warda-perfume-card__processing` on catalog cards) and never fall back to `perfume.rawImage`.
- **Genuine Products Only (No Decanting, No Wholesale Multipacks)**:
  - Al-Warda sells only original full-size bottles, official discovery/gift sets, and official manufacturer samples from Qogita.
  - `isDecantablePerfume` must always return `false`. Wholesale multipacks/bundles (`pack of 6`, `carton`, etc.) are filtered out via `isWholesaleBundle`.
- **Verified Olfactory Notes Only**:
  - Never display unverified or hallucinated fragrance notes. Notes are shown only when `info.notesVerified === true` (verified via Gemini / official pyramid lookup with strict flanker disambiguation).
- **Google Trends Regional Filter & Brand Whitelist (`google_trends_filter.py` & `qogita_weekly_sync_upscayl.py`)**:
  - Catalog additions from Qogita follow the 5-step pipeline: `1. Qogita fetch` -> `2. Google Trends + Whitelist filter` -> `3. Image generation` -> `4. Fragrance notes` -> `5. AI description`.
  - **Qogita photo is optional (`qogita_weekly_sync_upscayl.py`)**: Qogita products without `imageUrl` (`rawImage = ""`) are still synced into `stocks` and queued for image generation (`generate_product_images.py` sources official brand storefronts and verified online retailers).
  - Before adding any new Qogita product, its cleaned name (without ml, gender, or perfume type) is checked in Google Trends (`today 3-m`) across `BG`, `RO`, `GR`, `HU`; it passes if `avg >= 30` or `max >= 50`, or if any perfume in its series/family (`extract_perfume_series_key`, e.g., `9pm` & `9pm Rebel`) passes.
  - Whitelisted brands (Priority 1: `Lattafa`, `Armaf`, `Afnan`, `Rasasi`, `Al Haramain`; Priority 2: `Ajmal`, `Swiss Arabian`, `Amouage`, `Arabian Oud`, `Maison Alhambra`, `Ahmed Al Maghribi`, `Ard Al Zaafaran`) below the Trends threshold undergo real popularity verification (`verify_whitelist_popularity`: official brand bestsellers, popular product line, verified sales >= 10, or genuine reviews >= 15); without reliable evidence they are marked `awaiting_popularity_verification` and never auto-approved or fabricated.
  - Existing DB products that fail are **not deleted** from `stocks`; instead they are marked `in_stock = false` and `info.googleTrends.hiddenFromSite = true`, and are hidden from both the catalog (`fetchPerfumesFromSupabase`) and product details pages (`fetchPerfumeDetailsById`), as well as skipped by image generation (`select_candidates`).
  - **3-Month (90-Day) Retention Rule (`apply_three_month_retention_policy`)**: When more than `500` products satisfy `avg >= 35 or max >= 50`, below-threshold products are **not** deleted immediately; instead `info.googleTrends.belowThresholdSince` is recorded on the first day below threshold (and cleared if they ever reach `avg >= 35 or max >= 50` on any day). Only products that remain below `avg >= 35 or max >= 50` continuously for `90` days are deleted from `stocks`.
  - **Minimum 500 Visible Perfumes (`MIN_VISIBLE_PERFUMES = 500`, `ensure_minimum_visible_perfumes`)**: Whenever visible products (`in_stock = true` and not `hiddenFromSite`) fall below `500`, `google_trends_filter.py` automatically restores hidden products in descending threshold steps (`avg >= 34 or max >= 49`, then `33/48`, `32/47`, ...) with `filterStatus = "min_catalog_backfill"` until the visible catalog reaches at least `500` products.
- **Primary Supplier (`https://aromadeal.de/`)**:
  - The store has migrated from Qogita to **Aromadeal** (`https://aromadeal.de/`, Shopify JSON catalog `/products.json?limit=250&page=...`).
  - Existing product rows in `stocks` preserve all generated images, AI descriptions, olfactory notes, Google Trends metadata, and slugs; matched products carry `info.supplier = "aromadeal"`, `info.aromadealUrl`, `info.aromadealHandle`, `info.aromadealProductId`, `info.aromadealVariantId`, `info.aromadealSku`, `info.aromadealPrice`, `info.aromadealAvailable`, and `info.minOrderQuantity = 1` (no wholesale MOQ).
  - Recurring price & stock sync runs via `Al-Warda/scripts/aromadeal_sync.py --prices` (`.github/workflows/sync-qogita-prices.yml`).
  - Privileged supplier links resolve via `Al-Warda/utils/aromadealProductUrls.js` (`getAromadealProductUrl`) and `QogitaPriceBadge.jsx` (`Aromadeal: €...`).
- **EU & Bulgarian Compliance, Legal Pages, Consent & Security Rules**:
  - **Single Authoritative Store & Operator Config (`Al-Warda/src/data/operatorConfig.js`)**: `OPERATOR_CONFIG` / `STORE_CONFIG` is the single source of truth for brand identity, confirmed owner details (never store or expose EGN; never invent EIK, VAT ID, or courier contracts), `LAUNCH_STAGE` (`development` / `legal_setup_in_progress` / `ready_for_owner_review` / `approved_for_production`), `evaluateLaunchReadiness()`, and `GET /api/store/readiness`.
  - **Destination Country & Shipping Restrictions**: Initial target markets are **Bulgaria (`BG`), Romania (`RO`), and Greece (`GR`)**. **Hungary (`HU`) and other unverified countries remain disabled** client-side (`Checkout.jsx`, `blazoDelivery.js`) and server-side (`worker.js` returns `400 UNSUPPORTED_DESTINATION_COUNTRY`). Do not advertise invented courier rates/ETAs or claim perfume shipping approval without written Econt/Speedy ADR/LQ contracts.
  - **Speedy & Econt Interactive Maps & Server-Side Pickup Verification (`server/deliveryPointsService.js`, `DeliveryPointModal.jsx`, `Checkout.jsx`, `worker.js`)**: Bulgarian checkout supports Speedy (`OFFICE` / `APT` / `courier`) and Econt (`office` / `APS`/`MPS` Econtomat / `courier`) via official Office Locator iframes (`services.speedy.bg/office_locator_widget_v3`, `officelocator.econt.com`, allowed in CSP `frame-src`) plus live API list search (`GET /api/delivery/points`). Every selected office/locker is strictly verified server-side (`POST /api/delivery/verify-point` and enforced in `POST /api/orders` & `POST /api/payments/paypal/create-order`) against official carrier APIs before persisting all 11 canonical `delivery_*` fields and `delivery.waybillPayload` in `orders_in_progress.content`. Courier home addresses are validated separately via `POST /api/delivery/validate-address`.
  - **EU Cosmetics Regulation (EC) No 1223/2009 Gate (`utils/cosmeticsCompliance.js` & `server/worker.js`)**: Products without explicit human verification (`verified: true`) and all required Art. 19 label + traceability records default to `NOT VERIFIED` and are blocked server-side (`400 PRODUCT_COMPLIANCE_NOT_VERIFIED`) in production (`ENVIRONMENT === "production"`) and whenever `REQUIRE_COSMETICS_COMPLIANCE=true`.
  - **Legal Pages & Full 7-Route SSR (`LegalPage.jsx`, `legalPagesData.js`, `server/legalSsrHtml.js`)**: All 7 routes (`/terms`, `/privacy-policy`, `/cookie-policy`, `/returns-refunds`, `/shipping`, `/legal-information`, `/contact`) pull dynamically from `OPERATOR_CONFIG` with zero raw placeholders, accurate PayPal-only payment disclosure, narrow Art. 16(e) sealed-goods hygiene exception, statutory retention periods (10 years under Art. 12 Bulgarian Accountancy Act & EU OSS; 30 days pre-launch), and full SSR HTML fallback on every route.
  - **Cookie Consent & Policy Versioning (`Al-Warda/src/utils/cookieConsent.js`, `CookieConsent.jsx`, `utils/tracking.js`)**: Optional categories (`analytics`, `marketing`) are disabled by default, gated via `hasConsentFor` / `runIfConsented`, reopenable via `"Cookie Settings"` in `Footer.jsx`, and automatically invalidated when `COOKIE_CONSENT_VERSION` changes (`"1.1"`). Google Tag Manager container `GTM-ML72ZPTN` and Google Analytics events must load only after explicit analytics consent; Consent Mode is set denied by default and updated on consent changes. Meta Pixel remains marketing-consent gated.
  - **Checkout Consents & Honest Payment States (`Checkout.jsx` & `utils/orders.js`)**: Separate initially unchecked Terms checkbox (`"I have read and agree to the Terms and Conditions."`), informational Privacy Policy notice (not a mandatory GDPR consent checkbox), optional Marketing consent checkbox, `"Order with obligation to pay"` button, and server-side PayPal Orders v2 capture/signed webhook validation (never marking an order `"payment_received"` from a frontend button click).
  - **GDPR Rights & Security (`PrivacyRightsSection.jsx`, `hasuraProxy.js`, `worker.js`, `coupons.js`)**: Never expose `password_hash` via `hasuraProxy.js` (`PUBLIC_COLUMNS.user`) or `utils/auth.js`; authenticate via server-side `POST /api/auth/login` with `HttpOnly` `alwarda_session` cookie; restrict `TEST` / `>=100%` test coupons to privileged accounts only; handle GDPR data requests and account deletion via `/api/gdpr/request` and `/api/gdpr/delete-account` while preserving statutory accounting records.
  - **Returns & Refund Management (`server/returnsService.js`, `src/components/orders/ReturnsCenter.jsx`, `src/components/privileged/ReturnsTab.jsx`)**: New requests are separate records and must not be written into `orders_in_progress.content`. Customer requests derive item identity, price snapshots, ownership, and quantities server-side; withdrawal accepts no reason and a missing delivery timestamp requires admin review (not automatic rejection). Guest orders require email OTP verification and a short-lived HttpOnly `alwarda_return_guest` cookie. Every admin state transition/refund is request-scoped and audited; `/api/admin/returns/action` is retired with HTTP 410. PayPal refunds use the original capture, server-calculated amount, persisted attempts, and a stable `PayPal-Request-Id`; a request is `refunded` only after provider completion or explicitly recorded manual payout. Shipping instructions use the existing EmailJS provider, are sent automatically after standard return approval or when statutory withdrawal arrangements are configured, and are withheld until the return address, recipient, carrier/service, cost responsibility, packaging instructions, and perfume acceptance are configured. The server resolves the customer's latest saved interface language (`en`, `bg`, `ru`, `ro`, `el`, `hu`; default `en`) and records attempts/status in `return_email_outbox`; admin preview does not send, and failed attempts can be retried. Never test with real refund or email calls. Private evidence must use a private `RETURN_EVIDENCE_BUCKET` R2 binding and authenticated Worker download routes; do not make return uploads public.
  - **Returns order source (server/returnOrders.js)**: Returns read orders from `public.orders` + `public.order_items` (`order_items.order_id -> orders.id`), NOT `orders_in_progress`. Live columns are discovered via GraphQL introspection and normalized into an order snapshot; `return_request_items.order_item_id` references `order_items.id` (the old `order_item_index` no longer exists) and clients send `orderItemId`. `enforce_return_item_quantity()` checks `order_items.quantity` under a per-line advisory lock. `orders` and `order_items` must be tracked in Hasura.
  - **Returns launch gates**: `Al-Warda/migrations/003_return_refund_management.sql` is manual-only; do not apply without owner approval and staging verification. Hasura tracking/relationships and private R2 bucket/binding are manual prerequisites. Bulgarian/EU counsel must review online withdrawal, the 24 September 2026 Bulgarian effective-date interpretation, return costs, statutory refund deadlines, shipping reimbursement, and defect remedies before production. Existing legal text is not proof of legal clearance.
- **Keep `AGENTS.md` Up to Date**:
  - Whenever you make important changes to architecture, pipelines, visual stage rules, catalog filtering, admin workflows, API endpoints, or safety/business rules, you **MUST** update `AGENTS.md` in the same task so future agents always have accurate instructions.
- **Fortune Wheel & Personal Coupons (`FortuneWheel.jsx`, `UserCouponsContext.jsx`, `MyCoupons.jsx`, `server/promoCouponsService.js`, `utils/fortuneWheel.js`, `utils/coupons.js`)**:
  - Unregistered visitors see the **Al-Warda Golden Fortune** wheel modal (`11` segments: `5x -10%`, `3x -15%`, `2x -20%`, `1x -25%`). Spinning calls `POST /api/promo/wheel/spin`, which signs an HMAC spin token (`alwarda_wheel_spin` HttpOnly cookie + `localStorage`).
  - On registration (`POST /api/auth/register`, `GET /api/auth/google/callback`, or fallback `POST /api/promo/wheel/claim`), the user receives a single-use personal coupon valid for **24 hours** (`WHEEL_COUPON_TTL_HOURS = 24`, `target.userIds = [userId]`).
  - Authenticated users view their personal coupons with a live countdown timer on `/coupons` (`MyCoupons.jsx`, linked from the profile dropdown in `Header.jsx`, backed by `GET /api/my/coupons`).
  - Active personal percent coupons automatically adjust displayed store prices via `<CouponPrice />` (showing the crossed-out original price, discounted price, and `"Купоны применены"` badge) and are automatically pre-applied in `Checkout.jsx` (with individual remove buttons that recalculate totals immediately) and validated/redeemed server-side via `applyCouponsToCart` / `resolveAndValidateOrderCoupons` / `redeemAppliedCoupons`.

---

## 2. Project Overview & Tech Stack

- **Frontend (`Al-Warda/src/`)**: React 19, React Router 8, Vite 8 (`rolldown-vite`), custom luxury dark/gold CSS theme (`#080605` base background, `#d4af37` gold accents, `Cinzel` / serif display typography).
- **Backend & Edge Worker**:
  - Local API server: `Al-Warda/server/index.js` (Express, port `3001`) + `Al-Warda/server/wardaAssistantService.js` (Yasmin / Warda AI Perfume Sommelier).
  - Production Edge Worker: `Al-Warda/worker.js` & `Al-Warda/server/hasuraProxy.js` (Cloudflare Worker translating PostgREST `/api/rest/v1/stocks` queries to Hasura GraphQL / Nhost database with ETag & `304 Not Modified` caching, and serving `/assets/img/generated-products/*` with immutable caching).
- **Python Image & Catalog Pipelines (`Al-Warda/scripts/`)**:
  - Virtual environment: `Al-Warda/.pilot-venv/Scripts/python.exe`.
  - Uses `onnxruntime` (`RMBG-1.4` 1024×1024 & `U2Net`), OpenCV (`cv2`), Pillow (`PIL`), and Vulkan GPU `realesrgan-ncnn-vulkan` (`ultrasharp-4x`).

---

## 3. Repository Structure & Key Files

```text
Al-Warda/
├── AGENTS.md                                      # This agent rules & architecture reference
├── .github/workflows/
│   ├── brand-sync.yml                             # Brand-level Qogita catalog sync
│   ├── full-database-refresh.yml                  # DANGER ZONE: manual owner-only workflow
│   ├── product-image-delete.yml                   # Selected product image removal workflow
│   ├── qogita-smart-sync.yml                      # Automated smart catalog sync
│   ├── sync-huf-rate.yml                          # Daily HUF exchange rate sync (03:00 UTC)
│   └── sync-ron-rate.yml                          # Daily RON exchange rate sync (03:00 UTC)
└── Al-Warda/
    ├── public/assets/img/
    │   ├── generated-products/                    # 1024x1024 transparent RGBA PNG/WebP cutouts
    │   └── stage/bottom_glow_stage.webp           # Golden horizon & floor glow stage for BookDetails
    ├── scripts/
    │   ├── generate_product_images.py             # Official photo discovery, RMBG-1.4 cutout & photometry pipeline
    │   ├── fragrance_notes.py                     # Gemini olfactory pyramid lookup & verification
    │   ├── qogita_weekly_sync_upscayl.py          # Qogita API sync (NEVER run with --all)
    │   └── sync_currency_rate.js                  # Currency rate updater (EUR -> RON, HUF)
    ├── server/
    │   ├── index.js                               # Local Express API adapter (port 3001)
    │   ├── hasuraProxy.js                         # PostgREST-to-Hasura GraphQL proxy & ETag handler
    │   ├── productImageQueue.js                   # Admin queue status, quota tracking & manual product CRUD
    │   ├── productImageActions.js                 # GitHub Actions workflow dispatchers for admin panel
    │   └── wardaAssistantService.js               # AI Sommelier (Yasmin) chat, translation & recommendations
    ├── src/
    │   ├── components/
    │   │   ├── bookdetails/
    │   │   │   ├── BookDetails.jsx                # Product details page showcase, notes pyramid, volume pills
    │   │   │   └── BookDetails.css                # Horizon glow stage, reflection, loader & responsive layout
    │   │   ├── featured/
    │   │   │   ├── Featured.jsx                   # Main catalog grid, filters, brand/note search
    │   │   │   └── Featured.css                   # Catalog layout & filter styling
    │   │   ├── common/
    │   │   │   ├── BookImage.jsx                  # Image component with cache-busting & fallback chain
    │   │   │   └── ProductCardImages.css          # Card cutout rules & card processing spinner
    │   │   ├── privileged/Privileged.jsx          # Admin panel (image queue, quotas, manual editor)
    │   │   └── warda/WardaAssistant.jsx           # Floating AI Sommelier widget
    │   └── context/
    │       ├── LanguageContext.jsx                # 6-language localization provider (ru, en, ro, bg, hu, el)
    │       └── CurrencyContext.jsx                # Multi-currency formatting & auto-switching (EUR, RON, HUF)
    ├── utils/
    │   └── perfumes.js                            # Catalog/details split, caching, enrichment, MOQ & volume helpers
    └── tests/                                     # Node test runner suite (103 unit & integration tests)
```

---

## 4. Visual Presentation Architecture (Product Page vs. Catalog Grid)

### 4.1. Product Details Page (`BookDetails.jsx` & `BookDetails.css`)
- **No Pre-Baked Stage Templates or Podium Trays**:
  - Do not use `/assets/img/stages/<gtin>.webp` or 3D podium tray overlays.
  - Render the clean transparent cutout (`activeImageSrc`) inside `.warda-stage-assembly`.
- **Golden Horizon Glow Stage (`bottom_glow_stage.webp`)**:
  - `.warda-details-bottom-glow` is positioned at `bottom: 0` (`586 × 600 px` on desktop) with `mix-blend-mode: screen`.
  - Its bright golden horizon line sits at `y = 465 px` (`135 px` from the bottom), which coincides with the exact seam between `.warda-details-photo` (`height: 420 px`) and `.warda-stage-reflection-container` (`height: 135 px`).
- **Shared Ambient Backlight (`.warda-stage-assembly::before`)**:
  - A bright, broad warm-gold radial spotlight sits behind every product cutout without product-specific overrides.
  - Keep the golden horizon asset, floor reflection, bottle sizing, and responsive offsets unchanged; adjust only this shared pseudo-element when retuning the ambient halo.
- **Zero-Floating Grounding (`--flacon-pad-pct`)**:
  - Because `1024 × 1024` generated cutouts have a transparent margin around the bottle (~`7.4%` at the bottom), `handleFlaconImgLoad` scans a `256 × 256` offscreen canvas to compute the exact bottom transparent percentage `flaconBottomPadPct` (defaulting to `7.4%` before `onLoad`).
  - `.warda-details-img` applies `transform: translateY(var(--flacon-pad-pct, 7.4%))` (`transform-origin: bottom center`), shifting the bottle down so its lowest visible pixel rests directly on the golden horizon line.
  - `.warda-stage-reflection-img` applies `transform: translateY(calc(-1 * var(--flacon-pad-pct, 7.4%))) scaleY(-1)`, pulling the inverted reflection up so it meets the bottle base with zero gap.
- **Loading Animation for Unprocessed / Publishing Photos**:
  - If `!flaconLoaded || allSourcesExhausted || !activeImageSrc`, `.warda-flacon-processing-loader` renders an animated dual-ring golden spinner with localized status text, hides the reflection, and retries every 8 seconds until the cutout is available.

### 4.2. Catalog Grid (`Featured.jsx`, `SearchResults.jsx`, `Sets.jsx`, `Home.jsx`)
- Cards render clean transparent cutouts (`bustProductImageCache(perfume.image)`) inside `PerfumeCardMedia.jsx` over the same `#080605` luxury golden horizon glow stage (`bottom_glow_stage.webp` with `mix-blend-mode: screen`), bottom-grounded via `--card-flacon-pad-pct` with a soft inverted floor reflection — matching the product details page format (with no podium trays or white-background supplier photos).
- If a card's cutout is still being published, `onError` tries the GitHub raw asset URL once and then activates `.is-processing-photo` to display `.warda-perfume-card__processing-ring`.

---

## 5. Product Image Generation & Official Photo Lookup (`generate_product_images.py`)

When processing a product row from `stocks`:
1. **Official Brand Studio & Verified Retailer Lookup (`search_official_studio_candidates` / `search_official_studio_image`)**:
   - **Tier 1 (Official Brand Storefronts)**: Queries official brand Shopify storefronts mapped in `BRAND_DOMAINS` (`afnan.com`, `lattafa-usa.com`, `armaf.com`, `sterlingparfums.com`, `swissarabian.com`, `in.ajmal.com`, `ajmalperfume.com`, `alharamainperfumes.co.uk`, `alharamainperfumes.com`, `alwataniah.com`, `orientica.com`, `rasasistore.com`, `pariscornerperfumes.com`, `fragranceworld.ae`, `amouage.com`) via `/search/suggest.json?q=...&resources[type]=product` with progressive query fallbacks (`sourceType="official_studio"`).
   - **Tier 2 (Verified Online Retailers)**: When Tier 1 returns fewer than 2 candidates, falls back to `TRUSTED_RETAILER_DOMAINS` (`intenseoud.com`, `oudstore.com`, `tripletraders.com`, `fragflex.com`) with strict brand matching (`include_brand_in_query=True`, `require_brand_match=True`, `sourceType="verified_retailer"`).
   - Strips Shopify thumbnail suffixes/params via `upgrade_shopify_image_url` to fetch full-resolution originals, enforces strict set vs. single-bottle matching (`is_perfume_set`), excludes deodorant/body-spray/mist/lotion matches when searching for an EDP/EDT bottle, prefers front-view studio `.png` assets over lifestyle JPEGs, and requires >= 70% non-stopword token overlap.
2. **Quality-First Source Selection & Wholesale Catalog Fallback (`process_product` & `product_source`)**:
   - Always prioritizes high-resolution (`>= 500px`, sharp) verified online photos (Tier 1 official studio, then Tier 2 verified retailer) first; if a candidate is `< 500px`, compares pixel area against `info.rawImage` (`*.qogita.com`) and picks the higher-resolution source.
3. **Segmentation, Super-Resolution & Stage-Aware Lighting Harmonization (`preserve_original_product` & `harmonize_cutout_for_stage`)**:
   - Segments the authentic photo first using `RMBG-1.4` (`1024 × 1024` ONNX) or `U2Net`.
   - Applies AI Super-Resolution (`high-fidelity-4x` / edge-preserving upscale) when resolution is below `1200 px`, combining raw and super-resolved alpha masks so boxes, caps, and miniatures are never clipped.
   - Runs `strip_baked_reflection(cutout)` inside `normalize_flacon_cutout` to remove baked-in studio reflections (narrow hanging tails, full-width mirror table slabs, and sharp-seam bottle-base reflections) before centering on a `1024 × 1024` transparent canvas (`target_max_h=880`, `target_max_w=880`), aligning multi-object baselines via `align_multi_object_floor`, and leveling tilted 3/4 single-bottle cutouts (`4°–20°` straight bottom edge) via `level_tilted_bottle` so bottles stand flat on the stage.
   - Runs `validate_cutout_quality(source_quality, output)` before saving/publishing: rejects low-resolution (`< 300px` / `< 380px` max / `< 4.5 KB`), blurry (`low_sharpness` with final sharpness `< 45`, or final sharpness `< 25`), unsegmented/empty (`< 3%` or `> 90%` foreground, opaque corners, or unsegmented studio scenes with high `bbox_fill` + flat top/scene borders), or edge-clipped (`> 60%` border opaque) cutouts so bad photos go to the failed list instead of the catalog.
   - Runs `harmonize_cutout_for_stage(cutout)`, which samples `/assets/img/stage/bottom_glow_stage.webp` and adapts the flacon's lighting to the dark golden stage: compresses harsh white-lightbox flash hotspots (`tanh` filmic shoulder), anchors lifted white-studio shadows, applies 3D cylindrical curvature shading across each scanline, warms cold specular highlights toward champagne gold, projects upward golden horizon bounce light + warm rim light onto the lower bottle, and decontaminates white-matte edge halos.

---

## 6. Localization, Currency & Catalog Rules

- **6 Languages**: Russian (`ru`), English (`en`), Romanian (`ro`), Bulgarian (`bg`), Hungarian (`hu`), Greek (`el`).
  - Switching language automatically switches the default currency (`ro` -> `RON`, `hu` -> `HUF`, others -> `EUR`).
  - Volume units are localized via `formatVolume` (`мл` for `ru`/`bg`, `ml` for `ro`/`en`/`hu`/`el`).
  - Fragrance notes are localized across all 6 languages via `getLocalizedNote`.
- **Catalog / Details Split (`Al-Warda/utils/perfumes.js`)**:
  - Catalog list queries exclude the heavy `info` JSONB column (`select=id,slug,name,title,brand,category,price,currency,image,in_stock,description`) and filter `info->imageGeneration->>status=eq.completed` server-side.
  - Full `info` is fetched on demand per product via `getPerfumeDetailsById(id)` with in-memory TTL caching and request deduplication.

### 6.1 Transactional Email
- All transactional email (verification, recovery, orders, support, and admin alerts) uses the server-side EmailJS REST API via `POST /api/email/send`; never send auth codes directly from the browser SDK.
- Registration verification emails are limited to 3 per normalized email address per UTC calendar day via `SESSION_REVOCATION_KV`. Production must fail closed if this binding is unavailable. Customer-facing send confirmations remind users to check Spam/Junk.
- Keep `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID`, and `VITE_EMAILJS_PUBLIC_KEY` as non-secret configuration consumed by `scripts/generate-worker-env.js` and the Worker runtime. EmailJS private `accessToken` is optional and, if used, must be a runtime secret.
- Keep EmailJS private credentials out of browser application code. `scripts/generate-worker-env.js` may include only non-secret configuration.

---

## 7. Build, Verification & Testing Commands

Always run builds and tests from the workspace root (`c:\Users\testuser\Desktop\Al-Warda`):

```powershell
# 1. Build production frontend bundle
npm --prefix Al-Warda run build

# 2. Run the full automated test suite (103 tests across 7 suites)
node --test Al-Warda/tests/*.test.js

# 3. Start local preview & API servers
npm --prefix Al-Warda run preview -- --port 5173 --host 127.0.0.1
node --use-system-ca Al-Warda/server/index.js
```
