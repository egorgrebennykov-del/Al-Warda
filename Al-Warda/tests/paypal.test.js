import test from "node:test";
import assert from "node:assert/strict";
import worker from "../server/worker.js";
import { signSessionToken } from "../server/authGuard.js";
import {
  _resetPayPalTokenCacheForTests,
  refundPayPalCapture,
} from "../server/paypalService.js";

test("PayPal config endpoint never exposes PAYPAL_CLIENT_SECRET and respects PRE_LAUNCH_MODE", async () => {
  const env = {
    PAYPAL_CLIENT_ID: "sb-client-id-12345",
    PAYPAL_CLIENT_SECRET: "SUPER_SECRET_NEVER_EXPOSE",
    PAYPAL_ENVIRONMENT: "sandbox",
  };
  const res = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/config"),
    env,
    {},
  );
  assert.equal(res.status, 200);
  const raw = await res.text();
  assert.ok(!raw.includes("SUPER_SECRET_NEVER_EXPOSE"), "Client secret must NEVER appear in config response");
  const json = JSON.parse(raw);
  assert.equal(json.enabled, true);
  assert.equal(json.clientId, "sb-client-id-12345");
  assert.equal(json.currency, "EUR");
  assert.equal(json.environment, "sandbox");

  // When PRE_LAUNCH_MODE is true, PayPal is disabled
  const preRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/config"),
    { ...env, PRE_LAUNCH_MODE: "true" },
    {},
  );
  const preJson = await preRes.json();
  assert.equal(preJson.enabled, false);
});

test("PayPal capture refunds send a stable idempotency request header", async () => {
  const previousFetch = globalThis.fetch;
  _resetPayPalTokenCacheForTests();
  let refundRequest = null;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).endsWith("/v1/oauth2/token")) {
      return new Response(JSON.stringify({ access_token: "mock-token", expires_in: 3600 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    refundRequest = { url: String(url), options };
    return new Response(JSON.stringify({
      id: "REFUND-12345678",
      status: "COMPLETED",
      amount: { value: "12.34", currency_code: "EUR" },
    }), { status: 201, headers: { "Content-Type": "application/json" } });
  };
  try {
    const result = await refundPayPalCapture({
      PAYPAL_CLIENT_ID: "sandbox-client",
      PAYPAL_CLIENT_SECRET: "sandbox-secret",
      PAYPAL_ENVIRONMENT: "sandbox",
    }, {
      captureId: "CAPTURE-12345678",
      amountEur: 12.34,
      currency: "EUR",
      requestId: "return-test-idempotency-key",
    });
    assert.equal(result.refundId, "REFUND-12345678");
    assert.equal(refundRequest.options.headers["PayPal-Request-Id"], "return-test-idempotency-key");
    assert.match(refundRequest.url, /\/v2\/payments\/captures\/CAPTURE-12345678\/refund$/);
    assert.equal(JSON.parse(refundRequest.options.body).amount.value, "12.34");
  } finally {
    globalThis.fetch = previousFetch;
    _resetPayPalTokenCacheForTests();
  }
});

test("PayPal full Orders v2 lifecycle: create-order (server total + idempotency), capture-order (verified + idempotent), cancel guard, and signed webhook", async () => {
  const prevFetch = globalThis.fetch;
  _resetPayPalTokenCacheForTests();

  const env = {
    SESSION_SECRET: "test-hmac-secret-paypal",
    NHOST_GRAPHQL_URL: "https://mock-nhost.local/v1/graphql",
    NHOST_ADMIN_SECRET: "mock-nhost-admin",
    PAYPAL_CLIENT_ID: "sb-client-id-abc",
    PAYPAL_CLIENT_SECRET: "sb-secret-xyz",
    PAYPAL_ENVIRONMENT: "sandbox",
    PAYPAL_WEBHOOK_ID: "WH-TEST-999",
  };

  const token = await signSessionToken(
    { id: "buyer-1", email: "buyer@example.com", status: "user", roles: ["user"] },
    env,
  );
  const cookie = `alwarda_session=${encodeURIComponent(token)}`;

  let paypalCreateCalls = 0;
  let paypalCaptureCalls = 0;
  let lastCreatedPayPalBody = null;
  let lastUpdatedOrderContent = null;
  const webhookEventsDb = new Map();
  let failNextOrderUpdate = false;

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    // 1. PayPal OAuth2 token
    if (u === "https://api-m.sandbox.paypal.com/v1/oauth2/token") {
      return new Response(JSON.stringify({ access_token: "mock-pp-token", expires_in: 3600 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    // 2. PayPal Create Order
    if (u === "https://api-m.sandbox.paypal.com/v2/checkout/orders") {
      paypalCreateCalls += 1;
      lastCreatedPayPalBody = JSON.parse(opts.body);
      return new Response(JSON.stringify({ id: "PP-ORDER-12345678", status: "CREATED" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    }
    // 3. PayPal Capture Order
    if (u === "https://api-m.sandbox.paypal.com/v2/checkout/orders/PP-ORDER-12345678/capture") {
      paypalCaptureCalls += 1;
      const expectedVal = lastCreatedPayPalBody.purchase_units[0].amount.value;
      return new Response(
        JSON.stringify({
          id: "PP-ORDER-12345678",
          status: "COMPLETED",
          purchase_units: [
            {
              payments: {
                captures: [
                  {
                    id: "PP-CAPTURE-998877",
                    status: "COMPLETED",
                    amount: { currency_code: "EUR", value: expectedVal },
                  },
                ],
              },
            },
          ],
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      );
    }
    // 4. PayPal Verify Webhook Signature
    if (u === "https://api-m.sandbox.paypal.com/v1/notifications/verify-webhook-signature") {
      const body = JSON.parse(opts.body);
      const valid = body.transmission_sig === "VALID_SIG";
      return new Response(
        JSON.stringify({ verification_status: valid ? "SUCCESS" : "FAILURE" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    // 5. Mock Nhost GraphQL
    const body = JSON.parse(opts.body || "{}");
    if (body.query?.includes("OrderStocks")) {
      return new Response(
        JSON.stringify({
          data: {
            stocks: [{ id: 55, name: "Lattafa Khamrah", price: 40.0, in_stock: true, info: {} }],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (body.query?.includes("InsertOrder")) {
      return new Response(
        JSON.stringify({
          data: { insert_orders_in_progress_one: { id: "11111111-2222-3333-4444-555555555555" } },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (body.query?.includes("UpdateOrderContent")) {
      assert.ok(body.query.includes("$id: uuid!"), "orders_in_progress PK must use uuid!");
      if (failNextOrderUpdate) {
        failNextOrderUpdate = false;
        return new Response(JSON.stringify({ errors: [{ message: "transient DB error" }] }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
      lastUpdatedOrderContent = body.variables.content;
      return new Response(
        JSON.stringify({
          data: { update_orders_in_progress_by_pk: { id: "11111111-2222-3333-4444-555555555555" } },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (body.query?.includes("InsertPayPalWebhookEvent")) {
      const obj = body.variables.obj;
      if (webhookEventsDb.has(obj.event_id)) {
        return new Response(JSON.stringify({ errors: [{ message: "Uniqueness violation" }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      webhookEventsDb.set(obj.event_id, { ...obj });
      return new Response(
        JSON.stringify({ data: { insert_paypal_webhook_events_one: { event_id: obj.event_id, status: obj.status } } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (body.query?.includes("LookupPayPalWebhookEvent")) {
      const row = webhookEventsDb.get(body.variables.eventId) || null;
      return new Response(
        JSON.stringify({ data: { paypal_webhook_events_by_pk: row } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (body.query?.includes("ClaimFailedPayPalWebhookEvent")) {
      const row = webhookEventsDb.get(body.variables.eventId);
      if (row && row.status === "failed") {
        row.status = "processing";
        row.error_message = null;
        return new Response(
          JSON.stringify({ data: { update_paypal_webhook_events: { affected_rows: 1 } } }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({ data: { update_paypal_webhook_events: { affected_rows: 0 } } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (body.query?.includes("CompletePayPalWebhookEvent")) {
      const row = webhookEventsDb.get(body.variables.eventId);
      if (row) row.status = "processed";
      return new Response(
        JSON.stringify({ data: { update_paypal_webhook_events_by_pk: { event_id: body.variables.eventId } } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (body.query?.includes("FailPayPalWebhookEvent")) {
      const row = webhookEventsDb.get(body.variables.eventId);
      if (row) {
        row.status = "failed";
        row.error_message = body.variables.errMsg;
      }
      return new Response(
        JSON.stringify({ data: { update_paypal_webhook_events_by_pk: { event_id: body.variables.eventId } } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(JSON.stringify({ data: {} }), { status: 200 });
  };

  try {
    // 1. Create PayPal order (attacker tries price 0.01 — server must compute 40.00 * 2 = 80.00 + shipping!)
    const createPayload = {
      items: [{ id: 55, price: 0.01, quantity: 2 }],
      address: { country: "Bulgaria", countryIso: "BG", city: "Sofia", street: "Vitosha 1" },
      consents: { terms: { accepted: true, version: "1.0" } },
      idempotencyKey: "pp-idem-key-001",
    };
    const createRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify(createPayload),
      }),
      env,
      {},
    );
    assert.equal(createRes.status, 201);
    const createJson = await createRes.json();
    assert.equal(createJson.paypalOrderId, "PP-ORDER-12345678");
    assert.equal(createJson.order.paymentMethod, "paypal");
    assert.equal(createJson.order.paymentStatus, "payment_pending");
    assert.equal(createJson.order.priceSnapshot.itemsSubtotal, 80);
    assert.equal(createJson.order.paypal.orderId, "PP-ORDER-12345678");
    assert.equal(lastCreatedPayPalBody.purchase_units[0].amount.currency_code, "EUR");
    assert.equal(
      Number(lastCreatedPayPalBody.purchase_units[0].amount.value),
      createJson.order.priceSnapshot.finalTotal,
    );

    // 2. Duplicate create-order with same idempotencyKey returns 200 without calling PayPal again
    const dupCreateRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify(createPayload),
      }),
      env,
      {},
    );
    assert.equal(dupCreateRes.status, 200);
    const dupCreateJson = await dupCreateRes.json();
    assert.equal(dupCreateJson.duplicate, true);
    assert.equal(paypalCreateCalls, 1);

    // 3. Capture PayPal order -> marks payment_received & saves captureId
    const captureRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/capture-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ paypalOrderId: "PP-ORDER-12345678" }),
      }),
      env,
      {},
    );
    assert.equal(captureRes.status, 200);
    const captureJson = await captureRes.json();
    assert.equal(captureJson.order.paymentStatus, "payment_received");
    assert.equal(captureJson.order.paypal.captureId, "PP-CAPTURE-998877");
    assert.equal(lastUpdatedOrderContent.paymentStatus, "payment_received");

    // 4. Duplicate capture call returns 200 duplicate without calling PayPal capture a second time
    const dupCaptureRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/capture-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ paypalOrderId: "PP-ORDER-12345678" }),
      }),
      env,
      {},
    );
    assert.equal(dupCaptureRes.status, 200);
    assert.equal((await dupCaptureRes.json()).duplicate, true);
    assert.equal(paypalCaptureCalls, 1);

    // 5. Cannot cancel an already captured order (409)
    const cancelPaidRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/cancel-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ paypalOrderId: "PP-ORDER-12345678" }),
      }),
      env,
      {},
    );
    assert.equal(cancelPaidRes.status, 409);

    // 6. Webhook with invalid signature is rejected (401)
    const badWhRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "paypal-auth-algo": "SHA256withRSA",
          "paypal-cert-url": "https://api.sandbox.paypal.com/cert",
          "paypal-transmission-id": "tx-1",
          "paypal-transmission-sig": "INVALID_SIG",
          "paypal-transmission-time": "2026-12-03T19:00:00Z",
        },
        body: JSON.stringify({ id: "WH-EVT-1", event_type: "PAYMENT.CAPTURE.REFUNDED" }),
      }),
      env,
      {},
    );
    assert.equal(badWhRes.status, 401);

    // 7. Webhook with valid signature processes PAYMENT.CAPTURE.REFUNDED & deduplicates replay
    const validWhReq = () =>
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "paypal-auth-algo": "SHA256withRSA",
          "paypal-cert-url": "https://api.sandbox.paypal.com/cert",
          "paypal-transmission-id": "tx-2",
          "paypal-transmission-sig": "VALID_SIG",
          "paypal-transmission-time": "2026-12-03T19:05:00Z",
        },
        body: JSON.stringify({
          id: "WH-EVT-REFUND-1",
          event_type: "PAYMENT.CAPTURE.REFUNDED",
          resource: {
            id: "PP-CAPTURE-998877",
            supplementary_data: { related_ids: { order_id: "PP-ORDER-12345678" } },
          },
        }),
      });

    // 7. Failed webhook processing marks event "failed" (500), then safe retry succeeds (200) and replay returns duplicate (200)
    failNextOrderUpdate = true;
    const failedWhRes = await worker.fetch(validWhReq(), env, {});
    assert.equal(failedWhRes.status, 500);
    assert.equal(webhookEventsDb.get("WH-EVT-REFUND-1")?.status, "failed");

    const okWhRes = await worker.fetch(validWhReq(), env, {});
    assert.equal(okWhRes.status, 200);
    assert.equal(lastUpdatedOrderContent.paymentStatus, "refund");
    assert.equal(webhookEventsDb.get("WH-EVT-REFUND-1")?.status, "processed");

    const replayWhRes = await worker.fetch(validWhReq(), env, {});
    assert.equal(replayWhRes.status, 200);
    assert.equal((await replayWhRes.json()).duplicate, true);

    // 8. Concurrent in-flight webhook event ("processing") returns 409
    webhookEventsDb.set("WH-EVT-CONCURRENT", { event_id: "WH-EVT-CONCURRENT", status: "processing" });
    const concurrentRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "paypal-auth-algo": "SHA256withRSA",
          "paypal-cert-url": "https://api.sandbox.paypal.com/cert",
          "paypal-transmission-id": "tx-3",
          "paypal-transmission-sig": "VALID_SIG",
          "paypal-transmission-time": "2026-12-03T19:06:00Z",
        },
        body: JSON.stringify({
          id: "WH-EVT-CONCURRENT",
          event_type: "PAYMENT.CAPTURE.COMPLETED",
          resource: { id: "PP-CAP-2" },
        }),
      }),
      env,
      {},
    );
    assert.equal(concurrentRes.status, 409);
  } finally {
    globalThis.fetch = prevFetch;
    _resetPayPalTokenCacheForTests();
  }
});
