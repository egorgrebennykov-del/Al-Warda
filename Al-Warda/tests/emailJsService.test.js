import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  ALLOWED_TEMPLATES,
  EMAILJS_API_URL,
  isEmailJsConfigured,
  renderEmailTemplate,
  resetRateLimitsForTests,
  sendEmailJsEmail,
} from "../server/emailJsService.js";
import {
  handleEmailSendRoute,
  handleEmailTestRoute,
  resetEmailDailyLimitsForTests,
} from "../server/emailRoutes.js";
import { sendVerificationCodeEmail } from "../utils/auth.js";

const originalFetch = globalThis.fetch;
const originalLocation = globalThis.location;
const emailJsEnv = {
  VITE_EMAILJS_SERVICE_ID: "service_test",
  VITE_EMAILJS_TEMPLATE_ID: "template_test",
  VITE_EMAILJS_PUBLIC_KEY: "public_test",
};

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalLocation === undefined) {
    delete globalThis.location;
  } else {
    globalThis.location = originalLocation;
  }
  resetRateLimitsForTests();
  resetEmailDailyLimitsForTests();
});

function makeJsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("emailJsService", () => {
  it("renders all allowed email templates", () => {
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

    for (const template of ALLOWED_TEMPLATES) {
      const rendered = renderEmailTemplate(template, samples[template]);
      assert.ok(rendered.subject);
      assert.ok(rendered.text);
      assert.match(rendered.html, /AL-WARDA/);
    }

    const verificationEmail = renderEmailTemplate(
      "registration_verification",
      {
        code: "123456",
        firstName: "<Amina>",
        subject: "Registration code",
        text: "Hello, <Amina>!\n\nYour code is:\n\n123456\n\nCheck Spam if needed.",
      },
    );
    assert.match(verificationEmail.html, /&lt;Amina&gt;/);
    assert.match(verificationEmail.html, /user-select:all/);
    assert.match(verificationEmail.html, /123456/);
    assert.match(verificationEmail.text, /Check Spam/);
  });

  it("requires the existing service, template, and public key configuration", async () => {
    assert.equal(isEmailJsConfigured(emailJsEnv), true);
    assert.equal(isEmailJsConfigured({}), false);
    globalThis.fetch = async () => {
      throw new Error("EmailJS must not be called without configuration");
    };

    const result = await sendEmailJsEmail({
      to: "customer@example.com",
      template: "registration_verification",
      data: { code: "123456" },
      env: {},
      skipLogging: true,
    });

    assert.equal(result.success, false);
    assert.equal(result.statusCode, 503);
    assert.equal(result.error, "EMAILJS_CONFIGURATION_MISSING");
  });

  it("sends through EmailJS REST using the configured template", async () => {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, EMAILJS_API_URL);
      assert.equal(options.method, "POST");
      const payload = JSON.parse(options.body);
      assert.equal(payload.lib_version, "5.0.3");
      assert.equal(payload.service_id, emailJsEnv.VITE_EMAILJS_SERVICE_ID);
      assert.equal(payload.template_id, emailJsEnv.VITE_EMAILJS_TEMPLATE_ID);
      assert.equal(payload.user_id, emailJsEnv.VITE_EMAILJS_PUBLIC_KEY);
      assert.equal(payload.template_params.to_email, "customer@example.com");
      assert.equal(payload.template_params.code, "123456");
      assert.match(payload.template_params.message, /123456/);
      assert.match(payload.template_params.email_html, /lang="bg"/);
      assert.match(payload.template_params.email_html, /Здравейте/);
      return new Response("OK", { status: 200 });
    };

    const result = await sendEmailJsEmail({
      to: "Customer@Example.com",
      template: "registration_verification",
      data: {
        code: "123456",
        firstName: "Amina",
        language: "bg",
        text: "Здравейте, Amina!\n\nКодът ви е:\n\n123456",
      },
      env: emailJsEnv,
      skipLogging: true,
    });

    assert.equal(result.success, true);
    assert.equal(result.provider, "emailjs");
    assert.equal(result.recipient, "customer@example.com");
  });

  it("rejects invalid recipient addresses without calling EmailJS", async () => {
    globalThis.fetch = async () => {
      throw new Error("EmailJS must not be called for an invalid address");
    };
    const result = await sendEmailJsEmail({
      to: "bad@@email",
      template: "admin_notification",
      data: { eventTitle: "Test", summary: "Body" },
      env: emailJsEnv,
      skipLogging: true,
    });
    assert.equal(result.success, false);
    assert.equal(result.statusCode, 400);
  });
});

describe("email routes", () => {
  it("rejects unauthorized test and privileged email requests", async () => {
    const testResponse = await handleEmailTestRoute(
      new Request("https://al-warda.example/api/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: "owner@example.com" }),
      }),
      emailJsEnv,
      makeJsonResponse,
    );
    assert.equal(testResponse.status, 401);

    const orderResponse = await handleEmailSendRoute(
      new Request("https://al-warda.example/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template: "order_confirmation",
          orderId: "1001",
        }),
      }),
      emailJsEnv,
      makeJsonResponse,
    );
    assert.equal(orderResponse.status, 401);
  });

  it("enforces template allowlisting, OTP validation, and recipient rate limits", async () => {
    const badTemplate = await handleEmailSendRoute(
      new Request("https://al-warda.example/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: "customer@example.com",
          template: "arbitrary_template",
        }),
      }),
      emailJsEnv,
      makeJsonResponse,
    );
    assert.equal(badTemplate.status, 400);

    const badCode = await handleEmailSendRoute(
      new Request("https://al-warda.example/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: "customer@example.com",
          template: "registration_verification",
          data: { code: "bad" },
        }),
      }),
      emailJsEnv,
      makeJsonResponse,
    );
    assert.equal(badCode.status, 400);

    const unavailableLimit = await handleEmailSendRoute(
      new Request("https://al-warda.example/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: "production@example.com",
          template: "registration_verification",
          data: { code: "123456" },
        }),
      }),
      { ...emailJsEnv, ENVIRONMENT: "production" },
      makeJsonResponse,
    );
    assert.equal(unavailableLimit.status, 503);
    assert.equal(
      (await unavailableLimit.json()).error,
      "EMAIL_CODE_LIMIT_UNAVAILABLE",
    );

    let sendCount = 0;
    const dailyKvValues = new Map();
    const quotaEnv = {
      ...emailJsEnv,
      SESSION_REVOCATION_KV: {
        get: async (key) => dailyKvValues.get(key) || null,
        put: async (key, value) => dailyKvValues.set(key, value),
      },
    };
    globalThis.fetch = async (url) => {
      assert.equal(url, EMAILJS_API_URL);
      sendCount += 1;
      return new Response("OK", { status: 200 });
    };
    for (let i = 0; i < 3; i += 1) {
      const response = await handleEmailSendRoute(
        new Request("https://al-warda.example/api/email/send", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "cf-connecting-ip": "1.2.3.4",
          },
          body: JSON.stringify({
            to: "customer@example.com",
            template: "registration_verification",
            data: { code: "123456", firstName: "Amina" },
          }),
        }),
        quotaEnv,
        makeJsonResponse,
      );
      assert.equal(response.status, 200);
    }

    const limitedResponse = await handleEmailSendRoute(
      new Request("https://al-warda.example/api/email/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "1.2.3.4",
        },
        body: JSON.stringify({
          to: "customer@example.com",
          template: "registration_verification",
          data: { code: "123456", firstName: "Amina" },
        }),
      }),
      quotaEnv,
      makeJsonResponse,
    );
    assert.equal(limitedResponse.status, 429);
    assert.equal(
      (await limitedResponse.json()).error,
      "EMAIL_CODE_DAILY_LIMIT",
    );
    assert.equal(sendCount, 3);

    const otherRecipientResponse = await handleEmailSendRoute(
      new Request("https://al-warda.example/api/email/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "1.2.3.4",
        },
        body: JSON.stringify({
          to: "other@example.com",
          template: "registration_verification",
          data: { code: "654321", firstName: "Amina" },
        }),
      }),
      quotaEnv,
      makeJsonResponse,
    );
    assert.equal(otherRecipientResponse.status, 200);
    assert.equal(sendCount, 4);
  });
});

describe("verification code email client", () => {
  it("requests verification email delivery through the server", async () => {
    let requestBody;
    globalThis.fetch = async (url, options) => {
      assert.equal(url, "/api/email/send");
      requestBody = JSON.parse(options.body);
      return makeJsonResponse({ result: { provider: "emailjs" } });
    };

    const result = await sendVerificationCodeEmail({
      email: "Customer@Example.com",
      code: "123456",
      purpose: "reset",
      firstName: "<Amina>",
      language: "bg-BG",
    });

    assert.equal(requestBody.to, "customer@example.com");
    assert.equal(requestBody.template, "password_recovery");
    assert.equal(requestBody.data.code, "123456");
    assert.equal(requestBody.data.language, "bg");
    assert.match(requestBody.data.subject, /Код за смяна/);
    assert.match(requestBody.data.text, /<Amina>/);
    assert.match(requestBody.data.text, /Здравейте/);
    assert.doesNotMatch(requestBody.data.text, /Здравствуйте/);
    assert.equal(result.provider, "emailjs");
  });

  it("does not submit malformed codes", async () => {
    globalThis.fetch = async () => {
      throw new Error("fetch should not be called");
    };

    await assert.rejects(
      sendVerificationCodeEmail({
        email: "customer@example.com",
        code: "12x",
        language: "en",
      }),
      /Could not send verification code/,
    );
  });

  it("surfaces the daily verification email limit from the server", async () => {
    globalThis.fetch = async () =>
      makeJsonResponse({ error: "EMAIL_CODE_DAILY_LIMIT" }, 429);

    await assert.rejects(
      sendVerificationCodeEmail({
        email: "customer@example.com",
        code: "123456",
        language: "en",
      }),
      /EMAIL_CODE_DAILY_LIMIT/,
    );
  });
});
