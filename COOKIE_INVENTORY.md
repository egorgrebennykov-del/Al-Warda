# Al-Warda — Verified Cookie, Storage & Third-Party Inventory (Post-Remediation)

**Updated:** 2026-12-02

---

## 1. Cookies
| Name | Purpose | Category | Consent Required | Personal Data | Retention | Third-Party Shared |
|---|---|---|---|---|---|---|
| `alwarda_session` | HMAC-SHA256 signed server-side auth session (`HttpOnly; SameSite=Lax; Secure`) | Strictly necessary | No | Yes (`uid`, `email`, `status`, `roles` — server-only) | 7 days (revoked in KV on logout) | No |
| `alwarda_cookie_consent` | Stores cookie consent choices, version (`1.0`), timestamp | Strictly necessary | No | No | 180 days | No |
| `alwarda_theme` / `theme` | User-selected dark/light UI theme | Functional / UI preference | No | No | 365 days | No |
| `user` *(REMOVED)* | Legacy JS-accessible cookie — proactively cleared (`max-age=0`); replaced by `GET /api/auth/me` | Removed | N/A | None | Cleared | No |

## 2. Browser Storage (`localStorage` / `sessionStorage`)
| Key | Storage | Category | Personal Data | Retention | Notes |
|---|---|---|---|---|---|
| `alwarda_cookie_consent` | `localStorage` | Strictly necessary | No | Until updated/cleared | Mirror of consent record |
| `language` / `warda_lang` | `localStorage` | Functional / UI preference | No | Until cleared | User-selected UI language |
| `warda_dismissed_announcements` | `localStorage` | Functional / UI preference | No | Until cleared | Banner dismissal IDs |
| `warda_assistant_history_v5` | `sessionStorage` *(migrated from localStorage)* | Functional (user-initiated chat) | Potentially Yes (user free text) | Browser tab session only | Clears on tab close; legacy `localStorage` key removed |
| `warda_guest_inquiry_email` | `sessionStorage` *(migrated from localStorage)* | Functional (user-initiated support) | Yes (email) | Browser tab session only | Clears on tab close; legacy `localStorage` key removed |
| `warda_scroll_*` / `warda_visible_*` | `sessionStorage` | Functional / UI preference | No | Browser tab session | Scroll & pagination restoration |

## 3. Third-Party Services Inventory
| Service | Origin | Data Transmitted | Personal Data Possible? | Disableable? | Contractual / Legal Verification |
|---|---|---|---|---|---|
| Cloudflare Workers / KV | Server / Edge | HTTP metadata, IP, revoked `jti` | Yes (IP) | Hosting core | DPA required (Not verified) |
| Nhost / Hasura (EU-Central-1) | Server-side only | Accounts, orders, cart, inquiries | Yes | Core DB | DPA required (Not verified) |
| Resend (`api.resend.com`) | Server-side only | Transactional email, name, message | Yes | Yes (env) | DPA required (Not verified) |
| Google Gemini (`generativelanguage.googleapis.com`) | Server-side only | Yasmin chat prompt (**PII redacted server-side via `redactPiiForExternalAi`**) | Mitigated (redacted) | Yes (`DISABLE_EXTERNAL_AI=true`) | DPA & US transfer safeguards required (Not verified) |
| Google Translate (`client=gtx`) | Server-side (dev/test only) | **Disabled in production** (`ENVIRONMENT=production`) | N/A in prod | Disabled in prod | Unofficial endpoint — do not enable in prod |
| Google Fonts | **Removed from `index.html` & CSP** | None | No | Removed | Eliminated browser IP transfer |
| Blazo (`api.blazo.bg`) | Server-side / tracking link | Destination city/country, order # | Minimal | Yes | Courier agreement & N-18 verification required |
| Cloudflare CDN (`cdnjs.cloudflare.com`) | Browser (lazy on inner routes) | IP, User-Agent | Yes (IP) | Replaceable with local SVG | Standard CDN disclosure |
