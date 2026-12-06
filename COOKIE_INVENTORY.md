# Cookie & Browser Storage Inventory (`COOKIE_INVENTORY.md`)

**Last Audited Against Source Code:** 6 December 2026  
**Consent Policy Version:** `1.1` (`COOKIE_CONSENT_VERSION` in `Al-Warda/src/utils/cookieConsent.js`)

---

## 1. Consent Architecture Summary

- **Default State:** All non-essential categories (`analytics`, `marketing`) are **disabled by default** (`false`).
- **Equal Choice UX (`CookieConsent.jsx`):** "Accept all" and "Reject optional" are presented at equal visual prominence alongside "Manage preferences".
- **Persistence & Policy Versioning:** Consent choices are stored in both `localStorage` and the first-party cookie `alwarda_cookie_consent` (180-day `max-age`, `SameSite=Lax`, `Secure` on HTTPS). If `COOKIE_CONSENT_VERSION` is incremented, `getCookieConsent()` invalidates stale records (`version !== COOKIE_CONSENT_VERSION`), re-opens the banner, and blocks optional scripts until renewed consent.
- **Withdrawal:** Reopenable from **"Cookie Settings"** in the footer on every page and from `/cookie-policy` & `/privacy-policy`. Withdrawing consent immediately dispatches `alwarda-cookie-consent-updated`, sets `window["ga-disable-<id>"] = true`, and invokes `window.fbq("consent", "revoke")`.
- **Zero Pre-Consent Requests:** Neither `index.html` nor any React component loads Google Analytics, Meta Pixel, or Google Fonts statically. `src/utils/tracking.js` injects external scripts **only** when both (a) the corresponding env ID is configured and (b) explicit opt-in consent is active.

---

## 2. Verified First-Party Cookies & Local Storage

| Name / Key | Storage Type | Flags / Scope | Category | Purpose | Duration | Source File |
|---|---|---|---|---|---|---|
| `alwarda_session` | Cookie | `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` | **Strictly Necessary** | HMAC-signed authenticated user session | 7 days | `Al-Warda/server/authGuard.js` |
| `alwarda_cookie_consent` | `localStorage` (primary) + Cookie fallback | `SameSite=Lax`, `Secure` (HTTPS), `Path=/` | **Strictly Necessary** | Persists user's cookie consent decision, Privacy Policy acknowledgment (`1.4`), cookie policy version (`1.1`), and timestamp | Until cleared or policy version updates (cookie fallback: 180 days) | `Al-Warda/src/utils/cookieConsent.js` |
| `alwarda_theme` | Cookie + `localStorage` | First-party | **Strictly Necessary (UI)** | Remembers dark/light display theme to prevent flash | 365 days | `Al-Warda/index.html`, `utils/cookies.js` |
| `warda_currency` | Cookie + `localStorage` | First-party | **Strictly Necessary (UI)** | Remembers selected display currency (`EUR`, `RON`) | 365 days | `Al-Warda/src/context/CurrencyContext.jsx` |
| `warda_language` | `localStorage` | First-party | **Strictly Necessary (UI)** | Remembers selected interface language (`bg`, `ro`, `el`, `en`, `ru`) | Persistent until cleared | `Al-Warda/src/context/LanguageContext.jsx` |
| `alwarda_cart` | `localStorage` | First-party | **Strictly Necessary (Requested)** | Persists shopping bag items for guest/logged-in checkout | Persistent until cleared | `Al-Warda/utils/cart.js` |

*Note: Campaign UTM attribution (`src/utils/utmAttribution.js`) is stored strictly **in-memory** (never written to `cookies`, `localStorage`, or `sessionStorage`).*

---

## 3. Verified Third-Party Technologies

| Provider | Cookies / Storage | Category | Loaded When | Purpose |
|---|---|---|---|---|
| **Cloudflare, Inc.** | Edge security / bot-management cookies (when challenged) | **Strictly Necessary (Security)** | Edge request | DDoS mitigation, WAF protection, TLS routing |
| **PayPal (`PayPal (Europe) S.à r.l. et Cie, S.C.A.`)** | PayPal Checkout SDK session & fraud-prevention cookies (`ts`, `tsrce`, `x-pp-s`, etc.) | **Strictly Necessary (Payment)** | **Checkout page only** when PayPal is enabled | Payment authorization, fraud prevention, and checkout session integrity |
| **Google Analytics 4** | `_ga`, `_ga_<container-id>` | **Analytics (Optional)** | **Blocked by default.** Loaded ONLY if `VITE_GA4_MEASUREMENT_ID` is set AND user opts in to `analytics` | Aggregated traffic measurement (`anonymize_ip: true`, PII stripped) |
| **Meta Pixel** | `_fbp` | **Marketing (Optional)** | **Blocked by default.** Loaded ONLY if `VITE_META_PIXEL_ID` is set AND user opts in to `marketing` | Advertising attribution (`PageView`, `ViewContent`, `Search`, `Lead`; PII stripped) |

---

## 4. Pre-Launch Live Browser Verification Requirement

Before commercial launch, the owner (or QA) must inspect the deployed production URL in a clean incognito browser session (DevTools -> Network + Application -> Cookies/Storage) to confirm:
1. Zero requests to `googletagmanager.com`, `google-analytics.com`, `connect.facebook.net`, or `facebook.com` before clicking "Accept all".
2. Clicking "Reject optional" keeps all optional trackers unloaded across page reloads.
3. PayPal scripts load only on `/checkout`.
