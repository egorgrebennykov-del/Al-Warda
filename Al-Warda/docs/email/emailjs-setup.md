# EmailJS Setup

## Configuration

The website sends verification, password recovery, order, support, and admin emails through the server-side EmailJS REST API.

Configure these values in local `Al-Warda/.env` and as Cloudflare Worker runtime variables:

- `VITE_EMAILJS_SERVICE_ID`
- `VITE_EMAILJS_TEMPLATE_ID`
- `VITE_EMAILJS_PUBLIC_KEY`

`EMAILJS_PRIVATE_KEY` is optional. If enabled in EmailJS, provide it as a Cloudflare secret, never as a `VITE_*` variable.

The current universal template must support these dynamic fields:

- Recipient: `{{to_email}}`
- Subject: `{{subject}}`
- Body: `{{message}}` (plain text) or `{{html}}` / `{{email_html}}`

Other useful values include `{{to_name}}`, `{{reply_to}}`, `{{code}}`, `{{orderId}}`, and `{{total}}`.

## Limits and testing

EmailJS currently documents a limit of one send request per second. The server endpoints apply additional IP and recipient rate limits. Send a test message from the privileged panel or use `POST /api/email/test` with an admin session.

Usage is recorded in Cloudflare KV and visible in the privileged services panel. The app sends transactional messages using EmailJS; no SMTP credentials are required.
