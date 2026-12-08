# EmailJS Setup

## Configuration

The website sends all transactional emails through EmailJS. Verification and password-recovery codes use the existing browser SDK configuration; Worker-generated order, support, and admin messages use the EmailJS REST API.

Keep these existing values in local `Al-Warda/.env` and the frontend build environment:

- `VITE_EMAILJS_SERVICE_ID`
- `VITE_EMAILJS_TEMPLATE_ID`
- `VITE_EMAILJS_PUBLIC_KEY`

`EMAILJS_PRIVATE_KEY` is optional. If enabled in EmailJS, provide it as a Cloudflare secret, never as a `VITE_*` variable.

The Cloudflare Worker also needs the same service ID, template ID, and public key as runtime variables to send server-generated messages.

The current universal template must support these dynamic fields:

- Recipient: `{{to_email}}`
- Subject: `{{subject}}`
- Body: `{{message}}` (plain text) or `{{html}}` / `{{email_html}}`

Other useful values include `{{to_name}}`, `{{reply_to}}`, `{{code}}`, `{{orderId}}`, and `{{total}}`.

## Limits and testing

EmailJS currently documents a limit of one send request per second. The server endpoints apply additional IP and recipient rate limits. Send a test message from the privileged panel or use `POST /api/email/test` with an admin session.

Usage is recorded in Cloudflare KV and visible in the privileged services panel. The app sends transactional messages using EmailJS; no SMTP credentials are required.
