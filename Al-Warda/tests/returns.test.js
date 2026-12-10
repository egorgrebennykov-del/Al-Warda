import test from "node:test";
import assert from "node:assert/strict";
import worker from "../server/worker.js";
import { signSessionToken } from "../server/authGuard.js";
import {
  reconcilePayPalReturnWebhook,
  returnManagementInternals,
} from "../server/returnsService.js";
import { _resetPayPalTokenCacheForTests } from "../server/paypalService.js";

const BASE = "https://al-warda.egor-grebennykov.workers.dev";
const ORDER_ID = "11111111-2222-4333-8444-555555555555";
const USER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const ORDER_ITEM_ID = "77777777-1111-4222-8333-444444444444";

// Database mock for public.orders / public.order_items (GraphQL introspection + reads).
const ORDER_COLUMNS = [
  "id", "user_id", "status", "created_at", "order_number", "customer_email", "customer_name",
  "currency", "subtotal", "total_amount", "shipping_cost", "payment_method", "payment_status",
  "paypal_capture_id", "delivered_at",
];
const ORDER_ITEM_COLUMNS = ["id", "order_id", "product_id", "product_name", "quantity", "unit_price"];
function orderDatabaseData(query, order) {
  if (query.includes('__type(name: "orders")')) {
    return { __type: { fields: ORDER_COLUMNS.map((name) => ({ name })) } };
  }
  if (query.includes('__type(name: "order_items")')) {
    return { __type: { fields: ORDER_ITEM_COLUMNS.map((name) => ({ name })) } };
  }
  if (query.includes("ReturnOrderItems")) {
    const items = order?.content?.items || [];
    return {
      order_items: items.map((item, index) => ({
        id: index === 0 ? ORDER_ITEM_ID : `77777777-1111-4222-8333-44444444444${index}`,
        order_id: order.id,
        product_id: item.id,
        product_name: item.name,
        quantity: item.quantity,
        unit_price: item.price,
      })),
    };
  }
  if (query.includes("ReturnOrders")) {
    if (!order) return { orders: [] };
    const c = order.content || {};
    const delivered = (c.statusHistory || []).find((event) => event.status === "delivered");
    return {
      orders: [{
        id: order.id,
        user_id: order.user_id,
        status: order.status,
        created_at: order.created_at,
        order_number: c.orderNumber,
        customer_email: c.address?.email,
        customer_name: c.address?.recipientName,
        currency: c.priceSnapshot?.currency,
        subtotal: c.priceSnapshot?.itemsSubtotal,
        total_amount: c.priceSnapshot?.finalTotal,
        shipping_cost: c.priceSnapshot?.shippingCost,
        payment_method: c.paymentMethod,
        payment_status: c.paymentStatus,
        paypal_capture_id: c.paypal?.captureId,
        delivered_at: delivered?.at,
      }],
    };
  }
  return null;
}

function makeEnv() {
  const values = new Map();
  return {
    SESSION_SECRET: "returns-test-session-secret",
    NHOST_GRAPHQL_URL: "https://mock-nhost.local/v1/graphql",
    NHOST_ADMIN_SECRET: "mock-admin-secret",
    SESSION_REVOCATION_KV: {
      async get(key) { return values.get(key) || null; },
      async put(key, value) { values.set(key, String(value)); },
      async delete(key) { values.delete(key); },
      values,
    },
  };
}

const SHIPPING_DETAILS = {
  recipientName: "Al-Warda Returns",
  returnAddress: "1 Rose Street\nSofia, Bulgaria",
  returnPhone: "+359 2 123 4567",
  shippingMethod: "Carrier approved service",
  shippingCostResponsibility: "customer",
  packagingInstructions: "Place the parcel at the counter.",
  carrierAcceptsPerfume: true,
};

function shippingRequestRow({ requestType = "defective", status = "submitted" } = {}) {
  return {
    id: "bbbbbbbb-1111-4222-8333-444444444444",
    return_reference: "RET-2026-ABCDEF",
    order_id: ORDER_ID,
    customer_id: USER_ID,
    customer_email: "old-order-email@example.test",
    customer_name: "Order Snapshot",
    request_type: requestType,
    status,
    order_number: "AW-123456",
    currency: "EUR",
    requested_refund_amount: 20,
    return_request_items: [{
      id: "dddddddd-1111-4222-8333-444444444444",
      order_item_id: ORDER_ITEM_ID,
      product_id: "product-1",
      product_name: "Raghba",
      quantity: 1,
      approved_quantity: 1,
      unit_price: 20,
      requested_refund_amount: 20,
    }],
    return_request_events: [],
    return_attachments: [],
    return_refund_attempts: [],
    return_shipping_recipient: null,
    return_shipping_address: null,
    return_shipping_phone: null,
    return_shipping_method: null,
    return_shipping_cost_responsibility: null,
    return_packaging_instructions: "",
    return_carrier_accepts_perfume: false,
  };
}

function installShippingEmailMock({ env, requestRow, providerFailures = 0, expectedLanguage = "ro" }) {
  const calls = [];
  let outbox = null;
  let providerCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) === env.NHOST_GRAPHQL_URL) {
      const body = JSON.parse(options.body || "{}");
      const query = body.query || "";
      calls.push({ query, variables: body.variables || {} });
      let data = {};
      if (query.includes("ReturnRequestById")) {
        data = { return_requests_by_pk: { ...requestRow } };
      } else if (query.includes("CurrentReturnCustomer")) {
        data = { app_user: [{ email: "registered@example.test", firstname: "Amina", lastname: "Rose" }] };
      } else if (query.includes("UpdateReturnRequest")) {
        Object.assign(requestRow, body.variables.fields);
        data = { update_return_requests: { affected_rows: 1 } };
      } else if (query.includes("AddReturnEvent")) {
        data = { insert_return_request_events_one: { id: `event-${calls.length}` } };
      } else if (query.includes("AddReturnAttachment")) {
        data = {
          insert_return_attachments_one: {
            id: "ffffeeee-1111-4222-8333-444444444444",
            ...body.variables.object,
          },
        };
      } else if (query.includes("QueueReturnShippingEmail")) {
        if (outbox) {
          return new Response(JSON.stringify({ errors: [{ message: "Uniqueness violation" }] }), { status: 200 });
        }
        outbox = { id: "eeeeeeee-1111-4222-8333-444444444444", ...body.variables.object };
        data = { insert_return_email_outbox_one: outbox };
      } else if (query.includes("RetryReturnShippingEmail")) {
        if (!outbox || outbox.delivery_status !== "failed") {
          data = { update_return_email_outbox: { affected_rows: 0 } };
        } else {
          Object.assign(outbox, body.variables.fields);
          outbox.attempts = Number(outbox.attempts || 0) + 1;
          data = { update_return_email_outbox: { affected_rows: 1 } };
        }
      } else if (query.includes("FinishReturnShippingEmail")) {
        Object.assign(outbox, body.variables.fields);
        data = { update_return_email_outbox: { affected_rows: 1 } };
      } else if (query.includes("ReturnShippingEmail")) {
        data = { return_email_outbox: outbox ? [{ ...outbox }] : [] };
      }
      return new Response(JSON.stringify({ data }), { status: 200 });
    }
    if (String(url) === "https://api.emailjs.com/api/v1.0/email/send") {
      providerCalls += 1;
      const payload = JSON.parse(options.body);
      assert.equal(payload.template_params.to_email, "registered@example.test");
      assert.equal(payload.template_params.template_name, "return_shipping_instructions");
      assert.match(payload.template_params.email_html, new RegExp(`lang="${expectedLanguage}"`));
      if (providerCalls <= providerFailures) return new Response("EmailJS error", { status: 502 });
      return new Response("OK", { status: 200 });
    }
    throw new Error(`Unexpected external request: ${String(url)}`);
  };
  return {
    calls,
    get outbox() { return outbox; },
    get providerCalls() { return providerCalls; },
    setExpectedLanguage(language) { expectedLanguage = language; },
  };
}

async function customerCookie(env, id = USER_ID) {
  const token = await signSessionToken(
    { id, email: "customer@example.test", status: "user", roles: ["user"] },
    env,
  );
  return `alwarda_session=${encodeURIComponent(token)}`;
}

function orderRow(overrides = {}) {
  return {
    id: ORDER_ID,
    created_at: "2026-10-01T10:00:00.000Z",
    user_id: USER_ID,
    status: "delivered",
    content: {
      orderNumber: "AW-123456",
      paymentMethod: "cash_on_delivery",
      address: { email: "customer@example.test", recipientName: "Test Customer" },
      statusHistory: [{ status: "delivered", at: new Date().toISOString() }],
      items: [{ id: "product-1", name: "Test perfume", quantity: 2, price: 20 }],
      priceSnapshot: { currency: "EUR", itemsSubtotal: 40, finalTotal: 44, shippingCost: 4 },
    },
    ...overrides,
  };
}

function graphqlMock({ order = orderRow(), getOrder = null, requests = [], updateAffectedRows = 1 } = {}) {
  const calls = [];
  const fetchMock = async (url, options = {}) => {
    assert.equal(String(url), "https://mock-nhost.local/v1/graphql", "only mocked database requests are permitted");
    const body = JSON.parse(options.body || "{}");
    calls.push(body);
    const query = body.query || "";
    let data = {};
    const orderData = orderDatabaseData(query, getOrder ? getOrder() : order);
    if (orderData) {
      data = orderData;
    } else if (query.includes("ExistingReturnIdempotency")) {
      data = { return_requests: requests.filter((item) => item.idempotency_key === body.variables.key) };
    } else if (query.includes("ExistingReturnItems")) {
      data = { return_requests: [] };
    } else if (query.includes("CreateReturnRequest")) {
      const object = body.variables.object;
      const saved = {
        id: "bbbbbbbb-1111-4222-8333-444444444444",
        return_reference: object.return_reference,
        ...object,
      };
      requests.push(saved);
      data = { insert_return_requests_one: saved };
    } else if (query.includes("CreateReturnItems")) {
      data = { insert_return_request_items: { affected_rows: body.variables.objects.length } };
    } else if (query.includes("UpdateReturnRequest")) {
      data = { update_return_requests: { affected_rows: updateAffectedRows } };
    } else if (query.includes("AddReturnEvent")) {
      data = { insert_return_request_events_one: { id: "cccccccc-1111-4222-8333-444444444444" } };
    } else if (query.includes("ReturnRequestById")) {
      data = { return_requests_by_pk: {
        id: "bbbbbbbb-1111-4222-8333-444444444444",
        return_reference: "RET-2026-ABCDEF",
        order_id: ORDER_ID,
        customer_id: USER_ID,
        customer_email: "customer@example.test",
        customer_name: "Test Customer",
        request_type: "withdrawal",
        status: "submitted",
        return_request_items: [],
        return_request_events: [],
        return_attachments: [],
        return_refund_attempts: [],
      } };
    }
    return new Response(JSON.stringify({ data }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  return { fetchMock, calls };
}

function refundFixture({
  providerStatus = "COMPLETED",
  providerHttpStatus = 201,
  captureId = "CAPTURE-12345678",
  priorRefunds = [],
  approvedAmount = 20,
  itemQuantity = 1,
} = {}) {
  const requestId = "bbbbbbbb-1111-4222-8333-444444444444";
  const requestRow = {
    id: requestId,
    return_reference: "RET-2026-ABCDEF",
    order_id: ORDER_ID,
    customer_id: USER_ID,
    customer_email: "customer@example.test",
    customer_name: "Test Customer",
    request_type: "withdrawal",
    status: "received",
    order_number: "AW-123456",
    currency: "EUR",
    requested_refund_amount: approvedAmount,
    approved_refund_amount: approvedAmount,
    refund_status: "not_started",
    return_request_items: [{
      id: "dddddddd-1111-4222-8333-444444444444",
      order_item_id: ORDER_ITEM_ID,
      product_id: "product-1",
      product_name: "Test perfume",
      quantity: itemQuantity,
      approved_quantity: itemQuantity,
      unit_price: 20,
      requested_refund_amount: 20 * itemQuantity,
    }],
    return_request_events: [],
    return_attachments: [],
    return_refund_attempts: [],
  };
  const order = orderRow({
    content: {
      ...orderRow().content,
      paymentMethod: "paypal",
      paymentStatus: "payment_received",
      paypal: { captureId },
      priceSnapshot: { currency: "EUR", itemsSubtotal: 40, finalTotal: 44, shippingCost: 4 },
    },
  });
  const attempts = [...priorRefunds];
  const events = [];
  let refundCalls = 0;
  let paypalRequest = null;
  const fetchMock = async (url, options = {}) => {
    const urlString = String(url);
    if (urlString === "https://mock-nhost.local/v1/graphql") {
      const body = JSON.parse(options.body || "{}");
      const query = body.query || "";
      let data = {};
      if (query.includes("ReturnRequestById")) {
        data = { return_requests_by_pk: { ...requestRow, return_request_events: [...events] } };
      } else if (orderDatabaseData(query, order)) {
        data = orderDatabaseData(query, order);
      } else if (query.includes("CaptureRefunds")) {
        data = { return_refund_attempts: attempts.filter((item) => item.capture_id === body.variables.captureId && ["pending", "completed", "reconciliation_required"].includes(item.status)) };
      } else if (query.includes("BeginReturnRefund")) {
        const obj = body.variables.object;
        if (attempts.some((item) => item.capture_id === obj.capture_id && ["pending", "reconciliation_required"].includes(item.status))) {
          return new Response(JSON.stringify({ errors: [{ message: "Uniqueness violation" }] }), { status: 200 });
        }
        const attempt = { id: "eeeeeeee-1111-4222-8333-444444444444", ...obj };
        attempts.push(attempt);
        data = { insert_return_refund_attempts_one: attempt };
      } else if (query.includes("UpdateReturnRequest")) {
        Object.assign(requestRow, body.variables.fields);
        data = { update_return_requests: { affected_rows: 1 } };
      } else if (query.includes("UpdateReturnRefundStatus")) {
        requestRow.refund_status = body.variables.refundStatus;
        data = { update_return_requests_by_pk: { id: requestId } };
      } else if (query.includes("AddReturnEvent")) {
        events.push({ id: `event-${events.length}`, ...body.variables.object, created_at: new Date().toISOString() });
        data = { insert_return_request_events_one: { id: `event-${events.length}` } };
      } else if (query.includes("FinishReturnRefund")) {
        const attempt = attempts.find((item) => item.id === body.variables.id);
        Object.assign(attempt, {
          status: body.variables.status,
          paypal_refund_id: body.variables.refundId,
          provider_response: body.variables.response,
          error_message: body.variables.error,
        });
        data = { update_return_refund_attempts_by_pk: { id: attempt.id } };
      }
      return new Response(JSON.stringify({ data }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (urlString === "https://api-m.sandbox.paypal.com/v1/oauth2/token") {
      return new Response(JSON.stringify({ access_token: "mock-returns-token", expires_in: 3600 }), { status: 200 });
    }
    if (urlString.endsWith("/v2/payments/captures/" + encodeURIComponent(captureId) + "/refund")) {
      refundCalls += 1;
      paypalRequest = { options, url: urlString };
      const payload = providerHttpStatus >= 400
        ? { message: "Mock PayPal rejection" }
        : { id: "REFUND-12345678", status: providerStatus, amount: { value: "20.00", currency_code: "EUR" } };
      return new Response(JSON.stringify(payload), { status: providerHttpStatus });
    }
    throw new Error(`Unexpected external request in mocked test: ${urlString}`);
  };
  return { requestId, requestRow, attempts, events, fetchMock, get refundCalls() { return refundCalls; }, get paypalRequest() { return paypalRequest; } };
}

test("return state machine rejects illegal transitions and image validation checks signatures", () => {
  assert.equal(returnManagementInternals.validTransition("submitted", "under_review"), true);
  assert.equal(returnManagementInternals.validTransition("submitted", "refunded"), false);
  assert.equal(returnManagementInternals.validTransition("refunded", "closed"), true);
  assert.equal(returnManagementInternals.detectImage(new Uint8Array([0xff, 0xd8, 0xff])), "image/jpeg");
  assert.equal(returnManagementInternals.detectImage(new Uint8Array([1, 2, 3])), "");
});

test("withdrawal deadline uses the delivery country's local calendar day", () => {
  const deliveredAt = new Date("2026-10-01T22:30:00.000Z");
  const deadline = returnManagementInternals.getWithdrawalDeadline({
    content: { address: { countryIso: "BG" } },
  }, deliveredAt);
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Sofia",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(deadline);
  const dateValues = Object.fromEntries(dateParts.map((part) => [part.type, part.value]));
  assert.equal(`${dateValues.year}-${dateValues.month}-${dateValues.day}`, "2026-10-16");
  assert.equal(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Sofia",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(deadline), "23:59");
});

test("customer can submit a reason-free withdrawal; duplicate key returns the existing request", async () => {
  const previousFetch = globalThis.fetch;
  const env = makeEnv();
  const requests = [];
  const { fetchMock, calls } = graphqlMock({ requests });
  globalThis.fetch = fetchMock;
  try {
    const cookie = await customerCookie(env);
    const payload = {
      orderId: ORDER_ID,
      requestType: "withdrawal",
      description: "",
      items: [{ orderItemId: ORDER_ITEM_ID, quantity: 1 }],
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    };
    const invoke = () =>
      worker.fetch(new Request(`${BASE}/api/returns`, {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json", Origin: BASE },
        body: JSON.stringify(payload),
      }), env, {});
    const first = await invoke();
    assert.equal(first.status, 201);
    const result = await first.json();
    assert.equal(result.request.status, "submitted");
    assert.equal(result.request.request_type, "withdrawal");
    assert.equal(result.request.requested_refund_amount, 20);
    assert.equal(calls.some((call) => call.query.includes("CreateReturnItems")), true);
    const itemCall = calls.find((call) => call.query.includes("CreateReturnItems"));
    assert.equal(itemCall.variables.objects[0].order_item_id, ORDER_ITEM_ID);
    assert.equal("order_item_index" in itemCall.variables.objects[0], false);
    assert.equal(calls.some((call) => /orders_in_progress/.test(call.query)), false, "returns must not read orders_in_progress");
    assert.equal(calls.some((call) => /\border_items\(/.test(call.query)), true, "purchased lines come from order_items");

    const duplicate = await invoke();
    assert.equal(duplicate.status, 200);
    assert.equal((await duplicate.json()).duplicate, true);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("return API rejects foreign orders, unknown line items, excessive quantities, and expired withdrawal periods", async () => {
  const previousFetch = globalThis.fetch;
  const env = makeEnv();
  let currentOrder = orderRow();
  const { fetchMock } = graphqlMock({ getOrder: () => currentOrder });
  globalThis.fetch = fetchMock;
  try {
    const cookie = await customerCookie(env);
    const invoke = async (payload) => {
      const res = await worker.fetch(new Request(`${BASE}/api/returns`, {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json", Origin: BASE },
        body: JSON.stringify({
          orderId: ORDER_ID,
          requestType: "withdrawal",
          items: [{ orderItemId: ORDER_ITEM_ID, quantity: 1 }],
          idempotencyKey: crypto.randomUUID(),
          ...payload,
        }),
      }), env, {});
      return { status: res.status, data: await res.json() };
    };

    currentOrder = orderRow({ user_id: "99999999-2222-4333-8444-555555555555" });
    assert.equal((await invoke({})).status, 404);
    currentOrder = orderRow();
    assert.equal((await invoke({ items: [{ orderItemId: "77777777-1111-4222-8333-999999999999", quantity: 1 }] })).status, 400);
    assert.equal((await invoke({ items: [{ orderItemId: ORDER_ITEM_ID, quantity: 3 }] })).status, 400);
    currentOrder = orderRow({
      content: {
        ...orderRow().content,
        statusHistory: [{ status: "delivered", at: "2026-10-01T10:00:00.000Z" }],
      },
    });
    const expired = await invoke({});
    assert.equal(expired.status, 400);
    assert.match(expired.data.error, /expired/i);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("admin transitions are authorized, validated, and append an admin audit event", async () => {
  const previousFetch = globalThis.fetch;
  const env = makeEnv();
  const { fetchMock, calls } = graphqlMock();
  globalThis.fetch = fetchMock;
  try {
    const token = await signSessionToken(
      { id: USER_ID, email: "admin@example.test", status: "privileged", roles: ["admin"] },
      env,
    );
    const headers = {
      cookie: `alwarda_session=${encodeURIComponent(token)}`,
      "Content-Type": "application/json",
      Origin: BASE,
    };
    const actionUrl = `${BASE}/api/admin/returns/bbbbbbbb-1111-4222-8333-444444444444/action`;
    const underReview = await worker.fetch(new Request(actionUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "under_review" }),
    }), env, {});
    assert.equal(underReview.status, 200);
    const updateCall = calls.find((call) => call.query.includes("UpdateReturnRequest"));
    assert.equal(updateCall.variables.fields.status, "under_review");
    const eventCall = calls.find((call) => call.query.includes("AddReturnEvent"));
    assert.equal(eventCall.variables.object.actor_type, "admin");
    assert.equal(eventCall.variables.object.new_status, "under_review");

    const rejectedWithoutBasis = await worker.fetch(new Request(actionUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "reject", reason: "Please contact support." }),
    }), env, {});
    assert.equal(rejectedWithoutBasis.status, 400);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("admin transition detects stale status and does not append a misleading audit event", async () => {
  const previousFetch = globalThis.fetch;
  const env = makeEnv();
  const { fetchMock, calls } = graphqlMock({ updateAffectedRows: 0 });
  globalThis.fetch = fetchMock;
  try {
    const token = await signSessionToken(
      { userId: USER_ID, role: "admin", exp: Math.floor(Date.now() / 1000) + 3600 },
      env.SESSION_SECRET,
    );
    const response = await worker.fetch(new Request(`${BASE}/api/admin/returns/bbbbbbbb-1111-4222-8333-444444444444/action`, {
      method: "POST",
      headers: {
        cookie: `alwarda_session=${encodeURIComponent(token)}`,
        "Content-Type": "application/json",
        Origin: BASE,
      },
      body: JSON.stringify({ action: "under_review" }),
    }), env, {});
    assert.equal(response.status, 409);
    assert.equal(calls.some((call) => call.query.includes("AddReturnEvent")), false);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("admin PayPal refund is server-priced, idempotent, and confirmation states remain honest", async () => {
  const previousFetch = globalThis.fetch;
  const env = {
    ...makeEnv(),
    PAYPAL_CLIENT_ID: "sandbox-client",
    PAYPAL_CLIENT_SECRET: "sandbox-secret",
    PAYPAL_ENVIRONMENT: "sandbox",
  };
  const token = await signSessionToken(
    { id: USER_ID, email: "admin@example.test", status: "privileged", roles: ["admin"] },
    env,
  );
  const url = `${BASE}/api/admin/returns/bbbbbbbb-1111-4222-8333-444444444444/action`;
  const invoke = () => worker.fetch(new Request(url, {
    method: "POST",
    headers: {
      cookie: `alwarda_session=${encodeURIComponent(token)}`,
      "Content-Type": "application/json",
      Origin: BASE,
    },
    body: JSON.stringify({ action: "refund", amount: 0.01 }),
  }), env, {});
  try {
    const partial = refundFixture();
    globalThis.fetch = partial.fetchMock;
    _resetPayPalTokenCacheForTests();
    const completed = await invoke();
    assert.equal(completed.status, 200);
    const completedJson = await completed.json();
    assert.equal(completedJson.refundStatus, "completed");
    assert.equal(partial.refundCalls, 1);
    assert.equal(partial.paypalRequest.options.headers["PayPal-Request-Id"].startsWith("return-"), true);
    assert.equal(JSON.parse(partial.paypalRequest.options.body).amount.value, "20.00");
    assert.equal(partial.paypalRequest.url.includes("CAPTURE-12345678"), true);

    const duplicate = await invoke();
    assert.equal(duplicate.status, 409);
    assert.equal(partial.refundCalls, 1);

    const full = refundFixture({ approvedAmount: 44, itemQuantity: 2 });
    globalThis.fetch = full.fetchMock;
    _resetPayPalTokenCacheForTests();
    const fullResponse = await invoke();
    assert.equal(fullResponse.status, 200);
    assert.equal(full.refundCalls, 1);
    assert.equal(JSON.parse(full.paypalRequest.options.body).amount.value, "44.00");
  } finally {
    globalThis.fetch = previousFetch;
    _resetPayPalTokenCacheForTests();
  }
});

test("PayPal pending, rejected, invalid-capture, and over-balance outcomes never claim an unconfirmed refund", async () => {
  const previousFetch = globalThis.fetch;
  const env = {
    ...makeEnv(),
    PAYPAL_CLIENT_ID: "sandbox-client",
    PAYPAL_CLIENT_SECRET: "sandbox-secret",
    PAYPAL_ENVIRONMENT: "sandbox",
  };
  const token = await signSessionToken(
    { id: USER_ID, email: "admin@example.test", status: "privileged", roles: ["admin"] },
    env,
  );
  const url = `${BASE}/api/admin/returns/bbbbbbbb-1111-4222-8333-444444444444/action`;
  const invoke = () => worker.fetch(new Request(url, {
    method: "POST",
    headers: {
      cookie: `alwarda_session=${encodeURIComponent(token)}`,
      "Content-Type": "application/json",
      Origin: BASE,
    },
    body: JSON.stringify({ action: "refund" }),
  }), env, {});
  try {
    const pending = refundFixture({ providerStatus: "PENDING" });
    globalThis.fetch = pending.fetchMock;
    _resetPayPalTokenCacheForTests();
    const pendingResponse = await invoke();
    assert.equal(pendingResponse.status, 200);
    assert.equal((await pendingResponse.json()).refundStatus, "pending");
    assert.equal(pending.requestRow.status, "refund_processing");
    assert.notEqual(pending.requestRow.status, "refunded");

    const rejected = refundFixture({ providerHttpStatus: 422 });
    globalThis.fetch = rejected.fetchMock;
    _resetPayPalTokenCacheForTests();
    const rejectedResponse = await invoke();
    assert.equal(rejectedResponse.status, 502);
    assert.equal(rejected.requestRow.refund_status, "failed");
    assert.notEqual(rejected.requestRow.status, "refunded");

    const invalidCapture = refundFixture({ captureId: "bad" });
    globalThis.fetch = invalidCapture.fetchMock;
    _resetPayPalTokenCacheForTests();
    const invalidResponse = await invoke();
    assert.equal(invalidResponse.status, 502);
    assert.equal(invalidCapture.refundCalls, 0);
    assert.equal(invalidCapture.requestRow.status, "refund_processing");

    const overBalance = refundFixture({
      priorRefunds: [{
        id: "prior-refund",
        capture_id: "CAPTURE-12345678",
        amount: 30,
        status: "completed",
      }],
    });
    globalThis.fetch = overBalance.fetchMock;
    _resetPayPalTokenCacheForTests();
    const overResponse = await invoke();
    assert.equal(overResponse.status, 409);
    assert.equal(overBalance.refundCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
    _resetPayPalTokenCacheForTests();
  }
});

test("signed PayPal refund webhook reconciliation completes only a matching pending return attempt", async () => {
  const previousFetch = globalThis.fetch;
  const env = makeEnv();
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    assert.equal(String(url), env.NHOST_GRAPHQL_URL);
    const body = JSON.parse(options.body);
    calls.push(body);
    if (body.query.includes("PendingReturnRefundByCapture")) {
      return new Response(JSON.stringify({
        data: {
          return_refund_attempts: [{
            id: "eeeeeeee-1111-4222-8333-444444444444",
            return_request_id: "bbbbbbbb-1111-4222-8333-444444444444",
            paypal_refund_id: "REFUND-12345678",
            amount: 20,
            currency: "EUR",
          }],
        },
      }), { status: 200 });
    }
    if (body.query.includes("ReturnByRefundAttempt")) {
      return new Response(JSON.stringify({
        data: {
          return_requests_by_pk: {
            id: "bbbbbbbb-1111-4222-8333-444444444444",
            return_reference: "RET-2026-ABCDEF",
            order_id: ORDER_ID,
            customer_id: USER_ID,
            customer_email: "customer@example.test",
            customer_name: "Test Customer",
            status: "refund_processing",
            order_number: "AW-123456",
            currency: "EUR",
          },
        },
      }), { status: 200 });
    }
    return new Response(JSON.stringify({ data: {} }), { status: 200 });
  };
  try {
    const result = await reconcilePayPalReturnWebhook(env, {
      event_type: "PAYMENT.CAPTURE.REFUNDED",
      resource: { id: "CAPTURE-12345678" },
    });
    assert.deepEqual(result, { matched: true, requestUpdated: true });
    assert.equal(calls.some((call) => call.query.includes("MarkReturnRefundedFromWebhook")), true);
    assert.equal(calls.some((call) => call.query.includes("AddReturnEvent")), true);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("guest return access and legacy order-only admin mutation fail closed", async () => {
  const env = makeEnv();
  const anonymous = await worker.fetch(
    new Request(`${BASE}/api/returns`, { headers: { Origin: BASE } }),
    env,
    {},
  );
  assert.equal(anonymous.status, 401);

  const adminToken = await signSessionToken(
    { id: USER_ID, email: "admin@example.test", status: "privileged", roles: ["admin"] },
    env,
  );
  const previousFetch = globalThis.fetch;
  let externalCalls = 0;
  globalThis.fetch = async () => {
    externalCalls += 1;
    throw new Error("No database/payment calls expected");
  };
  try {
    const legacy = await worker.fetch(
      new Request(`${BASE}/api/admin/returns/action`, {
        method: "POST",
        headers: {
          cookie: `alwarda_session=${encodeURIComponent(adminToken)}`,
          "Content-Type": "application/json",
          Origin: BASE,
        },
        body: JSON.stringify({ orderId: ORDER_ID, action: "full_refund" }),
      }),
      env,
      {},
    );
    assert.equal(legacy.status, 410);
    assert.equal(externalCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("admin returns reports the Hasura setup prerequisite when return tables are not tracked", async () => {
  const env = makeEnv();
  const adminToken = await signSessionToken(
    { id: USER_ID, email: "admin@example.test", status: "privileged", roles: ["admin"] },
    env,
  );
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.equal(String(url), env.NHOST_GRAPHQL_URL);
    return new Response(JSON.stringify({
      errors: [{ message: "field 'return_requests' not found in type: 'query_root'" }],
    }), { status: 200 });
  };
  try {
    const result = await worker.fetch(new Request(`${BASE}/api/admin/returns/list`, {
      headers: {
        cookie: `alwarda_session=${encodeURIComponent(adminToken)}`,
        Origin: BASE,
      },
    }), env, {});
    assert.equal(result.status, 503);
    const payload = await result.json();
    assert.match(payload.error, /003_return_refund_management\.sql/);
    assert.match(payload.error, /track the return_requests table in Hasura/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("authenticated language preference is validated and persisted server-side", async () => {
  const env = makeEnv();
  const cookie = await customerCookie(env);
  const invoke = (language, userId = USER_ID) => worker.fetch(
    new Request(`${BASE}/api/auth/language-preference`, {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json", Origin: BASE },
      body: JSON.stringify({ userId, language }),
    }),
    env,
    {},
  );

  assert.equal((await invoke("bg")).status, 200);
  assert.equal(await env.SESSION_REVOCATION_KV.get(`customer-email-language:${USER_ID}`), "bg");
  assert.equal((await invoke("hu")).status, 200);
  assert.equal(await env.SESSION_REVOCATION_KV.get(`customer-email-language:${USER_ID}`), "hu");
  assert.equal((await invoke("tr")).status, 400);
  assert.equal((await invoke("ru", "99999999-2222-4333-8444-555555555555")).status, 403);
});

test("return evidence uploads accept verified images only and require private storage", async () => {
  const previousFetch = globalThis.fetch;
  const env = makeEnv();
  const request = shippingRequestRow();
  const mock = installShippingEmailMock({ env, requestRow: request });
  const uploaded = [];
  env.RETURN_EVIDENCE_BUCKET = {
    async put(key, value, options) {
      uploaded.push({ key, bytes: new Uint8Array(value), options });
    },
    async delete() {},
  };
  const cookie = await customerCookie(env);
  const url = `${BASE}/api/returns/${request.id}/attachments`;
  const send = async (file) => {
    const form = new FormData();
    form.set("file", file);
    return worker.fetch(new Request(url, {
      method: "POST",
      headers: { cookie, Origin: BASE },
      body: form,
    }), env, {});
  };
  try {
    const png = new File([
      new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0]),
    ], "bottle.png", { type: "image/png" });
    const uploadedResponse = await send(png);
    assert.equal(uploadedResponse.status, 201);
    const attachment = (await uploadedResponse.json()).attachment;
    assert.equal(attachment.file_name, "bottle.png");
    assert.equal(attachment.file_type, "image/png");
    assert.equal(uploaded.length, 1);
    assert.match(uploaded[0].key, new RegExp(`^returns/${request.id}/`));
    assert.equal(uploaded[0].options.httpMetadata.cacheControl, "private, no-store");

    const spoofed = new File(["not an image"], "spoof.png", { type: "image/png" });
    assert.equal((await send(spoofed)).status, 400);
    assert.equal(uploaded.length, 1);
    assert.equal(mock.calls.some((call) => call.query.includes("AddReturnAttachment")), true);

    delete env.RETURN_EVIDENCE_BUCKET;
    assert.equal((await send(png)).status, 503);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("admin previews without sending and approval automatically emails the current saved language", async () => {
  const previousFetch = globalThis.fetch;
  const env = {
    ...makeEnv(),
    VITE_EMAILJS_SERVICE_ID: "service_test",
    VITE_EMAILJS_TEMPLATE_ID: "template_test",
    VITE_EMAILJS_PUBLIC_KEY: "public_test",
  };
  await env.SESSION_REVOCATION_KV.put(`customer-email-language:${USER_ID}`, "ro");
  const request = shippingRequestRow();
  const mock = installShippingEmailMock({ env, requestRow: request });
  const adminToken = await signSessionToken(
    { id: USER_ID, email: "admin@example.test", status: "privileged", roles: ["admin"] },
    env,
  );
  const headers = {
    cookie: `alwarda_session=${encodeURIComponent(adminToken)}`,
    "Content-Type": "application/json",
    Origin: BASE,
  };
  const url = `${BASE}/api/admin/returns/${request.id}`;
  const preview = () => worker.fetch(new Request(`${url}/shipping-preview`, {
    method: "POST",
    headers,
    body: JSON.stringify({ shippingDetails: SHIPPING_DETAILS }),
  }), env, {});
  const approve = () => worker.fetch(new Request(`${url}/action`, {
    method: "POST",
    headers,
    body: JSON.stringify({ action: "approve", shippingDetails: SHIPPING_DETAILS }),
  }), env, {});

  try {
    const previewResponse = await preview();
    assert.equal(previewResponse.status, 200);
    const previewJson = await previewResponse.json();
    assert.equal(previewJson.preview.language, "ro");
    assert.equal(previewJson.preview.recipient, "registered@example.test");
    assert.match(previewJson.preview.html, /lang="ro"/);
    assert.equal(mock.providerCalls, 0);

    const approved = await approve();
    assert.equal(approved.status, 200);
    const result = await approved.json();
    assert.equal(result.request.status, "return_instructions_sent");
    assert.equal(result.shippingEmailStatus, "sent");
    assert.equal(result.shippingEmail.recipient_email, "registered@example.test");
    assert.equal(result.shippingEmail.language, "ro");
    assert.equal(result.shippingEmail.email_template, "return_shipping_instructions");
    assert.equal(result.shippingEmail.delivery_status, "sent");
    assert.equal(mock.providerCalls, 1);
    assert.equal(mock.outbox.event_key, `return:${request.id}:shipping-instructions`);

    const duplicate = await approve();
    assert.equal(duplicate.status, 409);
    assert.equal(mock.providerCalls, 1);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("return email preview falls back to the website default when no customer preference is saved", async () => {
  const previousFetch = globalThis.fetch;
  const env = makeEnv();
  const request = shippingRequestRow();
  const mock = installShippingEmailMock({ env, requestRow: request, expectedLanguage: "en" });
  const adminToken = await signSessionToken(
    { id: USER_ID, email: "admin@example.test", status: "privileged", roles: ["admin"] },
    env,
  );
  try {
    const result = await worker.fetch(new Request(
      `${BASE}/api/admin/returns/${request.id}/shipping-preview`,
      {
        method: "POST",
        headers: {
          cookie: `alwarda_session=${encodeURIComponent(adminToken)}`,
          "Content-Type": "application/json",
          Origin: BASE,
        },
        body: JSON.stringify({ shippingDetails: SHIPPING_DETAILS }),
      },
    ), env, {});
    assert.equal(result.status, 200);
    const preview = await result.json();
    assert.equal(preview.preview.language, "en");
    assert.match(preview.preview.html, /lang="en"/);
    assert.equal(mock.providerCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("shipping email waits for carrier details; withdrawal instructions do not require approval", async () => {
  const previousFetch = globalThis.fetch;
  const env = {
    ...makeEnv(),
    VITE_EMAILJS_SERVICE_ID: "service_test",
    VITE_EMAILJS_TEMPLATE_ID: "template_test",
    VITE_EMAILJS_PUBLIC_KEY: "public_test",
  };
  await env.SESSION_REVOCATION_KV.put(`customer-email-language:${USER_ID}`, "ro");
  const request = shippingRequestRow();
  const mock = installShippingEmailMock({ env, requestRow: request });
  const adminToken = await signSessionToken(
    { id: USER_ID, email: "admin@example.test", status: "privileged", roles: ["admin"] },
    env,
  );
  const headers = {
    cookie: `alwarda_session=${encodeURIComponent(adminToken)}`,
    "Content-Type": "application/json",
    Origin: BASE,
  };
  const actionUrl = `${BASE}/api/admin/returns/${request.id}/action`;
  try {
    const incomplete = await worker.fetch(new Request(actionUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "approve" }),
    }), env, {});
    assert.equal(incomplete.status, 400);
    assert.equal(mock.providerCalls, 0);
    assert.equal(request.status, "submitted");

    request.request_type = "withdrawal";
    const sent = await worker.fetch(new Request(actionUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "instructions", shippingDetails: SHIPPING_DETAILS }),
    }), env, {});
    assert.equal(sent.status, 200);
    const result = await sent.json();
    assert.equal(result.request.status, "submitted");
    assert.equal(result.shippingEmailStatus, "sent");
    assert.equal(mock.providerCalls, 1);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("failed shipping email is recorded and an admin retry uses the latest saved language", async () => {
  const previousFetch = globalThis.fetch;
  const env = {
    ...makeEnv(),
    VITE_EMAILJS_SERVICE_ID: "service_test",
    VITE_EMAILJS_TEMPLATE_ID: "template_test",
    VITE_EMAILJS_PUBLIC_KEY: "public_test",
  };
  await env.SESSION_REVOCATION_KV.put(`customer-email-language:${USER_ID}`, "ro");
  const request = shippingRequestRow();
  const mock = installShippingEmailMock({ env, requestRow: request, providerFailures: 1 });
  const adminToken = await signSessionToken(
    { id: USER_ID, email: "admin@example.test", status: "privileged", roles: ["admin"] },
    env,
  );
  const headers = {
    cookie: `alwarda_session=${encodeURIComponent(adminToken)}`,
    "Content-Type": "application/json",
    Origin: BASE,
  };
  const url = `${BASE}/api/admin/returns/${request.id}`;
  try {
    const failed = await worker.fetch(new Request(`${url}/action`, {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "approve", shippingDetails: SHIPPING_DETAILS }),
    }), env, {});
    const failedResult = await failed.json();
    assert.equal(failed.status, 200);
    assert.equal(failedResult.request.status, "approved");
    assert.equal(failedResult.shippingEmailStatus, "failed");
    assert.equal(mock.outbox.delivery_status, "failed");
    assert.match(mock.outbox.last_error, /EmailJS/i);

    await env.SESSION_REVOCATION_KV.put(`customer-email-language:${USER_ID}`, "hu");
    mock.setExpectedLanguage("hu");
    const retried = await worker.fetch(new Request(`${url}/shipping-email/retry`, {
      method: "POST",
      headers,
      body: "{}",
    }), env, {});
    const retriedResult = await retried.json();
    assert.equal(retried.status, 200);
    assert.equal(retriedResult.shippingEmailStatus, "sent");
    assert.equal(retriedResult.request.status, "return_instructions_sent");
    assert.equal(mock.outbox.language, "hu");
    assert.equal(mock.outbox.delivery_status, "sent");
    assert.equal(mock.outbox.attempts, 2);
    assert.equal(mock.providerCalls, 2);
  } finally {
    globalThis.fetch = previousFetch;
  }
});
