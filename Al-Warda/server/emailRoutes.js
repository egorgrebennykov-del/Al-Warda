/**
 * Secure HTTP route handlers for EmailJS email endpoints.
 * Shared between Cloudflare Worker (`server/worker.js`) and local Node server (`server/index.js`).
 */
import { requirePrivilegedUser } from "./productImageQueueAdmin.js";
import {
  ALLOWED_TEMPLATES,
  checkRateLimit,
  sendEmailJsEmail,
  validateEmailAddress,
} from "./emailJsService.js";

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

const REGISTRATION_CODE_DAILY_LIMIT = 3;
const dailyCodeCounters = new Map();
const dailyCodeLocks = new Map();

function isProduction(env) {
  return (
    env?.ENVIRONMENT === "production" ||
    env?.NODE_ENV === "production" ||
    env?.REQUIRE_KV === "true" ||
    env?.REQUIRE_KV === true ||
    globalThis.process?.env?.NODE_ENV === "production"
  );
}

async function getEmailFingerprint(email) {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(email),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function withDailyCodeLock(key, callback) {
  const previous = dailyCodeLocks.get(key) || Promise.resolve();
  let release;
  const lock = new Promise((resolve) => {
    release = resolve;
  });
  const queued = previous.then(() => lock);
  dailyCodeLocks.set(key, queued);
  await previous;
  try {
    return await callback();
  } finally {
    release();
    if (dailyCodeLocks.get(key) === queued) dailyCodeLocks.delete(key);
  }
}

async function reserveRegistrationCodeSend(email, env) {
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const resetAt = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
  );
  const retryAfterSec = Math.max(1, Math.ceil((resetAt - now.getTime()) / 1000));
  const kv = env?.SESSION_REVOCATION_KV;

  if ((!kv?.get || !kv?.put) && isProduction(env)) {
    return { error: "EMAIL_CODE_LIMIT_UNAVAILABLE" };
  }

  try {
    const fingerprint = await getEmailFingerprint(email);
    const key = `signup-email-code:${day}:${fingerprint}`;
    return await withDailyCodeLock(key, async () => {
      let currentCount = 0;
      if (kv?.get && kv?.put) {
        const stored = await kv.get(key);
        if (stored) {
          const value = JSON.parse(stored);
          if (!Number.isInteger(value?.count) || value.count < 0) {
            throw new Error("Invalid daily registration code counter");
          }
          currentCount = value.count;
        }
      } else {
        for (const [storedKey, value] of dailyCodeCounters) {
          if (value.expiresAt <= now.getTime()) dailyCodeCounters.delete(storedKey);
        }
        currentCount = dailyCodeCounters.get(key)?.count || 0;
      }

      if (currentCount >= REGISTRATION_CODE_DAILY_LIMIT) {
        return { allowed: false, retryAfterSec };
      }

      const next = { count: currentCount + 1 };
      if (kv?.get && kv?.put) {
        await kv.put(key, JSON.stringify(next), {
          expirationTtl: Math.ceil((resetAt - now.getTime()) / 1000) + 86_400,
        });
      } else {
        dailyCodeCounters.set(key, {
          ...next,
          expiresAt: resetAt + 86_400_000,
        });
      }

      return {
        allowed: true,
        remaining: REGISTRATION_CODE_DAILY_LIMIT - next.count,
      };
    });
  } catch {
    return { error: "EMAIL_CODE_LIMIT_UNAVAILABLE" };
  }
}

export function resetEmailDailyLimitsForTests() {
  dailyCodeCounters.clear();
  dailyCodeLocks.clear();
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

  if (PUBLIC_AUTH_TEMPLATES.has(template)) {
    const code = String(templateData.code || "").trim();
    if (!/^\d{6}$/.test(code)) {
      return jsonResponse(
        { error: "Valid 6-digit verification code is required" },
        400,
      );
    }
  }

  if (template === "registration_verification") {
    const dailyLimit = await reserveRegistrationCodeSend(recipient, env);
    if (dailyLimit.error) {
      return jsonResponse({ error: dailyLimit.error }, 503);
    }
    if (!dailyLimit.allowed) {
      return jsonResponse(
        {
          error: "EMAIL_CODE_DAILY_LIMIT",
          retryAfterSec: dailyLimit.retryAfterSec,
        },
        429,
      );
    }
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

  const result = await sendEmailJsEmail({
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
  const requestedTo = validateEmailAddress(
    body?.to || env?.SUPPORT_EMAIL || globalThis.process?.env?.SUPPORT_EMAIL,
  );
  if (!requestedTo) {
    return jsonResponse(
      { error: "Valid recipient email address or SUPPORT_EMAIL is required" },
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
          eventTitle: "EmailJS Integration Test",
          summary:
            "Test dispatch from Al-Warda Parfumes.",
        };

  const result = await sendEmailJsEmail({
    to: requestedTo,
    template,
    data,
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
