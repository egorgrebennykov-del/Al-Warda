/**
 * Autonomous Resend-backed support email adapter for Al-Warda.
 * Replaces all EmailJS dependencies with server-side Resend REST API calls.
 */
import { sendResendEmail } from "./resendEmailService.js";

export async function sendGuestInquiryEmail({
  to,
  userName,
  subject,
  text,
  adminName,
  env,
}) {
  if (!to || !text) {
    throw new Error("Missing required email fields: to, text");
  }

  const result = await sendResendEmail({
    to,
    template: "inquiry_reply",
    data: {
      userName,
      adminName,
      subject,
      text,
    },
    env,
  });

  if (!result.success) {
    throw new Error(result.error || "Failed to send email via Resend");
  }

  return result;
}
