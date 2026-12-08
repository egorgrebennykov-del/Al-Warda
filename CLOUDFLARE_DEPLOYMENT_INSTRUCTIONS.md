# Cloudflare Deployment Instructions (`CLOUDFLARE_DEPLOYMENT_INSTRUCTIONS.md`)

**Target Worker:** `al-warda` (`https://al-warda.egor-grebennykov.workers.dev`)  
**Config File:** Root `wrangler.jsonc` (`main: "Al-Warda/server/worker.js"`, `assets.directory: "./Al-Warda/dist"`, `keep_vars: true`)  
**Important:** Do **not** execute deployment until all prerequisites in `PRE_DEPLOYMENT_CHECKLIST.md` are verified.

---

## Phase 1 — Actions Already Completed Locally
1. Both root `wrangler.jsonc` and `Al-Warda/wrangler.jsonc` set `"ENVIRONMENT": "production"`, `"PAYPAL_ENVIRONMENT": "live"`, `"keep_vars": true`, and bind `SESSION_REVOCATION_KV` + `ASSETS`.
2. `Al-Warda/wrangler.staging.jsonc` stays isolated on `"ENVIRONMENT": "staging"` and `"PAYPAL_ENVIRONMENT": "sandbox"`.
3. `Al-Warda/server/paypalService.js` & `Al-Warda/server/worker.js` resolve `PAYPAL_LIVE_WEBHOOK_ID` for live webhooks (`api-m.paypal.com`) and `PAYPAL_SANDBOX_WEBHOOK_ID` for sandbox webhooks (`api-m.sandbox.paypal.com`).
4. Retired Supabase vars removed from root `wrangler.jsonc`; zero `.env` or `workerEnv.js` files are tracked in Git.
5. All 56 automated tests and the production Vite build + `wrangler deploy --dry-run` verified passing.

---

## Phase 2 — Actions Requiring Your Cloudflare Account (Execute in Order)

Run from the workspace root `c:\Users\testuser\Desktop\Al-Warda` after authenticating Wrangler (`npx --prefix Al-Warda wrangler login`):

### Step 2.1 — Set Mandatory Production Secrets
*(Each command prompts securely for the secret value; values are encrypted in Cloudflare and never saved to disk or Git.)*

```powershell
# 1. Core Auth & Nhost Database
npx --prefix Al-Warda wrangler secret put SESSION_SECRET --config wrangler.jsonc
npx --prefix Al-Warda wrangler secret put NHOST_ADMIN_SECRET --config wrangler.jsonc

# 2. PayPal Business Live (Mandatory for Live Checkout & Live Webhooks)
npx --prefix Al-Warda wrangler secret put PAYPAL_LIVE_CLIENT_ID --config wrangler.jsonc
npx --prefix Al-Warda wrangler secret put PAYPAL_LIVE_CLIENT_SECRET --config wrangler.jsonc
npx --prefix Al-Warda wrangler secret put PAYPAL_LIVE_WEBHOOK_ID --config wrangler.jsonc

# 3. Transactional Email
# Configure the EmailJS service/template/public key as Worker variables in the Cloudflare dashboard.
# EMAILJS_PRIVATE_KEY is optional; if used, store it as a Worker secret.
```

### Step 2.2 — Set Optional Secrets (Only if Needed)
```powershell
# Optional: Admin-only PayPal Sandbox testing
npx --prefix Al-Warda wrangler secret put PAYPAL_SANDBOX_CLIENT_ID --config wrangler.jsonc
npx --prefix Al-Warda wrangler secret put PAYPAL_SANDBOX_CLIENT_SECRET --config wrangler.jsonc
npx --prefix Al-Warda wrangler secret put PAYPAL_SANDBOX_WEBHOOK_ID --config wrangler.jsonc

# Optional: AI Sommelier ("Yasmin")
npx --prefix Al-Warda wrangler secret put GEMINI_API_KEY --config wrangler.jsonc
```

### Step 2.3 — Configure EmailJS (Required)
In **Cloudflare Dashboard -> Workers & Pages -> `al-warda` -> Settings -> Variables and Secrets**, add the existing EmailJS values as Worker variables:
- `VITE_EMAILJS_SERVICE_ID`
- `VITE_EMAILJS_TEMPLATE_ID`
- `VITE_EMAILJS_PUBLIC_KEY`

The configured universal template must support `to_email`, `subject`, and `message` (and optionally `html` / `email_html`). Add `EMAILJS_PRIVATE_KEY` as an encrypted secret only if the EmailJS account requires it.

### Step 2.4 — Configure PayPal Live Webhook (PayPal Developer Dashboard)
In your **PayPal Business Live** app, create a webhook pointing to:
- **Webhook URL:** `https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/webhook`
- **Subscribed Events:**
  - `PAYMENT.CAPTURE.COMPLETED`
  - `PAYMENT.CAPTURE.DENIED`
  - `PAYMENT.CAPTURE.DECLINED`
  - `PAYMENT.CAPTURE.REFUNDED`
  - `PAYMENT.CAPTURE.REVERSED`
- Copy the generated Live Webhook ID and store it via `PAYPAL_LIVE_WEBHOOK_ID` in Step 2.1.

---

## Phase 3 — Controlled Production Deployment (When Ready)

```powershell
# 1. Commit and push verified local changes to origin/main (if using Cloudflare Git auto-deploy)
git status
git add -A
git commit -m "Finalize legal compliance, PayPal Live production config, and verification docs"
git push origin main

# OR deploy directly via Wrangler CLI from workspace root:
npm --prefix Al-Warda run build
npx --prefix Al-Warda wrangler deploy --config wrangler.jsonc
```

---

## Phase 4 — Post-Deployment Verification

### Step 4.1 — Non-Payment Live Smoke Checks (Safe Immediately After Deploy)
1. `GET https://al-warda.egor-grebennykov.workers.dev/api/store/readiness` -> confirms `supportedCountries: ["BG", "RO", "GR"]`, `disabledCountries: ["HU"]`, and current blockers.
2. `GET https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/config` -> confirms `environment: "live"`, `enabled: true`, and **no** secret exposed.
3. Visit all 7 legal routes directly (`/terms`, `/privacy-policy`, `/cookie-policy`, `/returns-refunds`, `/shipping`, `/legal-information`, `/contact`) and view page source (`Ctrl+U`) to confirm HTTP 200 SSR HTML with zero raw placeholders.
4. Open the site in a clean incognito window (DevTools -> Network) and confirm zero requests to Google Analytics or Meta Pixel before clicking "Accept all".

### Step 4.2 — Checks That Can ONLY Be Verified via a Real PayPal Live Transaction *(Only After Legal & Business Approvals)*
1. Real Live `create-order` -> PayPal Live popup approval -> `capture-order` settlement in PayPal Business Live dashboard.
2. Live PayPal webhook delivery (`PAYMENT.CAPTURE.COMPLETED` and refund `PAYMENT.CAPTURE.REFUNDED`) verified with HTTP `200` in PayPal Live Webhook Event logs.
3. Real customer `order_confirmation` email arriving in inbox via the configured EmailJS template.
