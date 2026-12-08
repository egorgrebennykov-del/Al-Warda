# Final Production Environment Map (`FINAL_PRODUCTION_ENVIRONMENT_MAP.md`)

**Verified Against Source Code:** 6 December 2026  
**Security Rule:** Secret values are never stored or displayed here. All variable names below have been verified directly against `wrangler.jsonc`, `Al-Warda/wrangler.jsonc`, `Al-Warda/wrangler.staging.jsonc`, and `Al-Warda/server/*.js`.

---

## 1. Cloudflare Bindings

| Binding Name | Type | File / Function Reading It | Required for Production? | Configured in `wrangler.jsonc`? |
|---|---|---|---|---|
| `ASSETS` | Static Assets (`./Al-Warda/dist` / `./dist`, `run_worker_first: ["/*"]`) | `Al-Warda/server/worker.js` (`env.ASSETS.fetch`) | **YES** | **YES** (root & `Al-Warda/wrangler.jsonc`) |
| `SESSION_REVOCATION_KV` | KV Namespace | `Al-Warda/server/authGuard.js` (`resolveRevocationKv`) | **YES** *(fail-closed in `ENVIRONMENT="production"`)* | **YES** (root & `Al-Warda/wrangler.jsonc`) |
| `PRELAUNCH_NOTIFY_KV` | KV Namespace | `Al-Warda/server/worker.js` (`/api/prelaunch/notify`, `/api/prelaunch/unsubscribe`) | Optional *(only if pre-launch waitlist is used)* | Not bound |

---

## 2. Production Plaintext Variables (`vars` in `wrangler.jsonc`)

| Exact Variable Name | Type | File / Function Reading It | Required for Production? | Live vs. Sandbox | Verified Production Value |
|---|---|---|---|---|---|
| `ENVIRONMENT` | Plaintext `var` | `authGuard.js` (`resolveRevocationKv`), `worker.js` (retail pricing, PayPal Live default, CoD block, Cosmetics gate) | **YES** | Live (Production) | `"production"` |
| `PAYPAL_ENVIRONMENT` | Plaintext `var` | `paypalService.js` (`getPayPalConfig`, `getPayPalAccessToken`, `verifyPayPalWebhookSignature`) | **YES** | **Live** *(Staging uses `"sandbox"`)* | `"live"` |
| `PRE_LAUNCH_MODE` | Plaintext `var` | `worker.js` (`/api/orders`, `/api/payments/paypal/*`), `authGuard.js` (`/api/rest/v1/orders_in_progress`) | **YES** | Both | `"false"` *(set `"true"` to pause all orders)* |
| `NHOST_GRAPHQL_URL` | Plaintext `var` | `hasuraProxy.js` (`resolveNhostConfig`), `worker.js` (`resolveNhostConfig`), `emailJsService.js` (`logEmailDelivery`) | **YES** | Live (EEA `eu-central-1`) | Production Nhost GraphQL URL |
| `DISABLE_EXTERNAL_AI` | Plaintext `var` | `worker.js` (`/api/warda-chat`) | Optional | Both | `"false"` (or `"true"` to disable AI) |
| `DISABLE_EXTERNAL_TRANSLATE` | Plaintext `var` | `worker.js` (`/api/translate-announcement`) | Optional | Both | `"true"` |
| `REQUIRE_COSMETICS_COMPLIANCE` | Plaintext `var` | `worker.js` (`resolveAuthoritativeOrderStocks`) | Optional *(auto-enabled when `ENVIRONMENT="production"`)* | Live | `"true"` (or unset in prod) |
| `ENABLE_CASH_ON_DELIVERY` | Plaintext `var` | `worker.js` (`POST /api/orders`) | Optional *(auto-disabled when `ENVIRONMENT="production"`)* | Live | `"false"` (or unset) |
| `VITE_EMAILJS_SERVICE_ID` | Plaintext `var` | `emailJsService.js` (`getEmailJsConfig`) | **YES** for email delivery | Live | Existing EmailJS service ID |
| `VITE_EMAILJS_TEMPLATE_ID` | Plaintext `var` | `emailJsService.js` (`getEmailJsConfig`) | **YES** for email delivery | Live | Existing universal EmailJS template ID |
| `VITE_EMAILJS_PUBLIC_KEY` | Plaintext `var` | `emailJsService.js` (`getEmailJsConfig`) | **YES** for email delivery | Live | Existing EmailJS public key |
| `EMAILJS_REPLY_TO` | Plaintext `var` | `emailJsService.js` (`buildEmailJsTemplateParams`) | Optional *(defaults to `alwardaperf@gmail.com`)* | Live | `"alwardaperf@gmail.com"` |

---

## 3. Production Secrets (Cloudflare Encrypted Secrets ONLY)

| Exact Secret Name | Type | File / Function Reading It | Required for Production? | Live vs. Sandbox |
|---|---|---|---|---|
| `SESSION_SECRET` | **Secret** | `authGuard.js` (`getSessionSecret`) | **YES** | Live (Production) |
| `NHOST_ADMIN_SECRET` | **Secret** | `hasuraProxy.js` (`resolveNhostConfig`), `worker.js` (`resolveNhostConfig`), `emailJsService.js` (`logEmailDelivery`) | **YES** | Live (Production) |
| `PAYPAL_LIVE_CLIENT_ID` | **Secret** *(or var, store as secret)* | `paypalService.js` (`resolvePayPalCredentials`) | **YES** | **Live** |
| `PAYPAL_LIVE_CLIENT_SECRET` | **Secret** | `paypalService.js` (`resolvePayPalCredentials`) | **YES** | **Live** |
| `PAYPAL_LIVE_WEBHOOK_ID` | **Secret** | `paypalService.js` (`getPayPalConfig`, `verifyPayPalWebhookSignature`) | **YES** | **Live** |
| `PAYPAL_SANDBOX_CLIENT_ID` | **Secret** | `paypalService.js` (`resolvePayPalCredentials`) | Optional *(admin-only Sandbox test checkbox)* | **Sandbox** |
| `PAYPAL_SANDBOX_CLIENT_SECRET` | **Secret** | `paypalService.js` (`resolvePayPalCredentials`) | Optional *(admin-only Sandbox test checkbox)* | **Sandbox** |
| `PAYPAL_SANDBOX_WEBHOOK_ID` | **Secret** | `paypalService.js` (`getPayPalConfig`, `verifyPayPalWebhookSignature`) | Optional *(admin-only Sandbox webhook test)* | **Sandbox** |
| `EMAILJS_PRIVATE_KEY` | Optional **Secret** | `emailJsService.js` (`getEmailJsConfig`) | Optional *(only if required by EmailJS account)* | Live |
| `GEMINI_API_KEY` | **Secret** | `worker.js` (`/api/warda-chat`), `wardaAssistantService.js` | Optional *(required only if `DISABLE_EXTERNAL_AI="false"`)* | Live |

*(Note on fallback compatibility: `paypalService.js` also accepts generic `PAYPAL_WEBHOOK_ID` as a fallback if mode-specific `PAYPAL_LIVE_WEBHOOK_ID` / `PAYPAL_SANDBOX_WEBHOOK_ID` is unset. Always set `PAYPAL_LIVE_WEBHOOK_ID` explicitly in production so Live and Sandbox webhook IDs can never collide.)*

---

## 4. Environment Separation Summary

| Config File | Target Worker | `ENVIRONMENT` | `PAYPAL_ENVIRONMENT` | Secrets Source |
|---|---|---|---|---|
| Root `wrangler.jsonc` *(used by Cloudflare Git Builds)* | `al-warda` | `"production"` | `"live"` | Cloudflare Production Secrets (`keep_vars: true`) |
| `Al-Warda/wrangler.jsonc` | `al-warda` | `"production"` | `"live"` | Cloudflare Production Secrets (`keep_vars: true`) |
| `Al-Warda/wrangler.staging.jsonc` | `al-warda-staging` | `"staging"` | `"sandbox"` | Cloudflare Staging Secrets |
