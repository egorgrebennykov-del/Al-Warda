/**
 * Secure HTTP route handlers for Resend email endpoints.
 * Shared between Cloudflare Worker (`server/worker.js`) and local Node server (`server/index.js`).
 */
import { requirePrivilegedUser } from "./productImageQueueAdmin.js";
import {
  ALLOWED_TEMPLATES,
  TEST_RESEND_RECIPIENT,
  checkRateLimit,
  sendResendEmail,
  validateEmailAddress,
} from "./resendEmailService.js";
import { sendSmtpEmail } from "./smtpEmailService.js";

const PUBLIC_AUTH_TEMPLATES = new Set([
  "registration_verification",
  "password_recovery",
]);

const PRIVILEGED_TEMPLATES = new Set([
  "order_confirmation",
  "order_status_update",
  "admin_notification",
  "inquiry_reply",
]);

function getClientIp(request) {
  return (
    request?.headers?.get?.("cf-connecting-ip") ||
    request?.headers?.get?.("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

/**
 * Look up an order from Nhost GraphQL server-side so browser-supplied
 * recipient addresses or order totals are never blindly trusted.
 */
async function fetchOrderFromNhost(orderId, env) {
  const graphqlUrl = String(
    env?.NHOST_GRAPHQL_URL || globalThis.process?.env?.NHOST_GRAPHQL_URL || "",
  ).trim();
  const adminSecret = String(
    env?.NHOST_ADMIN_SECRET || globalThis.process?.env?.NHOST_ADMIN_SECRET || "",
  ).trim();
  if (!graphqlUrl || !adminSecret || !orderId) return null;

  try {
    const res = await fetch(graphqlUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-hasura-admin-secret": adminSecret,
      },
      body: JSON.stringify({
        query: `query OrderById($id: bigint!) {
          orders_by_pk(id: $id) {
            id
            email
            status
            total
            currency
            full_name
            items
          }
        }`,
        variables: { id: Number(orderId) },
      }),
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => ({}));
    return json?.data?.orders_by_pk || null;
  } catch {
    return null;
  }
}

export async function handleEmailSendRoute(request, env, jsonResponse) {
  const ip = getClientIp(request);
  const ipLimit = checkRateLimit(`email:ip:${ip}`, {
    maxRequests: 8,
    windowMs: 60_000,
  });
  if (!ipLimit.allowed) {
    return jsonResponse(
      {
        error: "Rate limit exceeded",
        retryAfterSec: ipLimit.retryAfterSec,
      },
      429,
    );
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  const template = String(body.template || "").trim();
  if (!ALLOWED_TEMPLATES.includes(template)) {
    return jsonResponse(
      {
        error: "Unsupported email template",
        allowedTemplates: ALLOWED_TEMPLATES,
      },
      400,
    );
  }

  if (PRIVILEGED_TEMPLATES.has(template)) {
    const auth = await requirePrivilegedUser(request, env);
    if (auth?.response) {
      return auth.response;
    }
    if (!auth?.user) {
      return jsonResponse({ error: "Admin access required" }, 403);
    }
  }

  let recipient = validateEmailAddress(body.to);
  let templateData = body.data && typeof body.data === "object" ? { ...body.data } : {};

  if (template === "order_confirmation" || template === "order_status_update") {
    const orderId = body.orderId || templateData.orderId;
    if (!orderId) {
      return jsonResponse({ error: "orderId is required" }, 400);
    }
    const dbOrder = await fetchOrderFromNhost(orderId, env);
    if (dbOrder) {
      recipient = validateEmailAddress(dbOrder.email) || recipient;
      templateData = {
        ...templateData,
        orderId: dbOrder.id,
        customerName: dbOrder.full_name || templateData.customerName,
        total:
          dbOrder.total != null
            ? `${Number(dbOrder.total).toFixed(2)} ${dbOrder.currency || "EUR"}`
            : templateData.total,
        status: dbOrder.status || templateData.status,
        items: Array.isArray(dbOrder.items) ? dbOrder.items : templateData.items,
      };
    }
  }

  if (!recipient) {
    return jsonResponse({ error: "Invalid recipient email address" }, 400);
  }

  const recipientLimit = checkRateLimit(`email:to:${recipient}:${template}`, {
    maxRequests: PUBLIC_AUTH_TEMPLATES.has(template) ? 3 : 10,
    windowMs: 300_000,
  });
  if (!recipientLimit.allowed) {
    return jsonResponse(
      {
        error: "Too many emails to this recipient; please wait before retrying",
        retryAfterSec: recipientLimit.retryAfterSec,
      },
      429,
    );
  }

  if (PUBLIC_AUTH_TEMPLATES.has(template)) {
    const code = String(templateData.code || "").trim();
    if (!/^\d{6}$/.test(code)) {
      return jsonResponse(
        { error: "Valid 6-digit verification code is required" },
        400,
      );
    }
  }

  // Primary: self-hosted SMTP (no third-party email API). Only available on
  // the Node.js API server; gracefully skipped on Cloudflare Workers.
  const smtpResult = await sendSmtpEmail({
    to: recipient,
    template,
    data: templateData,
    env,
  });
  if (smtpResult.success) {
    return jsonResponse({ success: true, result: smtpResult }, 200);
  }

  // Fallback: Resend HTTP API.
  const result = await sendResendEmail({
    to: recipient,
    template,
    data: templateData,
    replyTo: body.replyTo,
    env,
  });

  if (!result.success) {
    return jsonResponse(
      { success: false, error: result.error, result },
      result.statusCode || 500,
    );
  }

  return jsonResponse({ success: true, result }, 200);
}

export async function handleEmailTestRoute(request, env, jsonResponse) {
  const auth = await requirePrivilegedUser(request, env);
  if (auth?.response) {
    return auth.response;
  }
  if (!auth?.user) {
    return jsonResponse({ error: "Admin access required" }, 403);
  }

  const ip = getClientIp(request);
  const ipLimit = checkRateLimit(`email:test:${ip}`, {
    maxRequests: 5,
    windowMs: 60_000,
  });
  if (!ipLimit.allowed) {
    return jsonResponse(
      { error: "Rate limit exceeded", retryAfterSec: ipLimit.retryAfterSec },
      429,
    );
  }

  const body = await request.json().catch(() => ({}));
  const requestedTo = validateEmailAddress(body?.to || TEST_RESEND_RECIPIENT);
  if (!requestedTo || !requestedTo.endsWith("@resend.dev")) {
    return jsonResponse(
      {
        error:
          "Test endpoint only accepts @resend.dev test addresses (e.g. delivered@resend.dev)",
      },
      400,
    );
  }

  const template = ALLOWED_TEMPLATES.includes(body?.template)
    ? body.template
    : "admin_notification";
  const data =
    body?.data && typeof body.data === "object"
      ? body.data
      : {
          eventTitle: "Resend Integration Test",
          summary:
            "Automated test dispatch from Al-Warda Parfumes Cloudflare Worker.",
        };

  const result = await sendResendEmail({
    to: requestedTo,
    template,
    data,
    env,
    testMode: true,
  });

  if (!result.success) {
    return jsonResponse(
      { success: false, error: result.error, result },
      result.statusCode || 500,
    );
  }
  return jsonResponse({ success: true, result }, 200);
}
