# Cloudflare Production Configuration Reference (`CLOUDFLARE_PRODUCTION_CONFIGURATION.md`)

**Inspected Files:** Root `wrangler.jsonc`, `Al-Warda/wrangler.jsonc`, `Al-Warda/wrangler.staging.jsonc`, `Al-Warda/server/worker.js`, `Al-Warda/server/authGuard.js`, `Al-Warda/server/paypalService.js`, `Al-Warda/server/emailJsService.js`.  
**Security Rule:** Secret values are **never** printed or stored in this file.

---

## 1. Worker & Asset Bindings (`wrangler.jsonc`)

| Binding Name | Type | Status in `wrangler.jsonc` | Purpose |
|---|---|---|---|
| `ASSETS` | Static Assets (`./Al-Warda/dist`) | **Configured** (`run_worker_first: ["/*"]`) | Serves Vite SPA bundle while letting Worker handle `/api/*`, SSR legal HTML, SEO, and security headers. |
| `SESSION_REVOCATION_KV` | KV Namespace | **Configured** (`keep_vars: true` enabled) | Cross-isolate session logout revocation. **Mandatory** in `ENVIRONMENT="production"` (auth fails closed without it). |
| `PRELAUNCH_NOTIFY_KV` | KV Namespace | **Not bound** *(optional)* | Required only if `/api/prelaunch/notify` is actively used (enforces 30-day TTL; fails closed with `503` if unbound). |

---

## 2. Plaintext Variables (`vars` in `wrangler.jsonc`)

| Variable Name | Current Value in `wrangler.jsonc` | Required Production Value | Notes |
|---|---|---|---|
| `ENVIRONMENT` | `"production"` | `"production"` | Enforces fail-closed `SESSION_REVOCATION_KV`, retail pricing, PayPal Live default, CoD block, and Cosmetics compliance gate. |
| `PRE_LAUNCH_MODE` | `"false"` | `"true"` until owner approves live launch, then `"false"` | When `"true"`, hard-blocks `/api/orders`, `/api/payments/paypal/*`, and `/api/rest/v1/orders_in_progress` with `503`. |
| `PAYPAL_ENVIRONMENT` | `"sandbox"` | `"live"` *(once Live secrets are added)* | Note: `worker.js` already forces Live mode when `ENVIRONMENT="production"` unless an admin explicitly checks Sandbox Test Mode, and routes live webhooks to `api-m.paypal.com`. |
| `NHOST_GRAPHQL_URL` | `eu-central-1` Nhost endpoint | Production Nhost GraphQL URL | EEA database (`eu-central-1`, Frankfurt, DE). |
| `DISABLE_EXTERNAL_AI` | `"false"` | `"false"` (or `"true"` to disable Yasmin AI) | Controls whether `/api/warda-chat` calls Gemini API (PII-redacted). |
| `DISABLE_EXTERNAL_TRANSLATE` | `"true"` | `"true"` | Disables automatic external translation calls. |
| `REQUIRE_COSMETICS_COMPLIANCE` | *(unset -> defaults ON in production)* | `"true"` (or unset in `ENVIRONMENT="production"`) | Enforces `evaluateCosmeticsCompliance()` on every order item. |
| `ENABLE_CASH_ON_DELIVERY` | *(unset -> defaults OFF in production)* | `"false"` (or unset) | Keeps `POST /api/orders` CoD blocked until a postal-money-transfer courier contract exists. |
| `VITE_EMAILJS_SERVICE_ID` | *(set in local env)* | Existing EmailJS service ID | Public service identifier used by server-side email adapter. |
| `VITE_EMAILJS_TEMPLATE_ID` | *(set in local env)* | Existing universal EmailJS template ID | Template must use the dynamic recipient, subject, and body fields. |
| `VITE_EMAILJS_PUBLIC_KEY` | *(set in local env)* | Existing EmailJS public key | Public EmailJS account key; not a secret. |
| `EMAILJS_REPLY_TO` | *(unset -> defaults to `alwardaperf@gmail.com`)* | `alwardaperf@gmail.com` | Reply-to parameter passed to the EmailJS template. |

---

## 3. Required Production Secrets (Cloudflare Dashboard -> Settings -> Variables and Secrets)

*Store strictly as **Encrypted Secrets** — never in `wrangler.jsonc` or Git:*

| Secret Name | Required? | Purpose |
|---|---|---|
| `SESSION_SECRET` | **Mandatory** | HMAC-SHA256 signing key for `alwarda_session` `HttpOnly` cookies (minimum 32+ random bytes). |
| `NHOST_ADMIN_SECRET` | **Mandatory** | Server-side Hasura GraphQL admin secret for `hasuraProxy.js` and order/stock queries. |
| `PAYPAL_LIVE_CLIENT_ID` | **Mandatory for Live Sales** | PayPal Business Live REST App Client ID. |
| `PAYPAL_LIVE_CLIENT_SECRET` | **Mandatory for Live Sales** | PayPal Business Live REST App Secret (server-side only; never exposed to browser). |
| `PAYPAL_LIVE_WEBHOOK_ID` *(or `PAYPAL_WEBHOOK_ID`)* | **Mandatory for Live Sales** | Webhook ID from PayPal Live dashboard for `https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/webhook`. |
| `PAYPAL_SANDBOX_CLIENT_ID` | Optional (Admin testing) | Used only when a privileged admin checks Sandbox Test Mode. |
| `PAYPAL_SANDBOX_CLIENT_SECRET` | Optional (Admin testing) | Server-side Sandbox secret for admin testing only. |
| `PAYPAL_SANDBOX_WEBHOOK_ID` | Optional (Admin testing) | Sandbox webhook ID if testing sandbox webhooks. |
| `GEMINI_API_KEY` | Optional (AI Sommelier) | Required only when `DISABLE_EXTERNAL_AI="false"`. |
| `EMAILJS_PRIVATE_KEY` | Optional | EmailJS private access token; only configure if required by the EmailJS account. |

---

## 4. Optional Frontend Build Variables (Consent-Gated Only)
- `VITE_GA4_MEASUREMENT_ID` — Leave unset if GA4 is not used; if set, blocked until `analytics` opt-in consent.
- `VITE_META_PIXEL_ID` — Leave unset if Meta Pixel is not used; if set, blocked until `marketing` opt-in consent.
- `VITE_PRE_LAUNCH_MODE` — Set `"true"` if rendering pre-launch notice on `/checkout`.
