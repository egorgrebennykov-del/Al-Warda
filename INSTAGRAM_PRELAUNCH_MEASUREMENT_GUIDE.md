# Al-Warda — Instagram Pre-Launch Demand-Test Measurement Guide

**Purpose:** Measure real consumer interest in Al-Warda fragrances across Bulgaria, Greece, Romania, and Hungary **before** registering a company or accepting commercial orders.

---

## 1. UTM Link Convention (Works Immediately Without Cookies or Pixel)

Every Instagram bio link, Story swipe-up, and paid ad creative should use structured UTM parameters:

```text
https://al-warda.egor-grebennykov.workers.dev/?utm_source=instagram&utm_medium=paid_social&utm_campaign=bg_oud_test_01&utm_content=reel_khamrah_v1
```

| Parameter | Purpose | Example Values |
|---|---|---|
| `utm_source` | Traffic platform | `instagram` |
| `utm_medium` | Channel type | `paid_social`, `bio`, `story` |
| `utm_campaign` | Country / offer / test wave | `bg_demand_01`, `ro_demand_01`, `gr_demand_01`, `hu_demand_01` |
| `utm_content` | Specific creative or fragrance | `reel_khamrah_v1`, `carousel_oud_v2` |
| `utm_term` | Optional audience segment | `men_oud_25_44`, `unisex_gourmand` |

**How Al-Warda captures UTMs safely:**
- On arrival, `captureUtmFromSearch()` ([utmAttribution.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/src/utils/utmAttribution.js)) stores only sanitized `utm_*` strings in `sessionStorage` (`warda_session_utm`) — **zero cookies, zero PII**, automatically cleared when the browser tab closes.
- If the visitor browses multiple fragrances and then submits the **Pre-Launch Notify** form, those UTM parameters are attached to the `PRELAUNCH_NOTIFY_KV` record (which expires automatically after **30 days**).

---

## 2. How to Measure Each Key Metric

| Metric | How to Measure Without Optional Trackers | How to Measure Once Consent-Gated GA4 / Meta Pixel Are Configured |
|---|---|---|
| **Website visits & traffic sources** | Cloudflare Workers Analytics (aggregated edge requests by path & referrer, privacy-friendly) + Instagram Ads Manager link clicks | GA4 `page_view` + `utm_source` / `utm_campaign` (only for visitors who accept `analytics` cookies) |
| **Product page views & most viewed fragrances** | Cloudflare Analytics top `/perfume/<slug>` paths | GA4 `view_item` (`content_name`, `content_ids`) & Meta Pixel `ViewContent` (only after explicit consent) |
| **Pre-launch registrations & campaign attribution** | Count records in `PRELAUNCH_NOTIFY_KV` grouped by `utm.utm_campaign` and `utm.utm_content` | Meta Pixel `Lead` & GA4 `generate_lead` (only after explicit consent; zero PII sent) |
| **Registration conversion rate** | `Total Pre-Launch Signups (KV) / Unique Instagram Landing Clicks` (per campaign & country) | GA4 `generate_lead / session_start` (consent-adjusted) |

---

## 3. Enabling Optional Meta Pixel & GA4 Later (Only After Legal Sign-Off)

1. Obtain your real **Meta Pixel ID** (from Meta Events Manager) and/or **GA4 Measurement ID** (`G-...`). Never invent IDs.
2. Set `VITE_META_PIXEL_ID` and/or `VITE_GA4_MEASUREMENT_ID` in your build environment.
3. Add the permitted script/connect domains to `Content-Security-Policy` in [worker.js](file:///c:/Users/testuser/Desktop/Al-Warda/Al-Warda/server/worker.js):
   - Meta Pixel: `https://connect.facebook.net` (`script-src`), `https://www.facebook.com` (`img-src`, `connect-src`).
   - GA4: `https://www.googletagmanager.com` (`script-src`), `https://www.google-analytics.com` (`connect-src`).
4. Verify in browser DevTools that **zero** requests to `facebook.net` or `googletagmanager.com` fire before the visitor clicks **Accept all** or enables the matching category in **Cookie Settings**, and that tracking stops immediately upon withdrawal.
