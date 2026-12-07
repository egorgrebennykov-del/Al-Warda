/**
 * Self-hosted SMTP email delivery (no third-party email API).
 *
 * Sends transactional emails through any SMTP server the owner controls or
 * owns an account on (e.g. Gmail's smtp.gmail.com with an App Password). This
 * works on the Node.js API server (server/index.js) which has TCP access.
 *
 * Cloudflare Workers cannot open raw SMTP/TCP sockets, so this service
 * gracefully reports itself as unavailable there and the email route falls
 * back to the HTTP email provider.
 */
import { bumpEmailUsage, renderEmailTemplate } from "./resendEmailService.js";

let nodemailerPromise = null;

function smtpConfig(env = {}) {
  const merged = { ...(globalThis.process?.env || {}), ...(env || {}) };
  const user = String(merged.SMTP_USER || "").trim();
  const pass = String(merged.SMTP_PASS || "").trim();
  if (!user || !pass) return null;
  return {
    host: String(merged.SMTP_HOST || "smtp.gmail.com").trim(),
    port: Number(merged.SMTP_PORT || 465),
    secure: String(merged.SMTP_SECURE ?? "true") !== "false",
    user,
    pass,
    from: String(merged.SMTP_FROM || `Al-Warda Parfumes <${user}>`).trim(),
  };
}

async function getNodemailer() {
  const nodeProcess = globalThis.process;
  if (!nodeProcess || !nodeProcess.versions?.node) return null;
  if (!nodemailerPromise) {
    const pkg = "nodemailer";
    nodemailerPromise = import(pkg)
      .then((mod) => mod.default || mod)
      .catch(() => null);
  }
  return nodemailerPromise;
}

export async function sendSmtpEmail({ to, template, data = {}, env = {} }) {
  const config = smtpConfig(env);
  if (!config) {
    return { success: false, skipped: true, reason: "SMTP credentials not configured" };
  }
  const nodemailer = await getNodemailer();
  if (!nodemailer) {
    return { success: false, skipped: true, reason: "SMTP unavailable in this environment" };
  }

  try {
    const rendered = renderEmailTemplate(template, data);
    const transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.pass },
    });
    const info = await transporter.sendMail({
      from: config.from,
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
    bumpEmailUsage(env, "smtp").catch(() => {});
    return { success: true, provider: "smtp", messageId: info.messageId };
  } catch (err) {
    return {
      success: false,
      skipped: false,
      error: String(err?.message || err || "SMTP send failed"),
    };
  }
}
