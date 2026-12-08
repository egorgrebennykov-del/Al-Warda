import test from "node:test";
import assert from "node:assert/strict";
import worker from "../server/worker.js";
import { signSessionToken } from "../server/authGuard.js";
import { normalizeOrderStatus } from "../utils/orders.js";

test("Dropshipping order cancellation & admin status lifecycle (pending -> ordered -> cancel blocked)", async () => {
  const env = {
    ENVIRONMENT: "development",
    SESSION_SECRET: "test-cancel-secret-0123456789abcdef",
    NHOST_GRAPHQL_URL: "https://mock.nhost.local/v1/graphql",
    NHOST_ADMIN_SECRET: "mock-admin-secret",
    VITE_EMAILJS_SERVICE_ID: "service_test",
    VITE_EMAILJS_TEMPLATE_ID: "template_test",
    VITE_EMAILJS_PUBLIC_KEY: "public_test",
  };

  const customerSession = await signSessionToken(
    {
      id: "11111111-1111-1111-1111-111111111111",
      firstName: "Maria",
      email: "maria@example.com",
      status: "user",
      role: "user",
    },
    env,
  );
  const otherCustomerSession = await signSessionToken(
    {
      id: "22222222-2222-2222-2222-222222222222",
      firstName: "Ivan",
      email: "ivan@example.com",
      status: "user",
      role: "user",
    },
    env,
  );
  const adminSession = await signSessionToken(
    {
      id: "99999999-9999-9999-9999-999999999999",
      firstName: "Admin",
      email: "admin@al-warda.com",
      status: "privileged",
      role: JSON.stringify(["admin", "vip"]),
    },
    env,
  );

  const ordersDb = new Map([
    [
      "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      {
        id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
        created_at: "2026-12-08T08:00:00Z",
        user_id: "11111111-1111-1111-1111-111111111111",
        status: "pending",
        link: null,
        content: {
          orderNumber: "AW-100001",
          status: "pending",
          paymentStatus: "payment_received",
          address: { email: "maria@example.com", recipientName: "Maria" },
          statusHistory: [{ status: "pending", at: "2026-12-08T08:00:00Z", by: "system" }],
        },
      },
    ],
    [
      "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
      {
        id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
        created_at: "2026-12-08T08:05:00Z",
        user_id: "11111111-1111-1111-1111-111111111111",
        status: "pending",
        link: null,
        content: {
          orderNumber: "AW-100002",
          status: "pending",
          paymentStatus: "payment_received",
          address: { email: "maria@example.com", recipientName: "Maria" },
          statusHistory: [{ status: "pending", at: "2026-12-08T08:05:00Z", by: "system" }],
        },
      },
    ],
  ]);

  const sentEmails = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u === "https://api.emailjs.com/api/v1.0/email/send") {
      const payload = JSON.parse(opts.body || "{}");
      sentEmails.push(payload);
      return new Response("OK", { status: 200 });
    }
    if (u === env.NHOST_GRAPHQL_URL) {
      const body = JSON.parse(opts.body || "{}");
      const q = String(body.query || "");
      const vars = body.variables || {};
      if (q.includes("orders_in_progress_by_pk(id:")) {
        return new Response(
          JSON.stringify({ data: { orders_in_progress_by_pk: ordersDb.get(vars.id) || null } }),
          { status: 200 },
        );
      }
      if (q.includes("CancelPendingOrder")) {
        const row = ordersDb.get(vars.id);
        if (!row || (row.status !== "pending" && row.status !== "in_progress")) {
          return new Response(
            JSON.stringify({ data: { update_orders_in_progress: { affected_rows: 0, returning: [] } } }),
            { status: 200 },
          );
        }
        const updated = { ...row, status: "cancelled", content: vars.content };
        ordersDb.set(vars.id, updated);
        return new Response(
          JSON.stringify({
            data: { update_orders_in_progress: { affected_rows: 1, returning: [updated] } },
          }),
          { status: 200 },
        );
      }
      if (q.includes("AdminUpdateOrderStatus")) {
        const row = ordersDb.get(vars.id);
        if (!row) {
          return new Response(
            JSON.stringify({ data: { update_orders_in_progress_by_pk: null } }),
            { status: 200 },
          );
        }
        const updated = { ...row, status: vars.status, content: vars.content };
        ordersDb.set(vars.id, updated);
        return new Response(
          JSON.stringify({ data: { update_orders_in_progress_by_pk: updated } }),
          { status: 200 },
        );
      }
    }
    return new Response(JSON.stringify({ error: "unexpected fetch" }), { status: 500 });
  };

  try {
    // 1. Customer cancels a pending order -> 200 cancelled + statusHistory saved
    const cancelPendingRes = await worker.fetch(
      new Request("https://al-warda.test/api/orders/cancel", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `alwarda_session=${encodeURIComponent(customerSession)}`,
        },
        body: JSON.stringify({ orderId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa" }),
      }),
      env,
      {},
    );
    assert.equal(cancelPendingRes.status, 200);
    const cancelledOrder = ordersDb.get("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
    assert.equal(cancelledOrder.status, "cancelled");
    assert.equal(cancelledOrder.content.statusHistory.length, 2);
    assert.equal(cancelledOrder.content.statusHistory[1].status, "cancelled");
    assert.equal(cancelledOrder.content.returnStatus, "requested");

    // 2. Another customer cannot cancel someone else's order -> 403
    const wrongUserRes = await worker.fetch(
      new Request("https://al-warda.test/api/orders/cancel", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `alwarda_session=${encodeURIComponent(otherCustomerSession)}`,
        },
        body: JSON.stringify({ orderId: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb" }),
      }),
      env,
      {},
    );
    assert.equal(wrongUserRes.status, 403);

    // 3. Ordinary customer cannot call /api/admin/orders/status -> 403
    const custAdminRes = await worker.fetch(
      new Request("https://al-warda.test/api/admin/orders/status", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `alwarda_session=${encodeURIComponent(customerSession)}`,
        },
        body: JSON.stringify({
          orderId: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
          status: "ordered",
        }),
      }),
      env,
      {},
    );
    assert.equal(custAdminRes.status, 403);

    // 4. Admin marks order #2 as "ordered" -> 200, statusHistory updated, email sent
    const markOrderedRes = await worker.fetch(
      new Request("https://al-warda.test/api/admin/orders/status", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `alwarda_session=${encodeURIComponent(adminSession)}`,
        },
        body: JSON.stringify({
          orderId: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
          status: "ordered",
        }),
      }),
      env,
      {},
    );
    assert.equal(markOrderedRes.status, 200);
    const orderedRow = ordersDb.get("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
    assert.equal(orderedRow.status, "ordered");
    assert.equal(orderedRow.content.statusHistory.at(-1).status, "ordered");
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].template_params.to_email, "maria@example.com");

    // 5. Direct API cancel attempt on an "ordered" order -> 409 ORDER_NOT_CANCELLABLE
    const cancelOrderedRes = await worker.fetch(
      new Request("https://al-warda.test/api/orders/cancel", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `alwarda_session=${encodeURIComponent(customerSession)}`,
        },
        body: JSON.stringify({ orderId: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb" }),
      }),
      env,
      {},
    );
    assert.equal(cancelOrderedRes.status, 409);
    const cancelOrderedJson = await cancelOrderedRes.json();
    assert.equal(cancelOrderedJson.code, "ORDER_NOT_CANCELLABLE");
    assert.equal(ordersDb.get("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb").status, "ordered");

    // 6. Status normalization helper check
    assert.equal(normalizeOrderStatus("in_progress"), "pending");
    assert.equal(normalizeOrderStatus("completed"), "delivered");
    assert.equal(normalizeOrderStatus("ordered"), "ordered");
    assert.equal(normalizeOrderStatus("shipped"), "shipped");
    assert.equal(normalizeOrderStatus("cancelled"), "cancelled");
  } finally {
    globalThis.fetch = origFetch;
  }
});
