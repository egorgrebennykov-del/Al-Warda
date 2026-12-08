# Al-Warda — Deployment & Production Configuration Guide

**Status:** Configuration guide for human administrator — DO NOT execute automatically.

---

## 1. Required Cloudflare Worker Bindings & Secrets

### Secrets (set via `wrangler secret put` or Cloudflare Dashboard — never commit to git)
- `SESSION_SECRET` *(REQUIRED — fail closed if missing)*: Minimum 32-byte cryptographically random secret (`openssl rand -hex 32`). Must be distinct from `NHOST_ADMIN_SECRET`.
- `NHOST_GRAPHQL_URL`: Production Nhost Hasura GraphQL endpoint (`https://<subdomain>.graphql.eu-central-1.nhost.run/v1`).
- `NHOST_ADMIN_SECRET`: Production Hasura admin secret (server-side only).
- `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID`, `VITE_EMAILJS_PUBLIC_KEY`: Existing EmailJS configuration, set as Cloudflare Worker variables.
- `EMAILJS_PRIVATE_KEY`: Optional EmailJS access token; set as an encrypted secret only if required by the EmailJS account.
- `GEMINI_API_KEY`: Google Gemini API key (optional; set `DISABLE_EXTERNAL_AI=true` to disable Yasmin AI calls until DPA is signed).

### Environment Variables (`wrangler.jsonc` / Dashboard)
- `ENVIRONMENT = "production"` (enforces fail-closed KV requirement and disables unofficial Google Translate `client=gtx`).
- `DISABLE_EXTERNAL_TRANSLATE = "true"` (keeps unofficial `client=gtx` disabled in production).

### Cloudflare KV Namespace Binding (Session Revocation)
Create a dedicated KV namespace (`wrangler kv namespace create SESSION_REVOCATION_KV`) and add to `wrangler.jsonc`:
```jsonc
"kv_namespaces": [
  {
    "binding": "SESSION_REVOCATION_KV",
    "id": "<PRODUCTION_KV_NAMESPACE_ID>"
  }
]
```
- **Fail-Closed Behavior**: When `ENVIRONMENT === "production"`, `authGuard.js` refuses to verify or revoke tokens if `SESSION_REVOCATION_KV` is missing or unreachable (`401` / `503`).

---

## 2. Cloudflare WAF Rate-Limiting Rules (Configure in Dashboard)

Configure Cloudflare Rate Limiting Rules for `al-warda.egor-grebennykov.workers.dev`:
- `POST /api/auth/login`: max 10 requests / 5 minutes per IP.
- `POST /api/rest/v1/user` (registration): max 5 requests / 10 minutes per IP.
- `POST /api/gdpr/*`: max 5 requests / 15 minutes per IP.
- `POST /api/orders`: max 10 requests / 10 minutes per IP.
- `POST /api/email/*` & `POST /api/rest/v1/inquiries`: max 10 requests / 10 minutes per IP.
- `/api/admin/*`: max 60 requests / minute per IP + optional Cloudflare Access / IP allowlist.

---

## 3. Self-Hosted Fonts (Optional Visual Upgrade)

External Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`) were removed from `Al-Warda/index.html` and from the enforced CSP to eliminate unconsented US IP transfers. To serve exact Cinzel / Montserrat faces locally without Google requests, place licensed `.woff2` files under `Al-Warda/public/assets/fonts/` and point `@font-face` in `index.html` to `/assets/fonts/*.woff2`.

---

## 4. Legacy Supabase Retirement Verification

Repository search confirmed only legacy fallback strings in `wrangler.jsonc` (`SUPABASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) and `Al-Warda/utils/auth.js`. No active application feature relies on Supabase (all data flows through `/api/rest/v1/*` -> Nhost Hasura). Confirm the legacy Supabase project is empty/archived before removing those variables.
