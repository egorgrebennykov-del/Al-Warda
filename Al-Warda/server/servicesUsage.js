/**
 * Shared "services & quotas" catalog for the privileged panel.
 *
 * Tracks third-party service usage so the owner can see how much free-tier
 * quota remains. Email provider counters live in Cloudflare KV
 * (`SESSION_REVOCATION_KV`) under `email-usage:{YYYY-MM}:{provider}` and are
 * incremented by the email services themselves. Non-email services are shown
 * as informational entries because their quotas are metered externally
 * (Cloudflare / Nhost / Gemini / PayPal dashboards).
 */
import { sendResendEmail } from "./resendEmailService.js";

export const EMAIL_PROVIDER_LIMITS = {
  emailjs: {
    name: "EmailJS",
    limit: 200,
    period: "month",
    note: "Free plan: 200 emails/month",
  },
  resend: {
    name: "Resend",
    limit: 3000,
    period: "month",
    note: "Free plan: 3000 emails/month (100/day)",
  },
  smtp: {
    name: "SMTP (self-hosted)",
    limit: null,
    period: null,
    note: "Own server — no third-party monthly cap",
  },
};

export function serviceStatus(limit, used) {
  if (limit == null || used == null) return "info";
  const remaining = Math.max(0, limit - used);
  if (remaining <= 0) return "critical";
  if (remaining <= limit * 0.2) return "warning";
  return "ok";
}

/**
 * Sends the owner one alert email per service per month when that service
 * falls below 20% of its free-tier quota. Deduplicated via KV flag
 * `service-alert:{YYYY-MM}:{provider}` (so we never spam on every panel view).
 * Only runs where KV is available (production Worker).
 */
async function notifyServiceLimits(env, services) {
  const kv = env?.SESSION_REVOCATION_KV;
  if (!kv || typeof kv.get !== "function" || typeof kv.put !== "function") {
    return;
  }
  const now = new Date();
  const monthKey = `${now.getUTCFullYear()}-${String(
    now.getUTCMonth() + 1,
  ).padStart(2, "0")}`;

  const alerts = services.filter(
    (s) =>
      s.limit != null &&
      typeof s.used === "number" &&
      (s.status === "warning" || s.status === "critical"),
  );
  if (alerts.length === 0) return;

  const ownerEmail =
    String(env?.SUPPORT_EMAIL || globalThis.process?.env?.SUPPORT_EMAIL || "alwardaperf@gmail.com").trim();

  for (const svc of alerts) {
    const flagKey = `service-alert:${monthKey}:${svc.id}`;
    try {
      if ((await kv.get(flagKey)) === "1") continue;
      const summary = [
        `${svc.name}: ${svc.used ?? 0} из ${svc.limit} (${svc.period || "мес"}).`,
        `Осталось: ${svc.remaining ?? 0}.`,
        "",
        "Панель: /privileged/services",
      ].join("\n");
      await sendResendEmail({
        to: ownerEmail,
        template: "admin_notification",
        data: {
          eventTitle: "Лимит сервиса почти исчерпан",
          summary,
        },
        env,
      });
      await kv.put(flagKey, "1", { expirationTtl: 60 * 24 * 3600 });
    } catch {
      // Best-effort; never break the usage endpoint.
    }
  }
}

export async function buildServicesUsage(env) {
  const kv = env?.SESSION_REVOCATION_KV;
  const now = new Date();
  const monthKey = `${now.getUTCFullYear()}-${String(
    now.getUTCMonth() + 1,
  ).padStart(2, "0")}`;

  const readKv = async (provider) => {
    if (!kv || typeof kv.get !== "function") return 0;
    try {
      return (
        parseInt(
          (await kv.get(`email-usage:${monthKey}:${provider}`)) || "0",
          10,
        ) || 0
      );
    } catch {
      return 0;
    }
  };

  const emailServices = await Promise.all(
    Object.entries(EMAIL_PROVIDER_LIMITS).map(async ([id, cfg]) => {
      const used = await readKv(id);
      const remaining = cfg.limit == null ? null : Math.max(0, cfg.limit - used);
      return {
        id,
        name: cfg.name,
        category: "email",
        description:
          "Transactional email delivery (verification codes, order updates, guest replies)",
        limit: cfg.limit,
        period: cfg.period,
        used,
        remaining,
        status: serviceStatus(cfg.limit, used),
        note: cfg.note,
      };
    }),
  );

  const infra = [
    {
      id: "cloudflare",
      name: "Cloudflare Workers",
      category: "hosting",
      description: "Production edge hosting, KV storage and Cron Triggers",
      limit: 100000,
      period: "day",
      used: null,
      remaining: null,
      status: "info",
      note: "Free plan: 100,000 requests/day. Metered in the Cloudflare dashboard.",
    },
    {
      id: "nhost",
      name: "Nhost",
      category: "database",
      description: "PostgreSQL database, Hasura GraphQL and auth backend",
      limit: null,
      period: null,
      used: null,
      remaining: null,
      status: "info",
      note: "Metered by the Nhost plan.",
    },
    {
      id: "gemini",
      name: "Google Gemini AI",
      category: "ai",
      description: "Olfactory pyramid verification and AI descriptions",
      limit: null,
      period: null,
      used: null,
      remaining: null,
      status: "info",
      note: "Metered by Google AI Studio quota.",
    },
    {
      id: "paypal",
      name: "PayPal",
      category: "payments",
      description: "Order checkout and payment capture (Orders v2)",
      limit: null,
      period: null,
      used: null,
      remaining: null,
      status: "info",
      note: "Transaction fees apply per payment.",
    },
    {
      id: "google-oauth",
      name: "Google OAuth",
      category: "auth",
      description: "Google sign-in / sign-up",
      limit: null,
      period: null,
      used: null,
      remaining: null,
      status: "info",
      note: "Free for authentication flows.",
    },
  ];

  const services = [...emailServices, ...infra];
  notifyServiceLimits(env, services).catch(() => {});
  return {
    services,
    generatedAt: new Date().toISOString(),
  };
}
