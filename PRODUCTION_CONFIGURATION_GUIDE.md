# Al-Warda — Production Configuration Guide

**Date:** 2026-12-02  
**Status:** Administrator runbook — **NOT applied to production** (no live Cloudflare or Nhost changes were made during local preparation).

---

## 1. Required Cloudflare Worker Secrets

Set via `wrangler secret put <NAME>` or Cloudflare Dashboard -> Workers & Pages -> `al-warda` -> Settings -> Variables and Secrets. **Never commit secrets to git.**

| Secret Name | Required? | Expected Format / Rules | Purpose |
|---|---|---|---|
| `SESSION_SECRET` | **REQUIRED** (fail-closed) | Minimum 32-byte cryptographically random hex/base64 string (`openssl rand -hex 32`). **Must be distinct** from `NHOST_ADMIN_SECRET`. | HMAC-SHA256 signing & verification of `alwarda_session` HttpOnly cookies. |
| `NHOST_GRAPHQL_URL` | **REQUIRED** | `https://<subdomain>.graphql.eu-central-1.nhost.run/v1` | Production Nhost Hasura GraphQL endpoint. |
| `NHOST_ADMIN_SECRET` | **REQUIRED** | Nhost Hasura Admin Secret (server-side only, never exposed to browser). | Server-side authenticated GraphQL access from Cloudflare Worker. |
| `EMAILJS_PRIVATE_KEY` | Optional | EmailJS private access token; configure as an encrypted secret only if required by the EmailJS account. | Optional authenticated access for transactional email. |
| `GEMINI_API_KEY` | Optional | Google AI Studio / Vertex API key (paid tier with DPA & no training). | Powers Yasmin AI Sommelier (omit or set `DISABLE_EXTERNAL_AI="true"` until DPA is signed). |

---

## 2. Required Cloudflare Worker Environment Variables (`wrangler.jsonc` / Dashboard)

Set the existing EmailJS values as Worker variables: `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID`, and `VITE_EMAILJS_PUBLIC_KEY`. The universal EmailJS template must support the recipient, subject, and body parameters.

| Variable Name | Expected Production Value | Behavior |
|---|---|---|
| `ENVIRONMENT` | `"production"` | Enforces fail-closed `SESSION_REVOCATION_KV` requirement, disables unofficial Google Translate `client=gtx`, and enforces strict production security checks. |
| `DISABLE_EXTERNAL_TRANSLATE` | `"true"` | Ensures unofficial `translate.googleapis.com/translate_a/single?client=gtx` is never called in production. |
| `DISABLE_EXTERNAL_AI` | `"true"` (until Google DPA signed) or `"false"` | Clean kill switch for external Gemini API calls in `wardaAssistantService.js`. |

---

## 3. Cloudflare KV Namespace Binding (`SESSION_REVOCATION_KV`)

Required for persistent, cross-isolate session revocation on logout and account deletion:

```powershell
# 1. Create production KV namespace (run by administrator only)
npx wrangler kv namespace create SESSION_REVOCATION_KV
```

Add the returned namespace ID to `Al-Warda/wrangler.jsonc`:
```jsonc
"kv_namespaces": [
  {
    "binding": "SESSION_REVOCATION_KV",
    "id": "<PRODUCTION_KV_NAMESPACE_ID>"
  }
]
```

**Fail-Closed Verification:** When `ENVIRONMENT === "production"`, `authGuard.js` refuses to verify or revoke tokens (`401` / `503`) if `SESSION_REVOCATION_KV` is unbound or unreachable.

---

## 4. Security Headers & CORS (Implemented in `Al-Warda/worker.js`)

- **`Content-Security-Policy` (Enforced):** `default-src 'self'`, `frame-ancestors 'none'`, no `'unsafe-eval'`, no `fonts.googleapis.com` / `fonts.gstatic.com`.
- **`Strict-Transport-Security`:** `max-age=31536000; includeSubDomains`.
- **`Permissions-Policy`:** `camera=(), microphone=(), geolocation=(), payment=()`.
- **`X-Content-Type-Options`:** `nosniff`; **`Referrer-Policy`:** `strict-origin-when-cross-origin`.
- **CORS Allowlist:** Only exact configured storefront origins (plus localhost in non-production); `Access-Control-Allow-Credentials: true` is never paired with wildcard `*`.

---

## 5. Cloudflare WAF Rate-Limiting & Log Redaction (Dashboard Action Required)

Configure Rate Limiting Rules in Cloudflare Dashboard -> Security -> WAF -> Rate limiting rules:

| Endpoint Pattern | Recommended Limit | Action |
|---|---|---|
| `POST /api/auth/login` | 10 requests / 5 min per IP | Block (429) |
| `POST /api/rest/v1/user` (registration) | 5 requests / 10 min per IP | Block (429) |
| `POST /api/orders` | 10 requests / 10 min per IP | Block (429) |
| `POST /api/gdpr/*` | 5 requests / 15 min per IP | Block (429) |
| `POST /api/email/*` & `POST /api/rest/v1/inquiries` | 10 requests / 10 min per IP | Block (429) |
| `/api/admin/*` | 60 requests / 1 min per IP + optional Cloudflare Access / IP allowlist | Block / Challenge |

**Log Redaction:** Confirm Cloudflare Worker Logs / Logpush do **not** capture `Cookie`, `Authorization`, `x-hasura-admin-secret`, or request bodies containing passwords or customer PII.

---

## 6. Nhost / Hasura Direct-Access Lockdown (**`NOT VERIFIED`** — Administrator Must Audit)

> [!WARNING]
> Because this audit had no live access to the production Nhost/Hasura Console, Hasura's direct GraphQL role permissions are **`NOT VERIFIED`**. If the Nhost GraphQL URL is publicly reachable and the `public` / `anonymous` role has permissions on `user`, `orders_in_progress`, `cart`, `inquiries`, or `coupons`, an attacker could bypass the Cloudflare Worker completely.

**Mandatory Administrator Audit in Nhost Console -> Hasura -> Data -> Permissions:**
1. **`public` / `anonymous` role:**
   - `user`: **NO** select, insert, update, delete permissions.
   - `orders_in_progress`: **NO** select, insert, update, delete permissions.
   - `cart`: **NO** select, insert, update, delete permissions.
   - `inquiries`: **NO** select, insert, update, delete permissions.
   - `coupons`: **NO** select, insert, update, delete permissions.
   - `stocks`: **NO** insert, update, delete permissions (select only if needed, or none since Worker uses `NHOST_ADMIN_SECRET`).
2. **Verify direct bypass fails** (run from administrator terminal after checking Console):
```bash
curl -sS -X POST "$NHOST_GRAPHQL_URL" \
  -H "Content-Type: application/json" \
  -d '{"query":"query { user(limit: 1) { id email } orders_in_progress(limit: 1) { id } }"}'
```
Expected result: GraphQL `errors` (`field 'user' not found in type: 'query_root'`), **never** user or order rows.

---

## 7. Legacy Supabase Retirement Verification

Owner confirmed Supabase is no longer used (all data runs exclusively on Nhost). Legacy `VITE_SUPABASE_ANON_KEY` has been removed from `Al-Warda/wrangler.jsonc`.

---

## 8. Post-Deploy Verification Commands (Run by Administrator After Staging/Prod Deploy)

```bash
# 1. Verify security headers on /terms
curl -sI https://al-warda.egor-grebennykov.workers.dev/terms | grep -iE "content-security-policy|strict-transport-security|permissions-policy"

# 2. Verify anonymous access to /api/rest/v1/user and /api/admin/products returns 401
curl -s -o /dev/null -w "%{http_code}\n" https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/user
curl -s -o /dev/null -w "%{http_code}\n" https://al-warda.egor-grebennykov.workers.dev/api/admin/products

# 3. Verify unauthenticated /api/auth/me returns 401
curl -s -o /dev/null -w "%{http_code}\n" https://al-warda.egor-grebennykov.workers.dev/api/auth/me
```
Expected outputs: enforced CSP/HSTS/Permissions-Policy headers, and `401` on all three unauthenticated API probes.
