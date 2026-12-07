import assert from "node:assert/strict";
import { after, afterEach, describe, it } from "node:test";
import {
  ALLOWED_TEMPLATES,
  DEFAULT_RESEND_FROM,
  TEST_RESEND_FROM,
  RESEND_API_URL,
  TEST_RESEND_RECIPIENT,
  renderEmailTemplate,
  resetRateLimitsForTests,
  sendResendEmail,
  validateEmailAddress,
} from "../server/resendEmailService.js";
import {
  handleEmailSendRoute,
  handleEmailTestRoute,
} from "../server/emailRoutes.js";

const originalFetch = globalThis.fetch;
const originalResendKey = globalThis.process?.env?.RESEND_API_KEY;
if (globalThis.process?.env) {
  delete globalThis.process.env.RESEND_API_KEY;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  resetRateLimitsForTests();
});

after(() => {
  if (originalResendKey !== undefined && globalThis.process?.env) {
    globalThis.process.env.RESEND_API_KEY = originalResendKey;
  }
});

function makeJsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("resendEmailService", () => {
  it("renders all allowed templates with Al-Warda luxury English layout", () => {
    const samples = {
      registration_verification: { code: "123456", firstName: "Amina" },
      password_recovery: { code: "654321", firstName: "Amina" },
      order_confirmation: {
        orderId: "1042",
        customerName: "Amina",
        total: "49.90 EUR",
        items: [{ title: "Lattafa Asad", quantity: 1, price: "29.90 EUR" }],
      },
      order_status_update: {
        orderId: "1042",
        status: "Shipped",
        note: "Tracking: BG123456",
      },
      admin_notification: {
        eventTitle: "New Order",
        summary: "Order #1042 placed.",
      },
      inquiry_reply: { userName: "Guest", text: "Thank you for contacting us." },
    };

    for (const tpl of ALLOWED_TEMPLATES) {
      const rendered = renderEmailTemplate(tpl, samples[tpl]);
      assert.ok(rendered.subject.length > 0);
      assert.match(rendered.html, /AL-WARDA/);
      assert.match(rendered.html, /#d4af37/);
      assert.ok(rendered.text.length > 0);
    }
  });

  it("delivers email successfully via Resend REST API in test mode", async () => {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, RESEND_API_URL);
      assert.equal(options.method, "POST");
      assert.equal(options.headers.Authorization, "Bearer re_test_key");
      const body = JSON.parse(options.body);
      assert.equal(body.from, TEST_RESEND_FROM);
      assert.deepEqual(body.to, [TEST_RESEND_RECIPIENT]);
      assert.match(body.html, /123456/);
      return makeJsonResponse({ id: "msg_123" }, 200);
    };

    const result = await sendResendEmail({
      to: TEST_RESEND_RECIPIENT,
      template: "registration_verification",
      data: { code: "123456", firstName: "Egor" },
      env: { RESEND_API_KEY: "re_test_key" },
      testMode: true,
      skipLogging: true,
    });

    assert.equal(result.success, true);
    assert.equal(result.provider, "resend");
    assert.equal(result.messageId, "msg_123");
    assert.equal(result.from, TEST_RESEND_FROM);
  });

  it("rejects invalid email addresses without calling fetch", async () => {
    globalThis.fetch = async () => {
      throw new Error("fetch should not be called for invalid email");
    };
    assert.equal(validateEmailAddress("not-an-email"), null);
    const result = await sendResendEmail({
      to: "bad@@email",
      template: "admin_notification",
      data: { eventTitle: "Test", summary: "Body" },
      env: { RESEND_API_KEY: "re_test_key" },
      skipLogging: true,
    });
    assert.equal(result.success, false);
    assert.equal(result.statusCode, 400);
  });

  it("handles missing RESEND_API_KEY safely", async () => {
    const result = await sendResendEmail({
      to: TEST_RESEND_RECIPIENT,
      template: "admin_notification",
      data: { eventTitle: "Test", summary: "Body" },
      env: {},
      skipLogging: true,
    });
    assert.equal(result.success, false);
    assert.equal(result.statusCode, 500);
    assert.match(result.error, /RESEND_API_KEY/);
  });

  it("surfaces Resend API failures cleanly", async () => {
    globalThis.fetch = async () =>
      makeJsonResponse({ message: "API key is invalid" }, 401);

    const result = await sendResendEmail({
      to: TEST_RESEND_RECIPIENT,
      template: "admin_notification",
      data: { eventTitle: "Test", summary: "Body" },
      env: { RESEND_API_KEY: "re_bad" },
      skipLogging: true,
    });
    assert.equal(result.success, false);
    assert.equal(result.statusCode, 401);
    assert.match(result.error, /invalid/i);
  });

  it("sanitizes Resend domain verification errors so raw provider details never leak to clients", async () => {
    globalThis.fetch = async () =>
      makeJsonResponse(
        {
          message:
            "The gmail.com domain is not verified. Please, add and verify your domain on https://resend.com/domains",
        },
        403,
      );

    const result = await sendResendEmail({
      to: TEST_RESEND_RECIPIENT,
      template: "registration_verification",
      data: { code: "123456", firstName: "Test" },
      env: { RESEND_API_KEY: "re_test" },
      skipLogging: true,
    });
    assert.equal(result.success, false);
    assert.equal(result.statusCode, 503);
    assert.equal(result.error, "EMAIL_SERVICE_NOT_CONFIGURED");
  });
});

describe("emailRoutes security & rate limiting", () => {
  it("rejects unauthorized requests to /api/email/test and privileged templates", async () => {
    const reqTest = new Request("https://al-warda.example/api/email/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: TEST_RESEND_RECIPIENT }),
    });
    const resTest = await handleEmailTestRoute(reqTest, {}, makeJsonResponse);
    assert.equal(resTest.status, 401);

    const reqOrder = new Request("https://al-warda.example/api/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        template: "order_confirmation",
        orderId: "1001",
      }),
    });
    const resOrder = await handleEmailSendRoute(reqOrder, {}, makeJsonResponse);
    assert.equal(resOrder.status, 401);
  });

  it("rejects unsupported templates and enforces rate limiting", async () => {
    const badReq = new Request("https://al-warda.example/api/email/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "cf-connecting-ip": "1.2.3.4",
      },
      body: JSON.stringify({
        to: TEST_RESEND_RECIPIENT,
        template: "arbitrary_spam_template",
      }),
    });
    const badRes = await handleEmailSendRoute(badReq, {}, makeJsonResponse);
    assert.equal(badRes.status, 400);

    globalThis.fetch = async () => makeJsonResponse({ id: "msg_ok" }, 200);
    for (let i = 0; i < 3; i++) {
      const okReq = new Request("https://al-warda.example/api/email/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "1.2.3.4",
        },
        body: JSON.stringify({
          to: TEST_RESEND_RECIPIENT,
          template: "registration_verification",
          data: { code: "123456", firstName: "Test" },
        }),
      });
      const r = await handleEmailSendRoute(
        okReq,
        { RESEND_API_KEY: "re_test" },
        makeJsonResponse,
      );
      assert.equal(r.status, 200);
    }
    const limitedReq = new Request("https://al-warda.example/api/email/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "cf-connecting-ip": "1.2.3.4",
      },
      body: JSON.stringify({
        to: TEST_RESEND_RECIPIENT,
        template: "registration_verification",
        data: { code: "123456", firstName: "Test" },
      }),
    });
    const limitedRes = await handleEmailSendRoute(
      limitedReq,
      { RESEND_API_KEY: "re_test" },
      makeJsonResponse,
    );
    assert.equal(limitedRes.status, 429);
  });
});
