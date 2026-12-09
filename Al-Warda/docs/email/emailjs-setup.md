# EmailJS Setup

## Configuration

The website sends all transactional emails through the server-side EmailJS REST API. Registration verification and password-recovery codes are sent through `POST /api/email/send`, as are Worker-generated order, support, and admin messages.

Keep these non-secret EmailJS identifiers in local `Al-Warda/.env` so `scripts/generate-worker-env.js` can expose them to the Worker runtime:

- `VITE_EMAILJS_SERVICE_ID`
- `VITE_EMAILJS_TEMPLATE_ID`
- `VITE_EMAILJS_PUBLIC_KEY`

`EMAILJS_PRIVATE_KEY` is optional. If enabled in EmailJS, provide it as a Cloudflare secret, never as a `VITE_*` variable.

The Cloudflare Worker needs the same service ID, template ID, and public key as runtime variables. These values are not private credentials; `EMAILJS_PRIVATE_KEY`, if enabled, must remain a runtime secret.

The current universal template must support these dynamic fields:

- Recipient: `{{to_email}}`
- Subject: `{{subject}}`
- Body: `{{message}}` (plain text) or `{{html}}` / `{{email_html}}`

Other useful values include `{{to_name}}`, `{{reply_to}}`, `{{code}}`, `{{orderId}}`, and `{{total}}`.

## Verification email branding in the EmailJS dashboard

Set the existing template fields to:

- **To Email:** `{{to_email}}`
- **Subject:** `{{subject}}` (remove any fixed `Contact Us:` prefix)
- **From Name:** the fixed text `Al-Warda Parfumes`
- **From Email:** keep the verified default sender address configured for the EmailJS service; never use the recipient's address here
- **Reply To:** `{{reply_to}}` (support replies go to `alwardaperf@gmail.com`; do not use `{{email}}`, which sends replies back to the customer)
- **HTML body:** `{{{email_html}}}` so EmailJS renders the branded HTML rather than the plain-text `{{message}}`

The verification email HTML is generated server-side in the site's dark-and-gold style and passed in `email_html`. The signup screen and email remind customers to check Spam/Junk. The Gmail sender avatar is controlled by the Google account profile for `alwardaperf@gmail.com`, not by the email HTML or application code. Set the Al-Warda logo as that account's profile photo. The application also includes the logo in the email body.

Template styling does not control Gmail's spam classification. For better deliverability, use a sender address on a domain you control and complete the provider's domain verification plus SPF/DKIM setup. If you keep the Gmail sender, use the verified Gmail connection configured in EmailJS; changing the logo or HTML alone will not make the message leave Spam.

Verification and password-recovery messages use the visitor's selected interface language. Registration verification codes are limited to **3 sends per normalized email address per UTC calendar day**. Production enforces this using `SESSION_REVOCATION_KV` and fails closed if the binding is unavailable. The signup screen and verification email remind customers to check Spam/Junk if the message is missing.

## Limits and testing

EmailJS currently documents a limit of one send request per second. The server endpoints apply additional IP and recipient rate limits. Send a test message from the privileged panel or use `POST /api/email/test` with an admin session.

Usage is recorded in Cloudflare KV and visible in the privileged services panel. The app sends transactional messages using EmailJS; no SMTP credentials are required.
