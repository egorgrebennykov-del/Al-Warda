/**
 * PayPal Orders v2 API & Webhook Signature Verification Service (Cloudflare Workers)
 *
 * Reads credentials exclusively from Cloudflare environment variables:
 * - PAYPAL_CLIENT_ID
 * - PAYPAL_CLIENT_SECRET (server-side ONLY — NEVER exposed to frontend)
 * - PAYPAL_ENVIRONMENT ("sandbox" | "live", defaults to "sandbox")
 * - PAYPAL_WEBHOOK_ID (required for webhook signature verification)
 */

const SANDBOX_API_BASE = "https://api-m.sandbox.paypal.com";
const LIVE_API_BASE = "https://api-m.paypal.com";

const tokenCache = {
  cacheKey: "",
  accessToken: "",
  expiresAtMs: 0,
};

function resolvePayPalCredentials(env = {}, environment = "sandbox", configuredEnv = "sandbox") {
  if (environment === "sandbox") {
    const allowGeneric = configuredEnv === "sandbox";
    const clientId = String(
      env?.PAYPAL_SANDBOX_CLIENT_ID ||
        env?.SANDBOX_PAYPAL_CLIENT_ID ||
        env?.PAYPAL_TEST_CLIENT_ID ||
        (allowGeneric ? env?.PAYPAL_CLIENT_ID || env?.VITE_PAYPAL_CLIENT_ID : "") ||
        "",
    ).trim();
    const clientSecret = String(
      env?.PAYPAL_SANDBOX_CLIENT_SECRET ||
        env?.SANDBOX_PAYPAL_CLIENT_SECRET ||
        env?.PAYPAL_TEST_CLIENT_SECRET ||
        (allowGeneric ? env?.PAYPAL_CLIENT_SECRET || env?.PAYPAL_SECRET : "") ||
        "",
    ).trim();
    return { clientId, clientSecret };
  }
  const allowGeneric = configuredEnv === "live";
  const clientId = String(
    env?.PAYPAL_LIVE_CLIENT_ID ||
      (allowGeneric ? env?.PAYPAL_CLIENT_ID || env?.VITE_PAYPAL_CLIENT_ID : "") ||
      "",
  ).trim();
  const clientSecret = String(
    env?.PAYPAL_LIVE_CLIENT_SECRET ||
      (allowGeneric ? env?.PAYPAL_CLIENT_SECRET || env?.PAYPAL_SECRET : "") ||
      "",
  ).trim();
  return { clientId, clientSecret };
}

export function getPayPalConfig(env = {}, { modeOverride = "" } = {}) {
  const rawEnv = String(
    env?.PAYPAL_ENVIRONMENT || env?.PAYPAL_MODE || env?.PAYPAL_ENV || "sandbox",
  )
    .trim()
    .toLowerCase();
  const configuredEnv = rawEnv === "live" || rawEnv === "production" ? "live" : "sandbox";
  const override = String(modeOverride || "").trim().toLowerCase();
  const environment =
    override === "live" || override === "sandbox" ? override : configuredEnv;
  const { clientId, clientSecret } = resolvePayPalCredentials(env, environment, configuredEnv);
  const webhookId = String(
    (environment === "live"
      ? env?.PAYPAL_LIVE_WEBHOOK_ID || env?.PAYPAL_WEBHOOK_ID
      : env?.PAYPAL_SANDBOX_WEBHOOK_ID || env?.PAYPAL_WEBHOOK_ID) || "",
  ).trim();
  const baseUrl = environment === "live" ? LIVE_API_BASE : SANDBOX_API_BASE;

  return {
    configured: Boolean(clientId && clientSecret),
    environment,
    clientId,
    baseUrl,
    webhookConfigured: Boolean(clientId && clientSecret && webhookId),
  };
}

export async function getPayPalAccessToken(env = {}, { modeOverride = "" } = {}) {
  const cfg = getPayPalConfig(env, { modeOverride });
  const rawEnv = String(
    env?.PAYPAL_ENVIRONMENT || env?.PAYPAL_MODE || env?.PAYPAL_ENV || "sandbox",
  )
    .trim()
    .toLowerCase();
  const configuredEnv = rawEnv === "live" || rawEnv === "production" ? "live" : "sandbox";
  const { clientSecret } = resolvePayPalCredentials(env, cfg.environment, configuredEnv);
  if (!cfg.configured || !clientSecret) {
    throw new Error("PayPal credentials are not configured");
  }

  const cacheKey = `${cfg.environment}:${cfg.clientId}`;
  if (
    tokenCache.cacheKey === cacheKey &&
    tokenCache.accessToken &&
    Date.now() < tokenCache.expiresAtMs
  ) {
    return tokenCache.accessToken;
  }

  const basicAuth = btoa(`${cfg.clientId}:${clientSecret}`);
  const res = await fetch(`${cfg.baseUrl}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.access_token) {
    throw new Error(json?.error_description || "Failed to authenticate with PayPal");
  }

  const ttlSec = Math.max(60, Number(json.expires_in || 300) - 60);
  tokenCache.cacheKey = cacheKey;
  tokenCache.accessToken = json.access_token;
  tokenCache.expiresAtMs = Date.now() + ttlSec * 1000;
  return json.access_token;
}

const PAYPAL_API_LOCALE_MAP = {
  en: "en-US",
  ru: "ru-RU",
  ro: "ro-RO",
  bg: "bg-BG",
  hu: "hu-HU",
  el: "el-GR",
};

export async function createPayPalOrder(
  env,
  {
    orderNumber,
    currency = "EUR",
    itemsSubtotalEur,
    shippingCostEur = 0,
    couponDeductionEur = 0,
    finalTotalEur,
    items = [],
    requestId = "",
    modeOverride = "",
    locale = "en",
  },
) {
  const cfg = getPayPalConfig(env, { modeOverride });
  const accessToken = await getPayPalAccessToken(env, { modeOverride });

  const safeCurrency = String(currency || "EUR").toUpperCase();
  const itemTotalStr = Number(itemsSubtotalEur || 0).toFixed(2);
  const shippingStr = Number(shippingCostEur || 0).toFixed(2);
  const discountStr = Number(couponDeductionEur || 0).toFixed(2);
  const totalStr = Number(finalTotalEur || 0).toFixed(2);

  const paypalItems = (Array.isArray(items) ? items : []).map((it) => ({
    name: String(it.name || "Al-Warda Fragrance").slice(0, 127),
    quantity: String(Math.max(1, Number(it.quantity) || 1)),
    unit_amount: {
      currency_code: safeCurrency,
      value: Number(it.unitPriceEur || 0).toFixed(2),
    },
    category: "PHYSICAL_GOODS",
  }));

  const breakdown = {
    item_total: { currency_code: safeCurrency, value: itemTotalStr },
    shipping: { currency_code: safeCurrency, value: shippingStr },
  };
  if (Number(discountStr) > 0) {
    breakdown.discount = { currency_code: safeCurrency, value: discountStr };
  }

  const payload = {
    intent: "CAPTURE",
    purchase_units: [
      {
        reference_id: String(orderNumber || "alwarda").slice(0, 256),
        custom_id: String(orderNumber || "").slice(0, 127),
        invoice_id: String(orderNumber || "").slice(0, 127),
        description: `Al-Warda Parfumes Order ${orderNumber}`.slice(0, 127),
        amount: {
          currency_code: safeCurrency,
          value: totalStr,
          breakdown,
        },
        ...(paypalItems.length > 0 ? { items: paypalItems } : {}),
      },
    ],
    application_context: {
      brand_name: "Al-Warda Parfumes",
      locale: PAYPAL_API_LOCALE_MAP[String(locale || "en").trim().toLowerCase().slice(0, 2)] || "en-US",
      shipping_preference: "NO_SHIPPING",
      user_action: "PAY_NOW",
    },
  };

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
  if (requestId) {
    headers["PayPal-Request-Id"] = String(requestId).slice(0, 108);
  }

  const res = await fetch(`${cfg.baseUrl}/v2/checkout/orders`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.id) {
    const detail = json?.details?.[0]?.description || json?.message || "PayPal order creation failed";
    throw new Error(detail);
  }

  return {
    paypalOrderId: json.id,
    status: json.status || "CREATED",
    environment: cfg.environment,
  };
}

export async function capturePayPalOrder(env, { paypalOrderId, requestId = "", modeOverride = "" }) {
  const cleanId = String(paypalOrderId || "").trim();
  if (!cleanId || !/^[A-Z0-9-]{8,64}$/i.test(cleanId)) {
    throw new Error("Invalid PayPal Order ID");
  }

  const cfg = getPayPalConfig(env, { modeOverride });
  const accessToken = await getPayPalAccessToken(env, { modeOverride });
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
  if (requestId) {
    headers["PayPal-Request-Id"] = String(requestId).slice(0, 108);
  }

  const res = await fetch(
    `${cfg.baseUrl}/v2/checkout/orders/${encodeURIComponent(cleanId)}/capture`,
    {
      method: "POST",
      headers,
      body: "{}",
    },
  );
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = json?.details?.[0]?.description || json?.message || "PayPal capture failed";
    const err = new Error(detail);
    err.paypalIssue = json?.details?.[0]?.issue || "";
    err.httpStatus = res.status;
    throw err;
  }

  const capture =
    json?.purchase_units?.[0]?.payments?.captures?.[0] || null;
  const status = String(capture?.status || json?.status || "").toUpperCase();
  const capturedAmount = capture?.amount?.value != null ? Number(capture.amount.value) : null;
  const capturedCurrency = capture?.amount?.currency_code || null;

  return {
    paypalOrderId: json.id || cleanId,
    captureId: capture?.id || null,
    status,
    completed: status === "COMPLETED" && Boolean(capture?.id),
    capturedAmount,
    capturedCurrency,
    payerEmail: json?.payer?.email_address || null,
    environment: cfg.environment,
  };
}

export async function refundPayPalCapture(
  env,
  {
    captureId,
    amountEur = null,
    currency = "EUR",
    noteToPayer = "",
    modeOverride = "",
    requestId = "",
  } = {},
) {
  const cleanCaptureId = String(captureId || "").trim();
  if (!cleanCaptureId || !/^[A-Z0-9_-]{8,64}$/i.test(cleanCaptureId)) {
    throw new Error("Invalid PayPal capture ID");
  }

  const cfg = getPayPalConfig(env, { modeOverride });
  const accessToken = await getPayPalAccessToken(env, { modeOverride });
  const payload = {};
  if (amountEur !== null && amountEur !== undefined && Number(amountEur) > 0) {
    payload.amount = {
      value: Number(amountEur).toFixed(2),
      currency_code: String(currency || "EUR").toUpperCase(),
    };
  }
  if (noteToPayer && String(noteToPayer).trim()) {
    payload.note_to_payer = String(noteToPayer).trim().slice(0, 255);
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
  if (requestId) {
    headers["PayPal-Request-Id"] = String(requestId).slice(0, 108);
  }
  const res = await fetch(
    `${cfg.baseUrl}/v2/payments/captures/${encodeURIComponent(cleanCaptureId)}/refund`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    },
  );
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = json?.details?.[0]?.description || json?.message || "PayPal refund failed";
    const err = new Error(detail);
    err.paypalIssue = json?.details?.[0]?.issue || "";
    err.httpStatus = res.status;
    throw err;
  }

  return {
    refundId: json?.id || null,
    status: String(json?.status || "COMPLETED").toUpperCase(),
    refundedAmount: json?.amount?.value != null ? Number(json.amount.value) : amountEur,
    currency: json?.amount?.currency_code || currency,
    environment: cfg.environment,
  };
}

export async function verifyPayPalWebhookSignature(env, { headers, webhookEvent, modeOverride = "" }) {
  const cfg = getPayPalConfig(env, { modeOverride });
  const webhookId = String(
    (cfg.environment === "live"
      ? env?.PAYPAL_LIVE_WEBHOOK_ID || env?.PAYPAL_WEBHOOK_ID
      : env?.PAYPAL_SANDBOX_WEBHOOK_ID || env?.PAYPAL_WEBHOOK_ID) || "",
  ).trim();
  if (!cfg.configured || !webhookId) {
    return { verified: false, reason: "PayPal webhook verification is not configured" };
  }

  const getHeader = (name) => {
    if (!headers) return "";
    if (typeof headers.get === "function") return String(headers.get(name) || "").trim();
    return String(headers[name] || headers[name.toLowerCase()] || "").trim();
  };

  const authAlgo = getHeader("paypal-auth-algo");
  const certUrl = getHeader("paypal-cert-url");
  const transmissionId = getHeader("paypal-transmission-id");
  const transmissionSig = getHeader("paypal-transmission-sig");
  const transmissionTime = getHeader("paypal-transmission-time");

  if (!authAlgo || !certUrl || !transmissionId || !transmissionSig || !transmissionTime) {
    return { verified: false, reason: "Missing required PayPal webhook signature headers" };
  }

  const accessToken = await getPayPalAccessToken(env, { modeOverride });
  const res = await fetch(`${cfg.baseUrl}/v1/notifications/verify-webhook-signature`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      auth_algo: authAlgo,
      cert_url: certUrl,
      transmission_id: transmissionId,
      transmission_sig: transmissionSig,
      transmission_time: transmissionTime,
      webhook_id: webhookId,
      webhook_event: webhookEvent,
    }),
  });

  const json = await res.json().catch(() => null);
  const verified = res.ok && json?.verification_status === "SUCCESS";
  return {
    verified,
    reason: verified ? null : json?.verification_status || "SIGNATURE_VERIFICATION_FAILED",
  };
}

export function _resetPayPalTokenCacheForTests() {
  tokenCache.cacheKey = "";
  tokenCache.accessToken = "";
  tokenCache.expiresAtMs = 0;
}
