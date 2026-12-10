import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  COOKIE_CONSENT_KEY,
  COOKIE_CONSENT_VERSION,
  acceptAllCookies,
  getCookieConsent,
  hasConsentFor,
  rejectOptionalCookies,
  runIfConsented,
  saveCookieConsent,
} from "../src/utils/cookieConsent.js";
import {
  LEGAL_PAGE_REGISTRY,
  MODEL_WITHDRAWAL_FORM_TEXT,
  PUBLICATION_STATUS,
} from "../src/data/legalPagesData.js";
import { validateCouponForCart } from "../utils/coupons.js";
import {
  ORDER_PAYMENT_METHODS,
  ORDER_PAYMENT_STATUSES,
  createOrderInProgress,
} from "../utils/orders.js";
import worker from "../server/worker.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function createMockStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

test("Cookie consent: defaults to disabled for optional categories and gates scripts", () => {
  const prevLS = globalThis.localStorage;
  globalThis.localStorage = createMockStorage();
  try {
    assert.equal(getCookieConsent(), null);
    assert.equal(hasConsentFor("necessary"), true);
    assert.equal(hasConsentFor("analytics"), false);
    assert.equal(hasConsentFor("marketing"), false);

    let ran = false;
    assert.equal(runIfConsented("analytics", () => { ran = true; }), false);
    assert.equal(ran, false);

    // Accept all
    const accepted = acceptAllCookies();
    assert.equal(accepted.version, COOKIE_CONSENT_VERSION);
    assert.equal(accepted.privacyPolicyAcknowledged, true);
    assert.equal(accepted.cookiesConsentSaved, true);
    assert.equal(accepted.analytics, true);
    assert.equal(accepted.marketing, true);
    const persisted = JSON.parse(globalThis.localStorage.getItem(COOKIE_CONSENT_KEY));
    assert.equal(persisted.privacyPolicyAcknowledged, true);
    assert.equal(persisted.cookiesConsentSaved, true);
    assert.equal(hasConsentFor("analytics"), true);
    assert.equal(runIfConsented("analytics", () => { ran = true; }), true);
    assert.equal(ran, true);

    // Custom selection: analytics only
    const custom = saveCookieConsent({ analytics: true, marketing: false, decision: "custom" });
    assert.equal(custom.analytics, true);
    assert.equal(custom.marketing, false);
    assert.equal(hasConsentFor("analytics"), true);
    assert.equal(hasConsentFor("marketing"), false);

    // Reject / withdraw optional consent
    const rejected = rejectOptionalCookies();
    assert.equal(rejected.analytics, false);
    assert.equal(rejected.marketing, false);
    assert.equal(hasConsentFor("necessary"), true);
    assert.equal(hasConsentFor("analytics"), false);
    assert.equal(hasConsentFor("marketing"), false);
    assert.ok(globalThis.localStorage.getItem(COOKIE_CONSENT_KEY));
  } finally {
    globalThis.localStorage = prevLS;
  }
});

test("Legal pages registry: all 7 routes exist, marked draft/awaiting info, never approved with placeholders", () => {
  const expectedRoutes = [
    "/terms",
    "/privacy-policy",
    "/cookie-policy",
    "/returns-refunds",
    "/shipping",
    "/legal-information",
    "/contact",
  ];
  const routes = LEGAL_PAGE_REGISTRY.map((p) => p.route);
  for (const r of expectedRoutes) {
    assert.ok(routes.includes(r), `Missing legal route ${r}`);
  }
  for (const page of LEGAL_PAGE_REGISTRY) {
    if (page.unresolvedPlaceholders.length > 0) {
      assert.notEqual(
        page.publicationStatus,
        PUBLICATION_STATUS.APPROVED,
        `Page ${page.route} has unresolved placeholders and must not be marked Approved`,
      );
    }
  }
  assert.ok(MODEL_WITHDRAWAL_FORM_TEXT.includes("Model Withdrawal Form"));
  assert.ok(MODEL_WITHDRAWAL_FORM_TEXT.includes("This form is optional."));
});

test("Legal pages & UI texts: exact required checkout, cookie, and GDPR texts exist in components", () => {
  const checkoutSrc = fs.readFileSync(
    path.join(ROOT, "src/components/checkout/Checkout.jsx"),
    "utf8",
  );
  assert.ok(checkoutSrc.includes("Order with obligation to pay"));
  assert.ok(checkoutSrc.includes("I have read and agree to the"));
  assert.ok(checkoutSrc.includes("Please read our"));
  assert.ok(
    checkoutSrc.includes(
      "I would like to receive promotional emails and updates from",
    ),
  );
  assert.ok(
    checkoutSrc.includes(
      "Your order has been received. Payment will be collected upon delivery, subject to the selected delivery service.",
    ),
  );
  assert.ok(
    checkoutSrc.includes(
      "Your order has been received. Payment has not yet been confirmed.",
    ),
  );

  const gdprSrc = fs.readFileSync(
    path.join(ROOT, "src/components/profile/PrivacyRightsSection.jsx"),
    "utf8",
  );
  assert.ok(gdprSrc.includes("Personal Data Request"));
  assert.ok(gdprSrc.includes("Submit privacy request"));
  assert.ok(
    gdprSrc.includes(
      "Your request has been submitted. We may contact you to verify your identity before processing it.",
    ),
  );

  const footerSrc = fs.readFileSync(
    path.join(ROOT, "src/components/footer/Footer.jsx"),
    "utf8",
  );
  assert.ok(footerSrc.includes("Cookie Settings"));
  assert.ok(!footerSrc.includes(">VISA<"), "Footer must not claim unverified VISA card payments");
  assert.ok(!footerSrc.includes(">Mastercard<"), "Footer must not claim unverified Mastercard payments");
});

test("Security: password_hash is never exposed in hasuraProxy PUBLIC_COLUMNS or auth findByEmail", () => {
  const proxySrc = fs.readFileSync(
    path.join(ROOT, "server/hasuraProxy.js"),
    "utf8",
  );
  assert.ok(
    !proxySrc.includes('"password_hash"'),
    "hasuraProxy PUBLIC_COLUMNS must never expose password_hash",
  );

  const authSrc = fs.readFileSync(path.join(ROOT, "utils/auth.js"), "utf8");
  assert.ok(
    !authSrc.includes("select=id,firstname,lastname,email,password_hash"),
    "auth.js findByEmail must never request password_hash from browser",
  );
  assert.ok(
    authSrc.includes('fetch("/api/auth/login"'),
    "auth.js login must authenticate via server-side /api/auth/login",
  );
});

test("Security: public 100% TEST coupon is blocked for regular customers", () => {
  const testCoupon = {
    id: 1,
    code: "TEST",
    action: { type: "percent", percent: 100 },
  };
  const publicResult = validateCouponForCart({
    coupon: testCoupon,
    itemsSubtotal: 100,
    shippingCost: 5,
    user: { id: "u-1", status: "user", roles: ["user"] },
    language: "en",
  });
  assert.equal(publicResult.valid, false);
  assert.equal(publicResult.deduction, 0);

  const adminResult = validateCouponForCart({
    coupon: testCoupon,
    itemsSubtotal: 100,
    shippingCost: 5,
    user: { id: "admin-1", status: "privileged", roles: ["admin"] },
    language: "en",
  });
  assert.equal(adminResult.valid, true);
});

test("Checkout orders: createOrderInProgress exclusively posts to /api/orders without client price/paymentStatus authority", async () => {
  const prevFetch = globalThis.fetch;
  let capturedUrl = null;
  let capturedBody = null;
  globalThis.fetch = async (url, opts) => {
    capturedUrl = url;
    capturedBody = JSON.parse(opts.body);
    return new Response(
      JSON.stringify({
        ok: true,
        order: {
          orderNumber: "AW-123456",
          paymentStatus: ORDER_PAYMENT_STATUSES.PENDING,
          priceSnapshot: { itemsSubtotal: 50, shippingCost: 5, finalTotal: 55 },
        },
      }),
      { status: 201, headers: { "Content-Type": "application/json" } },
    );
  };
  try {
    const order = await createOrderInProgress({
      items: [{ id: 42, quantity: 1, price: 0.01 }],
      address: { city: "Nessebar", street: "Test 1" },
      paymentMethod: ORDER_PAYMENT_METHODS.CASH_ON_DELIVERY,
      idempotencyKey: "idem-client-1",
    });
    assert.equal(capturedUrl, "/api/orders");
    assert.equal(capturedBody.items[0].price, undefined, "Frontend must not send unit prices");
    assert.equal(capturedBody.paymentStatus, undefined, "Frontend must not send paymentStatus");
    assert.equal(order.paymentStatus, ORDER_PAYMENT_STATUSES.PENDING);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("Worker: GDPR endpoints validate requests and reject unauthorized account deletion", async () => {
  const badGdprReq = new Request("https://al-warda.egor-grebennykov.workers.dev/api/gdpr/request", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fullName: "", email: "", requestType: "Invalid" }),
  });
  const badRes = await worker.fetch(badGdprReq, {}, {});
  assert.equal(badRes.status, 400);

  const okGdprReq = new Request("https://al-warda.egor-grebennykov.workers.dev/api/gdpr/request", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fullName: "Jane Doe",
      email: "jane@example.com",
      requestType: "Access my personal data",
      details: "Please export my data.",
    }),
  });
  const okRes = await worker.fetch(okGdprReq, {}, {});
  assert.equal(okRes.status, 200);
  const okJson = await okRes.json();
  assert.equal(okJson.ok, true);

  // Unauthorized account deletion (no session cookie) must return 401
  const unauthDelReq = new Request("https://al-warda.egor-grebennykov.workers.dev/api/gdpr/delete-account", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId: "victim-user-id" }),
  });
  const unauthDelRes = await worker.fetch(unauthDelReq, {}, {});
  assert.equal(unauthDelRes.status, 401);

  // Logout clears HttpOnly session cookie
  const logoutReq = new Request("https://al-warda.egor-grebennykov.workers.dev/api/auth/logout", {
    method: "POST",
  });
  const logoutRes = await worker.fetch(logoutReq, {}, {});
  assert.equal(logoutRes.status, 200);
  const setCookie = logoutRes.headers.get("set-cookie") || "";
  assert.ok(setCookie.includes("alwarda_session="));
  assert.ok(setCookie.includes("HttpOnly"));
  assert.ok(setCookie.includes("Max-Age=0"));
});

test("Worker: all 7 legal routes return HTTP 200 (not 404)", async () => {
  const mockEnv = {
    ASSETS: {
      fetch: async () =>
        new Response("<!doctype html><html><head></head><body><div id='root'></div></body></html>", {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
    },
  };
  for (const page of LEGAL_PAGE_REGISTRY) {
    const req = new Request(`https://al-warda.egor-grebennykov.workers.dev${page.route}`);
    const res = await worker.fetch(req, mockEnv, {});
    assert.equal(res.status, 200, `Expected 200 for ${page.route}`);
  }
});

import {
  authorizeRestRequest,
  signSessionToken,
  verifySessionToken,
} from "../server/authGuard.js";

test("Security negative tests: forged cookies and unauthenticated /api/rest/v1/* access are blocked", async () => {
  const env = { SESSION_SECRET: "test-hmac-secret-123" };

  // 1. Unauthenticated access to user, orders, inquiries, and mutations on stocks
  for (const [method, url] of [
    ["GET", "https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/user"],
    ["GET", "https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/orders_in_progress"],
    ["GET", "https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/inquiries"],
    ["PATCH", "https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/stocks?id=eq.1"],
    ["DELETE", "https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/coupons?id=eq.1"],
  ]) {
    const req = new Request(url, { method });
    const res = await worker.fetch(req, env, {});
    assert.equal(res.status, 401, `Expected 401 for unauthenticated ${method} ${url}`);
  }

  // 2. Forged unsigned alwarda_session or forged JS-accessible user cookie with admin role
  const forgedAdminCookie = `alwarda_session=${btoa(JSON.stringify({ uid: "victim", status: "privileged", roles: ["admin"] }))}; user=${encodeURIComponent(JSON.stringify({ id: "victim", status: "privileged", role: "admin" }))}`;
  const forgedDelReq = new Request("https://al-warda.egor-grebennykov.workers.dev/api/gdpr/delete-account", {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie: forgedAdminCookie },
    body: JSON.stringify({ userId: "victim" }),
  });
  const forgedDelRes = await worker.fetch(forgedDelReq, env, {});
  assert.equal(forgedDelRes.status, 401, "Forged unsigned session/user cookies must be rejected");
});

test("Security negative tests: ordinary customer cannot access other users, escalate privileges, alter prices, or mark paid", async () => {
  const env = { SESSION_SECRET: "test-hmac-secret-123" };
  const tokenA = await signSessionToken(
    { id: "user-A", email: "a@example.com", status: "user", roles: ["user"] },
    env,
  );
  const cookieA = `alwarda_session=${encodeURIComponent(tokenA)}`;

  // Cannot read user-B orders
  const resOtherOrders = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/orders_in_progress?user_id=eq.user-B", {
      headers: { cookie: cookieA },
    }),
    env,
    {},
  );
  assert.equal(resOtherOrders.status, 403);

  // Cannot read user-B profile
  const resOtherUser = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/user?id=eq.user-B", {
      headers: { cookie: cookieA },
    }),
    env,
    {},
  );
  assert.equal(resOtherUser.status, 403);

  // Cannot modify product prices or stock
  const resStockPatch = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/stocks?id=eq.1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({ price: 0.01 }),
    }),
    env,
    {},
  );
  assert.equal(resStockPatch.status, 403);

  // Cannot PATCH order payment status
  const resOrderPatch = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/orders_in_progress?id=eq.1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({ status: "completed" }),
    }),
    env,
    {},
  );
  assert.equal(resOrderPatch.status, 403);

  // Privilege escalation fields are stripped from self-PATCH on /api/rest/v1/user
  const selfPatchAuthz = await authorizeRestRequest(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/user?id=eq.user-A", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({ firstname: "Alice", status: "privileged", role: ["admin"] }),
    }),
    env,
  );
  assert.ok(!selfPatchAuthz.response);
  const sanitizedPatchBody = await selfPatchAuthz.request.json();
  assert.equal(sanitizedPatchBody.firstname, "Alice");
  assert.equal(sanitizedPatchBody.status, undefined);
  assert.equal(sanitizedPatchBody.role, undefined);

  // Legacy POST /api/rest/v1/orders_in_progress is now BLOCKED (403) for ordinary customers
  const legacyOrderRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/orders_in_progress", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({
        user_id: "user-B",
        status: "completed",
        content: { paymentMethod: "cash_on_delivery", paymentStatus: "payment_received", itemsSubtotal: 50, finalTotal: 55 },
      }),
    }),
    env,
    {},
  );
  assert.equal(legacyOrderRes.status, 403, "Ordinary customer must not use legacy REST order creation");

  // Cannot delete user-B account
  const delOtherRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/gdpr/delete-account", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({ userId: "user-B" }),
    }),
    env,
    {},
  );
  assert.equal(delOtherRes.status, 401);

  // Logout revokes HMAC token server-side
  const verifiedBefore = await verifySessionToken(tokenA, env);
  assert.equal(verifiedBefore?.uid, "user-A");
  const logoutRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/auth/logout", {
      method: "POST",
      headers: { cookie: cookieA },
    }),
    env,
    {},
  );
  assert.equal(logoutRes.status, 200);
  const verifiedAfter = await verifySessionToken(tokenA, env);
  assert.equal(verifiedAfter, null, "Revoked session token must fail verification after logout");
});

test("Adversarial bypass tests: duplicate params, or= filter, PUT method, cart POST injection, inquiries IDOR, and /api/admin/* gates", async () => {
  const env = { SESSION_SECRET: "test-hmac-secret-123" };
  const tokenA = await signSessionToken(
    { id: "user-A", email: "a@example.com", status: "user", roles: ["user"] },
    env,
  );
  const cookieA = `alwarda_session=${encodeURIComponent(tokenA)}`;

  // 1. Duplicate parameter bypass (?user_id=eq.user-A&user_id=eq.user-B) must be rejected
  const dupRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/orders_in_progress?user_id=eq.user-A&user_id=eq.user-B", {
      headers: { cookie: cookieA },
    }),
    env,
    {},
  );
  assert.equal(dupRes.status, 403, "Duplicate user_id parameter bypass must be blocked");

  // 2. or= filter bypass (?id=eq.user-A&or=(id.eq.user-B)) must be rejected
  const orRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/user?id=eq.user-A&or=(id.eq.user-B)", {
      headers: { cookie: cookieA },
    }),
    env,
    {},
  );
  assert.equal(orRes.status, 403, "or= filter bypass must be blocked");

  // 3. Unsupported PUT method must fail closed (405)
  const putRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/user?id=eq.user-A", {
      method: "PUT",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({ status: "privileged" }),
    }),
    env,
    {},
  );
  assert.equal(putRes.status, 405, "PUT method must be rejected");

  // 4. Bulk registration bypass must be blocked (400)
  const bulkRegRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/user", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify([{ email: "x@x.com", status: "privileged" }]),
    }),
    env,
    {},
  );
  assert.equal(bulkRegRes.status, 400, "Bulk user registration must be rejected");

  // 5. Cart POST binds user_id to authenticated session (prevents injecting into user-B's cart)
  const cartAuthz = await authorizeRestRequest(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: cookieA },
      body: JSON.stringify({ user_id: "user-B", title: "Injected", price: 10, quantity: 1 }),
    }),
    env,
  );
  assert.ok(!cartAuthz.response);
  const cartBody = await cartAuthz.request.json();
  assert.equal(cartBody.user_id, "user-A");

  // 6. Inquiries IDOR (?id=eq.999) blocked for ordinary customer
  const inqRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/inquiries?id=eq.999", {
      headers: { cookie: cookieA },
    }),
    env,
    {},
  );
  assert.equal(inqRes.status, 403);

  // 7. Non-REST /api/admin/* and email/AI admin endpoints require verified admin session
  for (const [method, url] of [
    ["GET", "https://al-warda.egor-grebennykov.workers.dev/api/admin/products"],
    ["POST", "https://al-warda.egor-grebennykov.workers.dev/api/admin/products/delete"],
    ["POST", "https://al-warda.egor-grebennykov.workers.dev/api/admin/settings"],
    ["POST", "https://al-warda.egor-grebennykov.workers.dev/api/send-inquiry-email"],
    ["POST", "https://al-warda.egor-grebennykov.workers.dev/api/email/test"],
    ["POST", "https://al-warda.egor-grebennykov.workers.dev/api/translate-announcement"],
    ["POST", "https://al-warda.egor-grebennykov.workers.dev/api/enrich-perfume"],
  ]) {
    const anonRes = await worker.fetch(new Request(url, { method }), env, {});
    assert.equal(anonRes.status, 401, `Anonymous ${method} ${url} must be 401`);
    const custRes = await worker.fetch(
      new Request(url, { method, headers: { cookie: cookieA } }),
      env,
      {},
    );
    assert.equal(custRes.status, 403, `Ordinary customer ${method} ${url} must be 403`);
  }

  // 8. Expired token is rejected
  const expiredToken = await signSessionToken(
    { id: "user-A", email: "a@example.com", status: "user", roles: ["user"] },
    env,
    { ttlMs: -1000 },
  );
  assert.equal(await verifySessionToken(expiredToken, env), null, "Expired token must fail verification");
});

test("Server-side POST /api/orders: recomputes prices from DB, blocks client price tampering, enforces idempotency and payment_pending", async () => {
  const prevFetch = globalThis.fetch;
  const env = {
    SESSION_SECRET: "test-hmac-secret-123",
    NHOST_GRAPHQL_URL: "https://mock-nhost.local/v1/graphql",
    NHOST_ADMIN_SECRET: "mock-admin-secret",
  };
  const tokenA = await signSessionToken(
    { id: "user-A", email: "a@example.com", status: "user", roles: ["user"] },
    env,
  );
  const cookieA = `alwarda_session=${encodeURIComponent(tokenA)}`;

  let insertedOrderObj = null;
  globalThis.fetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (body.query.includes("OrderStocks")) {
      return new Response(
        JSON.stringify({
          data: {
            stocks: [{ id: 42, name: "Lattafa Khamrah", price: 45.0, in_stock: true, info: {} }],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (body.query.includes("InsertOrder")) {
      insertedOrderObj = body.variables.obj;
      return new Response(JSON.stringify({ data: { insert_orders_in_progress_one: { id: 777 } } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ data: {} }), { status: 200 });
  };

  try {
    // Attacker tries to submit unit price 0.01 and paymentStatus: payment_received
    const orderReqBody = {
      items: [{ id: 42, price: 0.01, quantity: 2 }],
      itemsSubtotal: 0.02,
      finalTotal: 0.02,
      paymentMethod: "cash_on_delivery",
      paymentStatus: "payment_received",
      address: { country: "Bulgaria", countryIso: "BG", city: "Nessebar", street: "Main 1" },
      consents: { terms: { accepted: true, version: "1.0" } },
      idempotencyKey: "idem-order-42-unique",
    };

    const res1 = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieA },
        body: JSON.stringify(orderReqBody),
      }),
      env,
      {},
    );
    assert.equal(res1.status, 201);
    const json1 = await res1.json();
    // Server MUST ignore attacker's 0.01 and use DB price 45.0 * 2 = 90.00!
    assert.equal(json1.order.priceSnapshot.itemsSubtotal, 90);
    assert.equal(json1.order.paymentStatus, "payment_pending");
    assert.equal(json1.order.user_id, "user-A");
    assert.equal(json1.order.priceSnapshot.immutable, true);
    assert.ok(insertedOrderObj);

    // Identical retry with same idempotencyKey returns original order (200) without creating a duplicate
    const res2 = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieA },
        body: JSON.stringify(orderReqBody),
      }),
      env,
      {},
    );
    assert.equal(res2.status, 200);
    const json2 = await res2.json();
    assert.equal(json2.duplicate, true);
    assert.equal(json2.order.orderNumber, json1.order.orderNumber);

    // Reusing same idempotencyKey with incompatible order contents returns 409 conflict
    const res3 = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieA },
        body: JSON.stringify({
          ...orderReqBody,
          items: [{ id: 42, quantity: 5 }],
        }),
      }),
      env,
      {},
    );
    assert.equal(res3.status, 409, "Reusing idempotencyKey with different payload must return 409");
  } finally {
    globalThis.fetch = prevFetch;
  }
});

import { createMemoryRevocationKv } from "../server/authGuard.js";
import { redactPiiForExternalAi } from "../server/piiRedaction.js";

test("Phase 1/3/6/9: KV revocation across instances, missing secret/KV fail-closed, GET /api/auth/me, PII redaction, and enforced CSP", async () => {
  // 1. KV revocation persists across separate simulated Worker instances
  const sharedKv = createMemoryRevocationKv();
  const envInstance1 = {
    ENVIRONMENT: "production",
    SESSION_SECRET: "strong-prod-secret-xyz",
    SESSION_REVOCATION_KV: sharedKv,
  };
  const envInstance2 = {
    ENVIRONMENT: "production",
    SESSION_SECRET: "strong-prod-secret-xyz",
    SESSION_REVOCATION_KV: sharedKv,
  };

  const token = await signSessionToken(
    { id: "cust-99", firstName: "Elena", email: "elena@example.com", status: "user", roles: ["user"] },
    envInstance1,
  );
  const cookie = `alwarda_session=${encodeURIComponent(token)}`;

  // GET /api/auth/me succeeds on instance 2
  const meRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/auth/me", {
      headers: { cookie },
    }),
    envInstance2,
    {},
  );
  assert.equal(meRes.status, 200);
  const meJson = await meRes.json();
  assert.equal(meJson.authenticated, true);
  assert.equal(meJson.user.id, "cust-99");
  assert.equal(meJson.user.password_hash, undefined);

  // Logout on instance 1 revokes in shared KV -> instance 2 immediately rejects token (401)
  const logoutRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/auth/logout", {
      method: "POST",
      headers: { cookie },
    }),
    envInstance1,
    {},
  );
  assert.equal(logoutRes.status, 200);
  const meAfterLogout = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/auth/me", {
      headers: { cookie },
    }),
    envInstance2,
    {},
  );
  assert.equal(meAfterLogout.status, 401, "Revoked token must be rejected across Worker instances");

  // 2. Unavailable KV in production fails closed
  const noKvProdEnv = {
    ENVIRONMENT: "production",
    SESSION_SECRET: "strong-prod-secret-xyz",
  };
  assert.equal(
    await verifySessionToken(token, noKvProdEnv),
    null,
    "Missing KV in production must fail closed",
  );

  // 3. PII redaction before Gemini / external AI
  const rawPrompt =
    "Hi, I am John (john.doe@example.com), phone +359 879 405 078, card 4532 1111 2222 3333, order AW-998877, address ул. Морска 12, alwarda_session=secret123. Recommend a 100ml vanilla oud perfume.";
  const scrubbed = redactPiiForExternalAi(rawPrompt);
  assert.ok(!scrubbed.includes("john.doe@example.com"));
  assert.ok(!scrubbed.includes("405 078"));
  assert.ok(!scrubbed.includes("4532 1111"));
  assert.ok(!scrubbed.includes("AW-998877"));
  assert.ok(!scrubbed.includes("secret123"));
  assert.ok(scrubbed.includes("100ml vanilla oud perfume"), "Perfume query content must be preserved");

  // 4. Enforced CSP, HSTS, Permissions-Policy headers on HTML response
  const mockAssetsEnv = {
    ASSETS: {
      fetch: async () =>
        new Response("<!doctype html><html><head></head><body><div id='root'></div></body></html>", {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
    },
  };
  const htmlRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/terms"),
    mockAssetsEnv,
    {},
  );
  const csp = htmlRes.headers.get("content-security-policy") || "";
  assert.ok(csp.includes("default-src 'self'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.ok(!csp.includes("unsafe-eval"));
  assert.ok(!csp.includes("fonts.googleapis.com"));
  assert.ok((htmlRes.headers.get("strict-transport-security") || "").includes("max-age=31536000"));
  const permPolicy = htmlRes.headers.get("permissions-policy") || "";
  assert.ok(permPolicy.includes("camera=()") && permPolicy.includes("microphone=()"));
  assert.ok(permPolicy.includes('payment=(self "https://www.paypal.com" "https://www.sandbox.paypal.com")'));
});

import {
  COSMETICS_STATUS,
  REQUIRED_BUSINESS_RECORDS,
  REQUIRED_LABEL_FIELDS,
  canPublishProductCommercially,
  evaluateCosmeticsCompliance,
} from "../utils/cosmeticsCompliance.js";

test("Cosmetics Reg (EC) 1223/2009: incomplete products default to NOT VERIFIED and are blocked by commercial publication gate", () => {
  const unverifiedProduct = {
    id: 101,
    name: "Lattafa Khamrah 100ml",
    in_stock: true,
    info: {},
  };

  const evalUnverified = evaluateCosmeticsCompliance(unverifiedProduct);
  assert.equal(evalUnverified.status, COSMETICS_STATUS.NOT_VERIFIED);
  assert.deepEqual(evalUnverified.missingLabelFields, REQUIRED_LABEL_FIELDS);
  assert.deepEqual(evalUnverified.missingBusinessRecords, REQUIRED_BUSINESS_RECORDS);
  assert.equal(evalUnverified.explicitlyVerified, false);

  // Commercial publication gate blocks NOT VERIFIED products when enforced
  assert.equal(
    canPublishProductCommercially(unverifiedProduct, { requireCosmeticsVerified: true }),
    false,
  );
  // Complete fields without explicit human verification still evaluate to NOT VERIFIED
  const completeButUnapproved = {
    id: 102,
    name: "Verified Candidate",
    in_stock: true,
    info: {
      cosmeticsCompliance: {
        inciIngredients: "Alcohol Denat., Parfum, Aqua",
        responsiblePersonName: "Example EU RP GmbH",
        responsiblePersonAddress: "Musterstrasse 1, 10115 Berlin, DE",
        countryOfOrigin: "UAE",
        batchNumber: "B2026-01",
        paoOrExpiry: "36M",
        warnings: "Flammable. Keep away from heat.",
        manufacturerName: "Lattafa Perfumes Ind. LLC",
        supplierName: "Aromadeal GmbH",
        proofOfPurchaseRef: "INV-2026-0001",
        labelPhotoUrls: ["https://internal.local/labels/102-back.jpg"],
        verified: false,
      },
    },
  };
  assert.equal(
    evaluateCosmeticsCompliance(completeButUnapproved).status,
    COSMETICS_STATUS.NOT_VERIFIED,
  );

  // Explicitly verified product with all required label & business records passes
  const verifiedProduct = {
    ...completeButUnapproved,
    info: {
      cosmeticsCompliance: {
        ...completeButUnapproved.info.cosmeticsCompliance,
        verified: true,
        verifiedBy: "compliance-officer",
        verifiedAt: "2026-12-02T12:00:00Z",
      },
    },
  };
  const evalVerified = evaluateCosmeticsCompliance(verifiedProduct);
  assert.equal(evalVerified.status, COSMETICS_STATUS.VERIFIED);
  assert.equal(evalVerified.missingLabelFields.length, 0);
  assert.equal(evalVerified.missingBusinessRecords.length, 0);
  assert.equal(
    canPublishProductCommercially(verifiedProduct, { requireCosmeticsVerified: true }),
    true,
  );
});

test("Accessibility & GEO/SEO: no nested interactive cards, visible text in aria-labels, initial HTML H1/FAQ/legal links, and /llms.txt", async () => {
  // 1. Home.jsx has no nested role="button" on OrnateCard and includes visible label in cart aria-label
  const homeSrc = fs.readFileSync(path.join(ROOT, "src/components/home/Home.jsx"), "utf8");
  assert.ok(!homeSrc.includes('role="button"\n        tabIndex={0}'), "Home OrnateCard must not wrap button in role=button");
  assert.ok(homeSrc.includes("warda-home-faq"), "Home must include answer-ready FAQ section");

  // 2. Header.jsx includes visible language/currency text in aria-label
  const headerSrc = fs.readFileSync(path.join(ROOT, "src/components/header/Header.jsx"), "utf8");
  assert.ok(headerSrc.includes('${language.toUpperCase()} — ${t("nav.selectLanguage")}'));
  assert.ok(headerSrc.includes('— ${t("nav.selectCurrency")}'));

  // 3. index.html contains initial crawler-readable H1, FAQPage JSON-LD, and legal footer links without Google Fonts
  const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.ok(!indexHtml.includes("fonts.googleapis.com"), "index.html must not load Google Fonts");
  assert.ok(indexHtml.includes("<h1>"), "index.html must contain an initial H1 for non-JS crawlers");
  assert.ok(indexHtml.includes('"@type": "FAQPage"'), "index.html must include FAQPage JSON-LD");
  assert.ok(indexHtml.includes('href="/privacy-policy"'));
  assert.ok(indexHtml.includes('href="/cookie-policy"'));
  assert.ok(indexHtml.includes('href="/legal-information"'));

  // 4. Worker serves /llms.txt with 200 OK and text/plain
  const llmsRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/llms.txt"),
    {},
    {},
  );
  assert.equal(llmsRes.status, 200);
  assert.ok((llmsRes.headers.get("content-type") || "").includes("text/plain"));
  const llmsText = await llmsRes.text();
  assert.ok(llmsText.includes("# Al-Warda Parfumes"));
  assert.ok(llmsText.includes("/privacy-policy"));

  // 5. Worker serves SSR legal HTML for /privacy-policy, /cookie-policy, and /legal-information
  const ssrAssetsEnv = {
    ASSETS: {
      fetch: async () =>
        new Response(indexHtml, {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
    },
  };
  const privRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/privacy-policy"),
    ssrAssetsEnv,
    {},
  );
  const privHtml = await privRes.text();
  assert.equal(privRes.status, 200);
  assert.ok(privHtml.includes("<h1>Privacy Policy</h1>"));
  assert.ok(privHtml.includes("Article 15"));
  assert.ok(privHtml.includes("Article 21"));
  assert.ok(privHtml.includes("cpdp.bg"));

  const cookRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/cookie-policy"),
    ssrAssetsEnv,
    {},
  );
  const cookHtml = await cookRes.text();
  assert.equal(cookRes.status, 200);
  assert.ok(cookHtml.includes("<h1>Cookie Policy</h1>"));
  assert.ok(cookHtml.includes("alwarda_session"));
  assert.ok(cookHtml.includes("Cookie Settings"));

  const legRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/legal-information"),
    ssrAssetsEnv,
    {},
  );
  const legHtml = await legRes.text();
  assert.equal(legRes.status, 200);
  assert.ok(legHtml.includes("<h1>Legal Information</h1>"));
  assert.ok(legHtml.includes("VAT identification number"));
});

import {
  _resetTrackingStateForTests,
  sanitizeTrackingPayload,
  syncTrackingWithConsent,
  trackLead,
  trackPageView,
  trackSearch,
  trackViewContent,
} from "../src/utils/tracking.js";

test("Phase 3 & 4: Consent-gated GTM & Meta Pixel never load before consent, respect custom/withdraw, dedupe, and strip PII", () => {
  const prevLS = globalThis.localStorage;
  const prevWindow = globalThis.window;
  const prevDoc = globalThis.document;

  globalThis.localStorage = createMockStorage();
  const injectedScripts = [];
  globalThis.document = {
    getElementById: (id) => injectedScripts.find((s) => s.id === id) || null,
    createElement: () => ({}),
    head: { appendChild: (s) => injectedScripts.push(s) },
  };
  globalThis.window = {
    addEventListener: () => {},
    dispatchEvent: () => {},
  };
  _resetTrackingStateForTests();

  const cfg = {
    VITE_META_PIXEL_ID: "TEST_PIXEL_123",
    VITE_GA4_MEASUREMENT_ID: "G-TEST12345",
  };

  try {
    // 1. First visit (no consent): nothing loads or fires
    assert.deepEqual(syncTrackingWithConsent(cfg), {
      marketingActive: false,
      analyticsActive: false,
    });
    assert.equal(injectedScripts.length, 0);
    assert.equal(trackPageView("/", cfg), false);

    // 2. Reject optional: still nothing loads
    rejectOptionalCookies();
    assert.equal(trackPageView("/featured", cfg), false);
    assert.equal(injectedScripts.length, 0);

    // 3. Custom preferences (analytics only): GTM loads, Meta Pixel stays blocked
    saveCookieConsent({ analytics: true, marketing: false, decision: "custom" });
    assert.deepEqual(syncTrackingWithConsent(cfg), {
      marketingActive: false,
      analyticsActive: true,
    });
    assert.equal(injectedScripts.some((s) => s.id === "warda-gtm-script"), true);
    assert.equal(
      injectedScripts.some((s) => s.src === "https://www.googletagmanager.com/gtm.js?id=GTM-ML72ZPTN"),
      true,
    );
    assert.equal(injectedScripts.some((s) => s.id === "warda-ga4-script"), false);
    assert.equal(injectedScripts.some((s) => s.id === "warda-meta-pixel-script"), false);
    assert.ok(
      globalThis.window.dataLayer.some(
        (args) => Array.isArray(args) &&
          args[0] === "consent" &&
          args[1] === "default" &&
          args[2]?.analytics_storage === "denied" &&
          args[2]?.ad_storage === "denied",
      ),
      "Google consent must default to denied before GTM loads",
    );

    // 4. Accept all: Meta Pixel also loads; events fire & deduplicate
    acceptAllCookies();
    assert.equal(trackPageView("/sets", cfg), true);
    assert.equal(trackPageView("/sets", cfg), false, "Duplicate rapid PageView must be deduplicated");
    assert.equal(trackSearch("oud vanilla", cfg), true);
    assert.equal(
      trackViewContent({ contentId: "42", contentName: "Khamrah", value: 45 }, cfg),
      true,
    );
    assert.equal(trackLead({ source: "prelaunch_launch_notification" }, cfg), true);
    assert.equal(trackLead({ source: "prelaunch_launch_notification" }, cfg), false, "Duplicate Lead must be deduplicated");

    // 5. PII sanitization strips emails, phones, names, addresses
    const clean = sanitizeTrackingPayload({
      content_name: "Lattafa Khamrah",
      email: "user@example.com",
      phone: "+359879405078",
      firstName: "Ivan",
      search_string: "contact me at user@example.com",
      value: 50,
    });
    assert.equal(clean.email, undefined);
    assert.equal(clean.phone, undefined);
    assert.equal(clean.firstName, undefined);
    assert.equal(clean.search_string, undefined);
    assert.equal(clean.content_name, "Lattafa Khamrah");
    assert.equal(clean.value, 50);

    // 6. Withdraw consent: revokes Meta and Google consent
    rejectOptionalCookies();
    assert.deepEqual(syncTrackingWithConsent(cfg), {
      marketingActive: false,
      analyticsActive: false,
    });
    assert.ok(
      globalThis.window.dataLayer.some(
        (args) => Array.isArray(args) &&
          args[0] === "consent" &&
          args[1] === "update" &&
          args[2]?.analytics_storage === "denied" &&
          args[2]?.ad_storage === "denied",
      ),
      "Google tags must receive denied consent when consent is withdrawn",
    );
    assert.ok(
      globalThis.window.fbq.queue.some(
        (args) => args[0] === "consent" && args[1] === "revoke",
      ),
      "Meta Pixel must receive consent revoke on withdrawal",
    );
    assert.equal(trackPageView("/about", cfg), false);
  } finally {
    globalThis.localStorage = prevLS;
    globalThis.window = prevWindow;
    globalThis.document = prevDoc;
    _resetTrackingStateForTests();
  }
});

test("Phase 5 & 7: Pre-launch notification API validates email & explicit consent, enforces 30-day KV TTL, captures UTM, blocks orders in PRE_LAUNCH_MODE, and suppresses TEST banner", async () => {
  const kvStore = new Map();
  let lastTtl = null;
  const env = {
    PRE_LAUNCH_MODE: "true",
    PRELAUNCH_NOTIFY_KV: {
      put: async (k, v, opts) => {
        kvStore.set(k, v);
        lastTtl = opts?.expirationTtl ?? null;
      },
      delete: async (k) => kvStore.delete(k),
    },
  };

  // POST /api/orders is hard-blocked (503) in PRE_LAUNCH_MODE
  const blockedOrderRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: [{ id: 1, quantity: 1 }] }),
    }),
    env,
    {},
  );
  assert.equal(blockedOrderRes.status, 503);
  const blockedOrderJson = await blockedOrderRes.json();
  assert.equal(blockedOrderJson.code, "PRE_LAUNCH_ORDERS_DISABLED");

  // Invalid email rejected (400)
  const badEmailRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/prelaunch/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "not-an-email", launchNotificationConsent: true }),
    }),
    env,
    {},
  );
  assert.equal(badEmailRes.status, 400);

  // Missing explicit consent rejected (400)
  const noConsentRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/prelaunch/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "visitor@example.com", launchNotificationConsent: false }),
    }),
    env,
    {},
  );
  assert.equal(noConsentRes.status, 400);

  // Valid launch-only notification succeeds (201) with 30-day KV TTL and clean UTM capture
  const okRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/prelaunch/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "visitor@example.com",
        launchNotificationConsent: true,
        marketingNewsletterConsent: false,
        utm: { utm_source: "instagram", utm_medium: "paid_social", utm_campaign: "bg_demand_test_1" },
      }),
    }),
    env,
    {},
  );
  assert.equal(okRes.status, 201);
  const okJson = await okRes.json();
  assert.equal(okJson.ok, true);
  assert.equal(okJson.isOrder, false);
  assert.equal(okJson.marketingNewsletterConsent, false);
  assert.equal(okJson.retentionDays, 30);
  assert.equal(lastTtl, 30 * 24 * 60 * 60);
  assert.equal(okJson.utm?.utm_source, "instagram");
  assert.equal(kvStore.has("prelaunch:visitor@example.com"), true);

  // Unsubscribe removes email from KV (200)
  const unsubRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/prelaunch/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "visitor@example.com" }),
    }),
    env,
    {},
  );
  assert.equal(unsubRes.status, 200);
  assert.equal(kvStore.has("prelaunch:visitor@example.com"), false);

  // TEST 100% promo banner filter & Footer i18n key fix
  const annSrc = fs.readFileSync(
    path.join(ROOT, "src/components/announcements/SmallAnnouncements.jsx"),
    "utf8",
  );
  assert.ok(annSrc.includes("isBlockedTestPromoAnnouncement"));
  const footerSrc = fs.readFileSync(
    path.join(ROOT, "src/components/footer/Footer.jsx"),
    "utf8",
  );
  assert.ok(!footerSrc.includes("footer.allRightsReserved"));
});

import {
  LAUNCH_STAGE,
  OPERATOR_CONFIG,
  evaluateLaunchReadiness,
  getMissingOperatorFields,
  isDestinationCountryAllowed,
  isOperatorIdentityConfirmed,
} from "../src/data/operatorConfig.js";
import {
  _resetUtmStateForTests,
  captureUtmFromSearch,
  getStoredSessionUtm,
} from "../src/utils/utmAttribution.js";

test("Authoritative operatorConfig: confirmed owner details without fabricated EIK/VAT/EGN & in-memory UTM attribution never touches sessionStorage", () => {
  // 1. Operator config reflects confirmed owner identity while staying honest about pending company registration
  assert.equal(OPERATOR_CONFIG.isPreLaunchMode, false);
  assert.equal(OPERATOR_CONFIG.isRegisteredCompany, false);
  assert.equal(OPERATOR_CONFIG.launchStage, LAUNCH_STAGE.LEGAL_SETUP_IN_PROGRESS);
  assert.equal(isOperatorIdentityConfirmed(OPERATOR_CONFIG), true);
  assert.deepEqual(getMissingOperatorFields(OPERATOR_CONFIG), []);
  assert.equal(OPERATOR_CONFIG.contactEmail, "alwardaperf@gmail.com");
  assert.equal(OPERATOR_CONFIG.phone, "+359879485078");
  assert.equal(isDestinationCountryAllowed("BG"), true);
  assert.equal(isDestinationCountryAllowed("RO"), true);
  assert.equal(isDestinationCountryAllowed("GR"), true);
  assert.equal(isDestinationCountryAllowed("HU"), false);
  const readiness = evaluateLaunchReadiness(OPERATOR_CONFIG);
  assert.equal(readiness.canAcceptLivePublicOrders, false);
  assert.ok(readiness.blockers.length >= 3);

  // 2. In-memory UTM attribution survives SPA navigation, rejects unsafe values, never writes sessionStorage, and resets on full reload
  const prevSS = globalThis.sessionStorage;
  let ssWriteCalled = false;
  globalThis.sessionStorage = {
    getItem: () => null,
    setItem: () => {
      ssWriteCalled = true;
    },
    removeItem: () => {},
  };
  _resetUtmStateForTests();
  try {
    const landed = captureUtmFromSearch(
      "?utm_source=instagram&utm_medium=paid_social&utm_campaign=bg_oud_01&utm_content=reel_1&utm_term=bad value@email.com",
    );
    assert.equal(ssWriteCalled, false, "utmAttribution must NEVER write to sessionStorage");
    assert.equal(landed.utm_source, "instagram");
    assert.equal(landed.utm_campaign, "bg_oud_01");
    assert.equal(landed.utm_term, undefined, "Unsafe/PII-like UTM values must be rejected");

    // Navigating to /perfume/khamrah (no query string) preserves in-memory UTMs
    const afterNav = captureUtmFromSearch("");
    assert.equal(afterNav.utm_source, "instagram");
    assert.equal(afterNav.utm_campaign, "bg_oud_01");
    assert.deepEqual(getStoredSessionUtm(), landed);

    // Simulating full page reload resets in-memory state cleanly
    _resetUtmStateForTests();
    assert.deepEqual(getStoredSessionUtm(), {});
  } finally {
    globalThis.sessionStorage = prevSS;
    _resetUtmStateForTests();
  }
});

test("Audit Round 2: fail-closed KV (503), oversized email/body/honeypot rejection, admin order blocking in PRE_LAUNCH_MODE, and no retired Supabase fallback", async () => {
  const secretEnv = { SESSION_SECRET: "test-hmac-secret-123", PRE_LAUNCH_MODE: "true" };

  // 1. Missing PRELAUNCH_NOTIFY_KV returns 503 on both notify and unsubscribe (never 201/200)
  const noKvNotify = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/prelaunch/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "visitor@example.com", launchNotificationConsent: true }),
    }),
    secretEnv,
    {},
  );
  assert.equal(noKvNotify.status, 503);

  const noKvUnsub = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/prelaunch/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "visitor@example.com" }),
    }),
    secretEnv,
    {},
  );
  assert.equal(noKvUnsub.status, 503);

  // 2. Oversized email (> 254 chars) -> 400
  const kvEnv = {
    ...secretEnv,
    PRELAUNCH_NOTIFY_KV: { put: async () => {}, delete: async () => {} },
  };
  const longEmail = `${"a".repeat(250)}@example.com`;
  const longEmailRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/prelaunch/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: longEmail, launchNotificationConsent: true }),
    }),
    kvEnv,
    {},
  );
  assert.equal(longEmailRes.status, 400);

  // 3. Oversized request body (> 4096 bytes) -> 413
  const bigBodyRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/prelaunch/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "visitor@example.com",
        launchNotificationConsent: true,
        padding: "x".repeat(5000),
      }),
    }),
    kvEnv,
    {},
  );
  assert.equal(bigBodyRes.status, 413);

  // 4. Honeypot submission -> 400
  const honeypotRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/prelaunch/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "bot@example.com",
        launchNotificationConsent: true,
        website: "https://spam.example",
      }),
    }),
    kvEnv,
    {},
  );
  assert.equal(honeypotRes.status, 400);

  // 5. PRE_LAUNCH_MODE blocks POST /api/rest/v1/orders_in_progress for anonymous, customer, AND admin
  const adminToken = await signSessionToken(
    { id: "admin-1", email: "admin@example.com", status: "privileged", roles: ["admin"] },
    secretEnv,
  );
  const custToken = await signSessionToken(
    { id: "user-1", email: "user@example.com", status: "user", roles: ["user"] },
    secretEnv,
  );
  for (const [label, cookie] of [
    ["anonymous", ""],
    ["customer", `alwarda_session=${encodeURIComponent(custToken)}`],
    ["admin", `alwarda_session=${encodeURIComponent(adminToken)}`],
  ]) {
    const res = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/rest/v1/orders_in_progress", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(cookie ? { cookie } : {}),
        },
        body: JSON.stringify({ status: "pending", content: {} }),
      }),
      secretEnv,
      {},
    );
    assert.equal(res.status, 503, `${label} must be blocked (503) from creating orders in PRE_LAUNCH_MODE`);
  }

  // 6. Retired Supabase fallback removed from utils/auth.js & retention wording aligned
  const authSrc = fs.readFileSync(path.join(ROOT, "utils/auth.js"), "utf8");
  assert.ok(!authSrc.includes("sb_publishable"), "Retired sb_publishable fallback must be removed from auth.js");
  assert.ok(!authSrc.includes("supabase.co"), "Retired supabase.co URL must be removed from auth.js");

  const prelaunchSrc = fs.readFileSync(
    path.join(ROOT, "src/components/legal/PreLaunchNotify.jsx"),
    "utf8",
  );
  assert.ok(
    prelaunchSrc.includes("automatically deleted 30 days after"),
    "PreLaunchNotify retention wording must state 30 days after submission",
  );
});

test("Compliance Implementation: cookie policy version invalidation, 7-route legal SSR, readiness API, country gate (BG/RO/GR only, HU blocked), and server-side cosmetics gate", async () => {
  // 1. Cookie consent version change invalidates stale consent records
  const prevLS = globalThis.localStorage;
  globalThis.localStorage = createMockStorage();
  try {
    globalThis.localStorage.setItem(
      COOKIE_CONSENT_KEY,
      JSON.stringify({
        version: "0.9-stale",
        timestamp: "2026-01-01T00:00:00Z",
        necessary: true,
        analytics: true,
        marketing: true,
        decision: "accept_all",
      }),
    );
    assert.equal(getCookieConsent(), null, "Stale consent policy version must be invalidated");
    assert.equal(hasConsentFor("analytics"), false);
    assert.equal(hasConsentFor("marketing"), false);
  } finally {
    globalThis.localStorage = prevLS;
  }

  // 2. All 7 legal routes return SSR HTML with confirmed owner contact & zero raw [PLACEHOLDER] tokens
  const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const ssrEnv = {
    ASSETS: {
      fetch: async () =>
        new Response(indexHtml, {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
    },
  };
  for (const page of LEGAL_PAGE_REGISTRY) {
    const res = await worker.fetch(
      new Request(`https://al-warda.egor-grebennykov.workers.dev${page.route}`),
      ssrEnv,
      {},
    );
    assert.equal(res.status, 200, `Expected 200 for ${page.route}`);
    const html = await res.text();
    assert.ok(html.includes(`<h1>${page.title}</h1>`), `SSR missing H1 on ${page.route}`);
    assert.ok(html.includes("alwardaperf@gmail.com"), `SSR missing confirmed email on ${page.route}`);
    assert.ok(!/\[[A-Z][A-Z0-9 _/,-]{3,}\]/.test(html), `SSR must not expose raw bracketed placeholders on ${page.route}`);
  }

  // 3. GET /api/store/readiness exposes structured readiness status and blockers
  const readyRes = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/api/store/readiness"),
    {},
    {},
  );
  assert.equal(readyRes.status, 200);
  const readyJson = await readyRes.json();
  assert.equal(readyJson.canAcceptLivePublicOrders, false);
  assert.deepEqual(readyJson.supportedCountries, ["BG", "RO", "GR"]);
  assert.deepEqual(readyJson.disabledCountries, ["HU"]);
  assert.ok(Array.isArray(readyJson.blockers) && readyJson.blockers.length >= 3);

  // 4. Server-side country gate (blocks HU) & Cosmetics Regulation (EC) 1223/2009 gate on POST /api/orders
  const prevFetch = globalThis.fetch;
  const env = {
    SESSION_SECRET: "test-hmac-secret-compliance-gates",
    NHOST_GRAPHQL_URL: "https://mock-nhost.local/v1/graphql",
    NHOST_ADMIN_SECRET: "mock-admin-secret",
    REQUIRE_COSMETICS_COMPLIANCE: "true",
  };
  const token = await signSessionToken(
    { id: "buyer-bg-1", email: "buyer@example.com", status: "user", roles: ["user"] },
    env,
  );
  const cookie = `alwarda_session=${encodeURIComponent(token)}`;

  const verifiedStock = {
    id: 201,
    name: "Verified Perfume 100ml",
    price: 55.0,
    in_stock: true,
    info: {
      cosmeticsCompliance: {
        inciIngredients: "Alcohol Denat., Parfum, Aqua",
        responsiblePersonName: "Verified EU RP GmbH",
        responsiblePersonAddress: "Am Burgberg 1, 76777 Neupotz, Germany",
        countryOfOrigin: "UAE",
        batchNumber: "BATCH-2026-01",
        paoOrExpiry: "36M",
        warnings: "Flammable. Keep away from heat and flame.",
        manufacturerName: "Lattafa Perfumes Ind. LLC",
        supplierName: "Luxus Aroma GmbH",
        proofOfPurchaseRef: "INV-2026-0001",
        labelPhotoUrls: ["https://internal.local/labels/201.jpg"],
        verified: true,
        verifiedBy: "owner",
        verifiedAt: "2026-12-06T12:00:00Z",
      },
    },
  };
  const unverifiedStock = {
    id: 202,
    name: "Unverified Perfume 100ml",
    price: 49.0,
    in_stock: true,
    info: {},
  };

  globalThis.fetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (body.query.includes("OrderStocks")) {
      const requestedIds = body.variables?.ids || [];
      const rows = [verifiedStock, unverifiedStock].filter((s) => requestedIds.includes(s.id));
      return new Response(JSON.stringify({ data: { stocks: rows } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (body.query.includes("InsertOrder")) {
      return new Response(JSON.stringify({ data: { insert_orders_in_progress_one: { id: "uuid-ok-201" } } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ data: {} }), { status: 200 });
  };

  try {
    // 4a. Unverified SKU is blocked (400 PRODUCT_COMPLIANCE_NOT_VERIFIED)
    const unverifiedRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          items: [{ id: 202, quantity: 1 }],
          paymentMethod: "cash_on_delivery",
          address: { country: "Bulgaria", countryIso: "BG", city: "Sofia", street: "Vitosha 1" },
          consents: { terms: { accepted: true, version: "1.1" } },
          idempotencyKey: "idem-unverified-202",
        }),
      }),
      env,
      {},
    );
    assert.equal(unverifiedRes.status, 400);
    const unverifiedJson = await unverifiedRes.json();
    assert.equal(unverifiedJson.code, "PRODUCT_COMPLIANCE_NOT_VERIFIED");
    assert.deepEqual(unverifiedJson.unverifiedStockIds, [202]);

    // 4b. Verified SKU to Hungary (HU) is blocked (400 UNSUPPORTED_DESTINATION_COUNTRY)
    const huRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          items: [{ id: 201, quantity: 1 }],
          paymentMethod: "cash_on_delivery",
          address: { country: "Hungary", countryIso: "HU", city: "Budapest", street: "Andrassy 1" },
          consents: { terms: { accepted: true, version: "1.1" } },
          idempotencyKey: "idem-hu-blocked-201",
        }),
      }),
      env,
      {},
    );
    assert.equal(huRes.status, 400);
    const huJson = await huRes.json();
    assert.equal(huJson.code, "UNSUPPORTED_DESTINATION_COUNTRY");
    assert.equal(huJson.countryCode, "HU");

    // 4c. Verified SKU to Greece (GR) succeeds (201)
    const grRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          items: [{ id: 201, quantity: 1 }],
          paymentMethod: "cash_on_delivery",
          address: { country: "Greece", countryIso: "GR", city: "Thessaloniki", street: "Tsimiski 10" },
          consents: { terms: { accepted: true, version: "1.1" } },
          idempotencyKey: "idem-gr-ok-201",
        }),
      }),
      env,
      {},
    );
    assert.equal(grRes.status, 201);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("Post-Implementation Hardening E2E: production CoD blocked, PayPal direct-API unverified SKU & HU blocked, live webhook uses api-m.paypal.com, failed capture marks payment_failed, and capture sends EmailJS order_confirmation", async () => {
  const prevFetch = globalThis.fetch;
  const sharedKv = createMemoryRevocationKv();
  const prodEnv = {
    ENVIRONMENT: "production",
    PAYPAL_ENVIRONMENT: "sandbox", // simulates wrangler.jsonc var while prod runtime enforces live
    SESSION_SECRET: "prod-hardening-secret-xyz",
    SESSION_REVOCATION_KV: sharedKv,
    NHOST_GRAPHQL_URL: "https://mock-nhost.local/v1/graphql",
    NHOST_ADMIN_SECRET: "mock-admin-secret",
    PAYPAL_LIVE_CLIENT_ID: "live-client-id-abc",
    PAYPAL_LIVE_CLIENT_SECRET: "live-secret-xyz",
    PAYPAL_LIVE_WEBHOOK_ID: "WH-LIVE-123",
    VITE_EMAILJS_SERVICE_ID: "service_test",
    VITE_EMAILJS_TEMPLATE_ID: "template_test",
    VITE_EMAILJS_PUBLIC_KEY: "public_test",
  };
  const token = await signSessionToken(
    { id: "cust-prod-1", firstName: "Maria", email: "maria@example.com", status: "user", roles: ["user"] },
    prodEnv,
  );
  const cookie = `alwarda_session=${encodeURIComponent(token)}`;

  const verifiedStock = {
    id: 301,
    name: "Lattafa Khamrah Verified 100ml",
    price: 35.0,
    in_stock: true,
    info: {
      cosmeticsCompliance: {
        inciIngredients: "Alcohol Denat., Parfum, Aqua",
        responsiblePersonName: "EU RP GmbH",
        responsiblePersonAddress: "Am Burgberg 1, 76777 Neupotz, Germany",
        countryOfOrigin: "UAE",
        batchNumber: "B2026-301",
        paoOrExpiry: "36M",
        warnings: "Flammable. Keep away from heat.",
        manufacturerName: "Lattafa Perfumes",
        supplierName: "Luxus Aroma GmbH",
        proofOfPurchaseRef: "INV-2026-301",
        labelPhotoUrls: ["https://internal.local/301.jpg"],
        verified: true,
        verifiedBy: "owner",
        verifiedAt: "2026-12-06T12:00:00Z",
      },
    },
  };
  const unverifiedStock = {
    id: 302,
    name: "Unverified Perfume 100ml",
    price: 30.0,
    in_stock: true,
    info: {},
  };

  let webhookVerifyUrlCalled = null;
  const emailJsPayloads = [];
  let captureShouldFailAmount = false;
  let lastCreatedTotal = "0.00";
  const waitUntilPromises = [];

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u === "https://api-m.paypal.com/v1/oauth2/token") {
      return new Response(JSON.stringify({ access_token: "live-pp-token", expires_in: 3600 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (u === "https://api-m.paypal.com/v2/checkout/orders") {
      const b = JSON.parse(opts.body);
      lastCreatedTotal = b.purchase_units[0].amount.value;
      return new Response(JSON.stringify({ id: "PP-LIVE-ORD-301", status: "CREATED" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (u === "https://api-m.paypal.com/v2/checkout/orders/PP-LIVE-ORD-301/capture") {
      return new Response(
        JSON.stringify({
          id: "PP-LIVE-ORD-301",
          status: captureShouldFailAmount ? "DECLINED" : "COMPLETED",
          purchase_units: [
            {
              payments: {
                captures: [
                  {
                    id: "PP-LIVE-CAP-301",
                    status: captureShouldFailAmount ? "DECLINED" : "COMPLETED",
                    amount: {
                      currency_code: "EUR",
                      value: captureShouldFailAmount ? "0.01" : lastCreatedTotal,
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      );
    }
    if (u.endsWith("/v1/notifications/verify-webhook-signature")) {
      webhookVerifyUrlCalled = u;
      return new Response(JSON.stringify({ verification_status: "SUCCESS" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (u === "https://api.emailjs.com/api/v1.0/email/send") {
      emailJsPayloads.push(JSON.parse(opts.body));
      return new Response("OK", { status: 200 });
    }
    const body = JSON.parse(opts.body || "{}");
    if (body.query?.includes("OrderStocks")) {
      const ids = body.variables?.ids || [];
      return new Response(
        JSON.stringify({ data: { stocks: [verifiedStock, unverifiedStock].filter((s) => ids.includes(s.id)) } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (body.query?.includes("InsertOrder")) {
      return new Response(
        JSON.stringify({ data: { insert_orders_in_progress_one: { id: "uuid-live-301" } } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (body.query?.includes("UpdateOrderContent")) {
      return new Response(
        JSON.stringify({ data: { update_orders_in_progress_by_pk: { id: "uuid-live-301" } } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(JSON.stringify({ data: {} }), { status: 200 });
  };

  try {
    // 1. Direct POST /api/orders with cash_on_delivery is blocked in production
    const codRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          items: [{ id: 301, quantity: 1 }],
          paymentMethod: "cash_on_delivery",
          address: { country: "Bulgaria", countryIso: "BG", city: "Sofia", street: "Vitosha 1" },
          consents: { terms: { accepted: true, version: "1.1" } },
          idempotencyKey: "prod-cod-block-1",
        }),
      }),
      prodEnv,
      {},
    );
    assert.equal(codRes.status, 400);
    assert.equal((await codRes.json()).code, "PAYMENT_METHOD_NOT_ENABLED");

    // 2. Direct POST /api/payments/paypal/create-order with unverified SKU is blocked in production
    const unvPpRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          items: [{ id: 302, quantity: 1 }],
          address: { country: "Bulgaria", countryIso: "BG", city: "Sofia", street: "Vitosha 1" },
          consents: { terms: { accepted: true, version: "1.1" } },
          idempotencyKey: "prod-pp-unverified-302",
        }),
      }),
      prodEnv,
      {},
    );
    assert.equal(unvPpRes.status, 400);
    assert.equal((await unvPpRes.json()).code, "PRODUCT_COMPLIANCE_NOT_VERIFIED");

    // 3. Direct POST /api/payments/paypal/create-order to Hungary (HU) is blocked
    const huPpRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          items: [{ id: 301, quantity: 1 }],
          address: { country: "Hungary", countryIso: "HU", city: "Budapest", street: "Main 1" },
          consents: { terms: { accepted: true, version: "1.1" } },
          idempotencyKey: "prod-pp-hu-301",
        }),
      }),
      prodEnv,
      {},
    );
    assert.equal(huPpRes.status, 400);
    assert.equal((await huPpRes.json()).code, "UNSUPPORTED_DESTINATION_COUNTRY");

    // 4. Verified SKU to Romania (RO) succeeds -> create-order (201)
    const createOkRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          items: [{ id: 301, quantity: 1 }],
          address: { recipientName: "Maria Popescu", country: "Romania", countryIso: "RO", city: "Bucharest", street: "Victoriei 10" },
          consents: { terms: { accepted: true, version: "1.1" } },
          idempotencyKey: "prod-pp-ro-301",
        }),
      }),
      prodEnv,
      {},
    );
    assert.equal(createOkRes.status, 201);

    // 5. Failed/declined PayPal capture marks payment_failed (402) and does NOT send confirmation email
    captureShouldFailAmount = true;
    const failCapRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/capture-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ paypalOrderId: "PP-LIVE-ORD-301" }),
      }),
      prodEnv,
      { waitUntil: (p) => waitUntilPromises.push(p) },
    );
    assert.equal(failCapRes.status, 402);
    assert.equal((await failCapRes.json()).order.paymentStatus, "payment_failed");
    assert.equal(emailJsPayloads.length, 0);

    // 6. Successful PayPal capture marks payment_received (200) and dispatches EmailJS order_confirmation email
    captureShouldFailAmount = false;
    const okCapRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/capture-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ paypalOrderId: "PP-LIVE-ORD-301" }),
      }),
      prodEnv,
      { waitUntil: (p) => waitUntilPromises.push(p) },
    );
    assert.equal(okCapRes.status, 200);
    await Promise.all(waitUntilPromises);
    const customerConfirmation = emailJsPayloads.find(
      (payload) => payload.template_params.to_email === "maria@example.com",
    );
    assert.ok(customerConfirmation, "Customer order confirmation email must be dispatched on paid capture");
    assert.equal(customerConfirmation.template_id, "template_test");

    // 7. Live webhook in production verifies against api-m.paypal.com (NOT sandbox)
    const liveWhRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/payments/paypal/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "paypal-auth-algo": "SHA256withRSA",
          "paypal-cert-url": "https://api.paypal.com/v1/notifications/certs/CERT-LIVE",
          "paypal-transmission-id": "tx-live-1",
          "paypal-transmission-sig": "LIVE_SIG",
          "paypal-transmission-time": "2026-12-06T14:00:00Z",
        },
        body: JSON.stringify({
          id: "WH-LIVE-EVT-1",
          event_type: "PAYMENT.CAPTURE.COMPLETED",
          resource: { id: "PP-LIVE-CAP-301", supplementary_data: { related_ids: { order_id: "PP-LIVE-ORD-301" } } },
        }),
      }),
      prodEnv,
      {},
    );
    assert.equal(liveWhRes.status, 200);
    assert.equal(
      webhookVerifyUrlCalled,
      "https://api-m.paypal.com/v1/notifications/verify-webhook-signature",
      "Production live webhooks must verify against api-m.paypal.com",
    );
  } finally {
    globalThis.fetch = prevFetch;
  }
});
