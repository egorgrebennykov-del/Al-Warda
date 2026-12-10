# Manual database and storage setup

## Return/refund management

`003_return_refund_management.sql` targets the real `public.orders` / `public.order_items` tables (it never creates `orders_in_progress` and never modifies orders or payments). It is re-runnable: empty return_* tables left by an older orders_in_progress/order_item_index version are recreated, non-empty ones abort the run. It is a reviewed migration artifact only. It has
not been applied. Do not run it against production without owner approval; apply
to a staging database first and verify rollback conditions before proceeding.

After applying it to staging:

1. Track `return_requests`, `return_request_items`, `return_request_events`,
   `return_refund_attempts`, `return_attachments`, and `return_email_outbox` in
   Hasura.
2. Keep table permissions unavailable to anonymous and customer browser roles.
   The Worker currently uses its server-only Hasura admin secret for these
   operations; never expose that secret or create public GraphQL access.
3. Configure relationships before enabling the Worker routes:
   - `return_requests.order` → `orders` via `order_id`; `return_request_items.order_item` → `order_items` via `order_item_id`; also track `orders` and `order_items` themselves (root fields read by the Worker)
   - `return_request_items`, `return_request_events`, `return_refund_attempts`,
     `return_attachments`, and `return_email_outbox` as array relationships
     from `return_requests` using `return_request_id`
   - each child table's object relationship back to `return_requests`
4. Verify the append-only event trigger and item quantity guard in staging.
   Run tests against a mocked GraphQL endpoint; never use customer/payment
   records as test fixtures.

## Private evidence

Create a **private** Cloudflare R2 bucket (recommended name:
`al-warda-return-evidence`) with public access disabled, then configure the
Worker binding `RETURN_EVIDENCE_BUCKET`. Add the R2 binding in the Cloudflare
dashboard or in the deployment config only after the bucket is created and
reviewed. No binding exists in the checked-in `wrangler.jsonc`; until this
manual setup is done, evidence uploads/downloads fail closed with HTTP 503.
Objects are stored under opaque `returns/<request UUID>/<random ID>.<ext>`
keys and are served only through ownership-checked Worker routes. Do not enable
public bucket URLs, public custom domains, or directory listing.

## PayPal and email

- Configure the PayPal webhook endpoint to deliver signed
  `PAYMENT.CAPTURE.REFUNDED` events to `/api/payments/paypal/webhook`. Keep the
  matching webhook ID in the appropriate sandbox/live Worker secret. Refund
  calls must remain server-side and use the persisted attempt idempotency key.
- Configure the existing EmailJS service/template and ensure its approved
  template accepts the `subject`, `html`, and `text` parameters. Return shipping
  instructions use the `return_shipping_instructions` template through the same
  provider; no new EmailJS secret is added.
- Configure a return address, recipient, carrier/service, shipping-cost
  responsibility, packaging instructions, and explicit confirmation that the
  service accepts perfumes before approving a return or issuing withdrawal
  instructions. Do not invent carrier terms or tell customers to misdeclare
  parcel contents. Withdrawal instructions are not gated on discretionary
  approval once arrangements are configured.
- The Worker stores authenticated customers' manually selected interface
  language in `SESSION_REVOCATION_KV` under
  `customer-email-language:<user UUID>`. The return email resolves this saved
  preference server-side (`en`, `bg`, `ru`, `ro`, `el`, or `hu`; default `en`)
  and records recipient, language, template, attempts, delivery status, and
  error in `return_email_outbox`. The admin return details show the status and
  allow retry only for failed sends. Previewing a message does not send it.
- Test only against mocked PayPal and database APIs in automated tests. Sandbox
  integration and any live refund are separate owner-approved operational
  activities; this implementation does not execute them.

## Legal / launch review

Have Bulgarian/EU consumer-law counsel verify online withdrawal functionality,
the Bulgarian implementation effective date, refund deadlines and outbound
standard-delivery allocation, return-shipping instructions, defective-goods
remedies, and any sealed-goods exception before production. Missing delivery
timestamps are flagged for admin review; they are not treated as proof that a
withdrawal is late. Do not apply a blanket exclusion to opened perfume.

