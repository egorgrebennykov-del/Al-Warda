/**
 * EmailJS-backed support email adapter for Al-Warda.
 */
import { sendEmailJsEmail } from "./emailJsService.js";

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

  const result = await sendEmailJsEmail({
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
    throw new Error(result.error || "Failed to send email via EmailJS");
  }

  return result;
}
