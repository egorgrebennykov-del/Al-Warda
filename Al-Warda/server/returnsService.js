import { getVerifiedSession } from "./authGuard.js";
import {
  DEFAULT_EMAIL_REPLY_TO,
  isEmailJsConfigured,
  renderEmailTemplate,
  sendEmailJsEmail,
} from "./emailJsService.js";
import { refundPayPalCapture } from "./paypalService.js";
import { normalizeReturnEmailLanguage } from "./returnEmailLanguage.js";

const TABLE_FIELDS = `id return_reference order_id customer_id customer_email customer_name
  request_type status description order_number currency requested_refund_amount
  approved_refund_amount refund_status paypal_capture_id paypal_refund_id
  return_tracking_number return_shipping_address administrator_notes rejection_reason
  return_shipping_recipient return_shipping_phone return_shipping_method
  return_shipping_cost_responsibility return_packaging_instructions
  return_carrier_accepts_perfume
  delivered_at withdrawal_deadline submitted_at updated_at refunded_at closed_at`;
const VALID_REQUEST_TYPES = new Set(["withdrawal", "damaged", "incorrect", "defective", "other"]);
const FINAL_STATUSES = new Set(["rejected", "refunded", "closed"]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const EMAIL_SITE = "https://al-warda.egor-grebennykov.workers.dev";
const SHIPPING_EMAIL_TEMPLATE = "return_shipping_instructions";
const ACTIVE_REQUEST_STATUSES = new Set([
  "submitted", "under_review", "approved", "return_instructions_sent",
  "in_transit", "received", "refund_processing", "refunded",
]);

function response(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

function clean(value, max = 2000) {
  return String(value ?? "").trim().slice(0, max);
}

function emailOf(order) {
  return clean(
    order?.content?.address?.email ||
      order?.content?.customerEmail ||
      order?.content?.paypal?.payerEmail,
    254,
  ).toLowerCase();
}

function nameOf(order) {
  return clean(
    order?.content?.address?.recipientName ||
      order?.content?.customerName ||
      [order?.content?.customerFirstName, order?.content?.customerLastName]
        .filter(Boolean)
        .join(" "),
    160,
  );
}

function getDeliveryDate(order) {
  const content = order?.content || {};
  const history = Array.isArray(content.statusHistory) ? content.statusHistory : [];
  const deliveredEvent = [...history].reverse().find(
    (event) => String(event?.status || "").toLowerCase() === "delivered" && event?.at,
  );
  const value =
    content.delivery?.deliveredAt ||
    content.deliveredAt ||
    deliveredEvent?.at ||
    null;
  const parsed = value ? new Date(value) : null;
  return parsed && Number.isFinite(parsed.getTime()) ? parsed : null;
}

function getWithdrawalDeadline(order, deliveredAt) {
  if (!deliveredAt) return null;
  const country = String(
    order?.content?.address?.countryIso ||
      order?.content?.address?.countryCode ||
      order?.content?.delivery?.countryCode ||
      "",
  ).toUpperCase();
  const timeZone = {
    BG: "Europe/Sofia",
    RO: "Europe/Bucharest",
    GR: "Europe/Athens",
  }[country] || "UTC";
  const deliveredParts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(deliveredAt);
  const part = Object.fromEntries(deliveredParts.map((item) => [item.type, item.value]));
  const targetDate = new Date(Date.UTC(Number(part.year), Number(part.month) - 1, Number(part.day) + 14));
  const targetLocalAsUtc = Date.UTC(
    targetDate.getUTCFullYear(),
    targetDate.getUTCMonth(),
    targetDate.getUTCDate(),
    23,
    59,
    59,
    999,
  );
  let candidate = targetLocalAsUtc;
  const localFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  for (let index = 0; index < 3; index += 1) {
    const localParts = Object.fromEntries(
      localFormatter.formatToParts(new Date(candidate)).map((item) => [item.type, item.value]),
    );
    const representedLocalTime = Date.UTC(
      Number(localParts.year),
      Number(localParts.month) - 1,
      Number(localParts.day),
      Number(localParts.hour),
      Number(localParts.minute),
      Number(localParts.second),
      999,
    );
    candidate += targetLocalAsUtc - representedLocalTime;
  }
  return new Date(candidate);
}

function itemPrice(item) {
  const value = Number(item?.unitPriceEur ?? item?.price ?? item?.unitPrice ?? 0);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function refundableUnitPrice(item, content = {}) {
  const price = itemPrice(item);
  const snapshot = content.priceSnapshot || {};
  const subtotal = Number(snapshot.itemsSubtotal || content.itemsSubtotal || 0);
  const deduction = content.coupon?.isFreeShipping
    ? 0
    : Number(snapshot.couponDeduction || content.couponDeduction || 0);
  if (!(subtotal > 0) || !(deduction > 0)) return Number(price.toFixed(2));
  return Number((price * Math.max(0, subtotal - deduction) / subtotal).toFixed(2));
}

function itemId(item) {
  return String(item?.id ?? item?.productId ?? item?.stockId ?? "");
}

function itemName(item) {
  return clean(item?.title || item?.name || "Order item", 240);
}

async function nhost(env, query, variables = {}) {
  const graphqlUrl = String(env?.NHOST_GRAPHQL_URL || "").trim();
  const adminSecret = String(env?.NHOST_ADMIN_SECRET || env?.HASURA_GRAPHQL_ADMIN_SECRET || "").trim();
  if (!graphqlUrl || !adminSecret) throw new Error("Return database is not configured");
  const result = await fetch(graphqlUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-hasura-admin-secret": adminSecret,
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = await result.json().catch(() => null);
  if (!result.ok || json?.errors?.length) {
    const error = new Error(json?.errors?.[0]?.message || "Return database request failed");
    error.databaseError = true;
    throw error;
  }
  return json?.data || {};
}

async function getOrder(env, id) {
  const data = await nhost(
    env,
    `query ReturnOrder($id: uuid!) {
      orders_in_progress_by_pk(id: $id) { id created_at user_id status content }
    }`,
    { id },
  );
  return data.orders_in_progress_by_pk || null;
}

async function findGuestOrderForClaim(env, rawOrderReference) {
  const reference = clean(rawOrderReference, 80);
  if (uuid(reference)) return getOrder(env, reference);
  if (!/^AW-[A-Z0-9-]{4,40}$/i.test(reference)) return null;
  const data = await nhost(
    env,
    `query GuestOrderByNumber($match: jsonb!) {
      orders_in_progress(where: { content: { _contains: $match } }, limit: 2) {
        id created_at user_id status content
      }
    }`,
    { match: { orderNumber: reference } },
  );
  const rows = data.orders_in_progress || [];
  return rows.length === 1 ? rows[0] : null;
}

function actorDetails(session, guest) {
  const isAdmin =
    session &&
    (String(session.status || "").toLowerCase() === "admin" ||
      String(session.status || "").toLowerCase() === "privileged" ||
      (Array.isArray(session.roles) &&
        session.roles.some((role) => ["admin", "developer", "privileged"].includes(String(role).toLowerCase()))));
  return session
    ? { id: session.uid, type: isAdmin ? "admin" : "customer" }
    : { id: null, type: guest ? "guest" : "system" };
}

async function addEvent(env, requestId, event, session, guest = false) {
  const actor = actorDetails(session, guest);
  await nhost(
    env,
    `mutation AddReturnEvent($object: return_request_events_insert_input!) {
      insert_return_request_events_one(object: $object) { id }
    }`,
    {
      object: {
        return_request_id: requestId,
        actor_id: actor.id,
        actor_type: actor.type,
        event_type: event.type,
        previous_status: event.previousStatus || null,
        new_status: event.newStatus || null,
        message: clean(event.message, 2000),
        metadata: event.metadata || {},
      },
    },
  );
}

async function notify(env, requestRow, eventKey, template, extra = {}) {
  const email = clean(requestRow.customer_email, 254).toLowerCase();
  if (!email || !isEmailJsConfigured(env)) return;
  const data = {
    returnReference: requestRow.return_reference,
    orderNumber: requestRow.order_number,
    status: extra.status || requestRow.status,
    message: clean(extra.message, 2000),
    trackingNumber: requestRow.return_tracking_number || "",
    refundAmount: requestRow.approved_refund_amount ?? requestRow.requested_refund_amount,
    currency: requestRow.currency || "EUR",
    trackingUrl: `${EMAIL_SITE}/orders/returns?requestId=${encodeURIComponent(requestRow.id)}`,
  };
  let outboxId;
  try {
    const inserted = await nhost(
      env,
      `mutation QueueReturnEmail($object: return_email_outbox_insert_input!) {
        insert_return_email_outbox_one(object: $object) { id }
      }`,
      {
        object: {
          return_request_id: requestRow.id,
          event_key: eventKey,
          recipient_email: email,
          email_template: template,
          language: "en",
          payload: data,
          delivery_status: "sending",
          attempts: 1,
        },
      },
    );
    outboxId = inserted.insert_return_email_outbox_one?.id;
    if (!outboxId) return;
  } catch {
    // A duplicate event_key means an earlier attempt already claimed delivery.
    return;
  }

  const result = await sendEmailJsEmail({
    to: email,
    template: "return_notification",
    data: { ...data, eventTemplate: template },
    env,
  }).catch((error) => ({ success: false, error: error?.message || "Email send failed" }));
  await nhost(
    env,
    `mutation FinishReturnEmail($id: uuid!, $fields: return_email_outbox_set_input!) {
      update_return_email_outbox_by_pk(
        pk_columns: { id: $id },
        _set: $fields
      ) { id }
    }`,
    {
      id: outboxId,
      fields: {
        delivery_status: result?.success ? "sent" : "failed",
        updated_at: new Date().toISOString(),
        last_error: result?.success ? null : clean(result?.error || "Email delivery failed", 500),
        ...(result?.success ? { sent_at: new Date().toISOString() } : {}),
      },
    },
  ).catch(() => {});
}

function getShippingDetails(value = {}) {
  return {
    recipientName: clean(value.recipientName, 160),
    returnAddress: clean(value.returnAddress, 1200),
    returnPhone: clean(value.returnPhone, 40),
    shippingMethod: clean(value.shippingMethod, 240),
    shippingCostResponsibility: clean(value.shippingCostResponsibility, 16).toLowerCase(),
    packagingInstructions: clean(value.packagingInstructions, 2000),
    carrierAcceptsPerfume: value.carrierAcceptsPerfume === true,
  };
}

function validateShippingDetails(details) {
  if (!details.recipientName) return "Return recipient name is required";
  if (!details.returnAddress) return "Full return postal address is required";
  if (!details.shippingMethod) return "Carrier and approved service are required";
  if (!["customer", "store"].includes(details.shippingCostResponsibility)) {
    return "Select who is responsible for return shipping costs";
  }
  if (!details.carrierAcceptsPerfume) {
    return "Confirm that the selected carrier service explicitly accepts perfume";
  }
  return "";
}

function shippingFields(details) {
  return {
    return_shipping_recipient: details.recipientName,
    return_shipping_address: details.returnAddress,
    return_shipping_phone: details.returnPhone || null,
    return_shipping_method: details.shippingMethod,
    return_shipping_cost_responsibility: details.shippingCostResponsibility,
    return_packaging_instructions: details.packagingInstructions,
    return_carrier_accepts_perfume: details.carrierAcceptsPerfume,
  };
}

function shippingDetailsFromRequest(requestRow) {
  return getShippingDetails({
    recipientName: requestRow.return_shipping_recipient,
    returnAddress: requestRow.return_shipping_address,
    returnPhone: requestRow.return_shipping_phone,
    shippingMethod: requestRow.return_shipping_method,
    shippingCostResponsibility: requestRow.return_shipping_cost_responsibility,
    packagingInstructions: requestRow.return_packaging_instructions,
    carrierAcceptsPerfume: requestRow.return_carrier_accepts_perfume,
  });
}

async function getCustomerEmailLanguage(env, customerId) {
  if (!customerId) return "en";
  const kv = env?.SESSION_REVOCATION_KV;
  if (!kv) return "en";
  const saved = await kv.get(`customer-email-language:${customerId}`);
  return normalizeReturnEmailLanguage(saved) || "en";
}

async function getReturnRecipient(env, requestRow) {
  if (!requestRow.customer_id) {
    return {
      email: clean(requestRow.customer_email, 254).toLowerCase(),
      name: clean(requestRow.customer_name, 160),
    };
  }
  const data = await nhost(
    env,
    `query CurrentReturnCustomer($id: uuid!) {
      app_user(where: { id: { _eq: $id } }, limit: 1) { email firstname lastname }
    }`,
    { id: requestRow.customer_id },
  );
  const profile = data.app_user?.[0];
  if (!profile?.email) throw new Error("The customer's registered email address is unavailable");
  return {
    email: clean(profile.email, 254).toLowerCase(),
    name: clean([profile.firstname, profile.lastname].filter(Boolean).join(" "), 160) ||
      clean(requestRow.customer_name, 160),
  };
}

function buildShippingEmailData(requestRow, details, language, env, recipientName = "") {
  const guestPath = requestRow.customer_id ? "/orders/returns" : "/returns/guest";
  const query = `requestId=${encodeURIComponent(requestRow.id)}`;
  const supportEmail = clean(env?.RETURN_SUPPORT_EMAIL, 254) || DEFAULT_EMAIL_REPLY_TO;
  return {
    language,
    customerName: clean(recipientName || requestRow.customer_name, 160),
    returnReference: requestRow.return_reference,
    orderNumber: requestRow.order_number,
    items: (requestRow.return_request_items || []).map((item) => ({
      name: item.product_name,
      quantity: item.approved_quantity ?? item.quantity,
    })),
    recipientName: details.recipientName,
    returnAddress: details.returnAddress,
    returnPhone: details.returnPhone,
    shippingMethod: details.shippingMethod,
    shippingCostResponsibility: details.shippingCostResponsibility,
    extraInstructions: details.packagingInstructions,
    supportEmail,
    trackingUrl: `${EMAIL_SITE}${guestPath}?${query}`,
  };
}

async function getShippingEmailRecord(env, requestId) {
  const data = await nhost(
    env,
    `query ReturnShippingEmail($requestId: uuid!) {
      return_email_outbox(
        where: {
          return_request_id: { _eq: $requestId },
          email_template: { _eq: "${SHIPPING_EMAIL_TEMPLATE}" }
        }
        order_by: { created_at: desc }, limit: 1
      ) { id recipient_email email_template language delivery_status attempts last_error created_at sent_at }
    }`,
    { requestId },
  );
  return data.return_email_outbox?.[0] || null;
}

async function deliverShippingEmail(env, requestRow, { retry = false } = {}) {
  const details = shippingDetailsFromRequest(requestRow);
  const invalid = validateShippingDetails(details);
  if (invalid) return { status: "not_configured", error: invalid, record: null };

  const language = await getCustomerEmailLanguage(env, requestRow.customer_id);
  const recipient = await getReturnRecipient(env, requestRow);
  const data = buildShippingEmailData(requestRow, details, language, env, recipient.name);
  const eventKey = `return:${requestRow.id}:shipping-instructions`;
  let outbox;
  if (retry) {
    outbox = await getShippingEmailRecord(env, requestRow.id);
    if (!outbox || outbox.delivery_status !== "failed") {
      return { status: outbox?.delivery_status || "not_found", error: "Only a failed instruction email can be retried", record: outbox };
    }
    const updated = await nhost(
      env,
      `mutation RetryReturnShippingEmail($id: uuid!, $fields: return_email_outbox_set_input!) {
        update_return_email_outbox(
          where: { id: { _eq: $id }, delivery_status: { _eq: "failed" } },
          _set: $fields,
          _inc: { attempts: 1 }
        ) { affected_rows }
      }`,
      {
        id: outbox.id,
        fields: {
          recipient_email: recipient.email,
          language,
          email_template: SHIPPING_EMAIL_TEMPLATE,
          payload: data,
          delivery_status: "sending",
          updated_at: new Date().toISOString(),
          last_error: null,
          sent_at: null,
        },
      },
    );
    if (updated.update_return_email_outbox?.affected_rows !== 1) {
      return { status: "conflict", error: "This instruction email is already being processed", record: outbox };
    }
  } else {
    try {
      const inserted = await nhost(
        env,
        `mutation QueueReturnShippingEmail($object: return_email_outbox_insert_input!) {
          insert_return_email_outbox_one(object: $object) { id recipient_email email_template language delivery_status attempts last_error created_at sent_at }
        }`,
        {
          object: {
            return_request_id: requestRow.id,
            event_key: eventKey,
            recipient_email: recipient.email,
            language,
            email_template: SHIPPING_EMAIL_TEMPLATE,
            payload: data,
            delivery_status: "sending",
            attempts: 1,
          },
        },
      );
      outbox = inserted.insert_return_email_outbox_one;
      if (!outbox?.id) throw new Error("Could not reserve the return instruction email");
    } catch (error) {
      const existing = await getShippingEmailRecord(env, requestRow.id);
      if (existing) {
        return { status: existing.delivery_status, error: existing.last_error || "", record: existing, duplicate: true };
      }
      throw error;
    }
  }

  let result;
  try {
    result = await sendEmailJsEmail({
      to: recipient.email,
      template: SHIPPING_EMAIL_TEMPLATE,
      data,
      env,
    });
  } catch (error) {
    result = { success: false, error: error?.message || "Email delivery failed" };
  }
  const status = result?.success ? "sent" : "failed";
  const sentAt = result?.success ? new Date().toISOString() : null;
  const finished = await nhost(
    env,
    `mutation FinishReturnShippingEmail($id: uuid!, $fields: return_email_outbox_set_input!) {
      update_return_email_outbox(
        where: { id: { _eq: $id }, delivery_status: { _eq: "sending" } },
        _set: $fields
      ) { affected_rows }
    }`,
    {
      id: outbox.id,
      fields: {
        delivery_status: status,
        updated_at: new Date().toISOString(),
        last_error: result?.success ? null : clean(result?.error || "Email delivery failed", 500),
        sent_at: sentAt,
      },
    },
  );
  if (finished.update_return_email_outbox?.affected_rows !== 1) {
    throw new Error("Email delivery result could not be recorded");
  }
  return {
    status,
    error: result?.success ? "" : clean(result?.error || "Email delivery failed", 500),
    record: { ...outbox, recipient_email: recipient.email, language, delivery_status: status, last_error: result?.success ? null : result?.error, sent_at: sentAt },
  };
}

async function previewShippingEmail(request, env, requestId) {
  const current = await authorizedRequest(request, env, requestId, null, null, true);
  if (!current) return response({ error: "Return request not found" }, 404);
  const body = await request.json().catch(() => null);
  const details = getShippingDetails(body?.shippingDetails);
  const invalid = validateShippingDetails(details);
  if (invalid) return response({ error: invalid }, 400);
  const language = await getCustomerEmailLanguage(env, current.customer_id);
  const recipient = await getReturnRecipient(env, current);
  const data = buildShippingEmailData(current, details, language, env, recipient.name);
  const rendered = renderEmailTemplate(SHIPPING_EMAIL_TEMPLATE, data);
  return response({
    preview: {
      language,
      recipient: recipient.email,
      template: SHIPPING_EMAIL_TEMPLATE,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    },
  });
}

function uuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    String(value || ""),
  );
}

function cryptoHex(bytes) {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return Array.from(data, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function b64url(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signGuestToken(payload, env) {
  const secret = String(env?.SESSION_SECRET || env?.NHOST_ADMIN_SECRET || "").trim();
  if (!secret) throw new Error("Guest return access is not configured");
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return `${body}.${b64url(signature)}`;
}

async function verifyGuestToken(token, env) {
  if (!token || !String(token).includes(".")) return null;
  const [body, signature] = String(token).split(".");
  try {
    const decoded = atob(body.replace(/-/g, "+").replace(/_/g, "/"));
    const payload = JSON.parse(decoded);
    if (!uuid(payload.orderId) || !payload.email || Number(payload.exp) <= Date.now()) return null;
    const expected = await signGuestToken(payload, env);
    if (expected !== `${body}.${signature}`) return null;
    return payload;
  } catch {
    return null;
  }
}

function guestCookie(request) {
  const match = /(?:^|;\s*)alwarda_return_guest=([^;]+)/.exec(request.headers.get("cookie") || "");
  if (!match) return "";
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return "";
  }
}

async function guestAccess(request, env) {
  const payload = await verifyGuestToken(guestCookie(request), env);
  if (!payload) return null;
  return { orderId: payload.orderId, email: payload.email };
}

function isSameOriginMutation(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const requestUrl = new URL(request.url);
    return parsed.origin === requestUrl.origin;
  } catch {
    return false;
  }
}

async function authorizedRequest(request, env, requestId, session, guest, admin = false) {
  const row = await nhost(
    env,
    `query ReturnRequestById($id: uuid!) {
      return_requests_by_pk(id: $id) {
        ${TABLE_FIELDS}
        return_request_items { id order_item_index product_id product_name quantity unit_price approved_quantity requested_refund_amount }
        return_request_events(order_by: { created_at: asc }) { id actor_type event_type previous_status new_status message metadata created_at }
        return_attachments(order_by: { created_at: asc }) { id file_name file_type file_size created_at }
        return_refund_attempts(order_by: { created_at: desc }) { id paypal_refund_id amount currency status error_message created_at completed_at }
      }
    }`,
    { id: requestId },
  );
  const result = row.return_requests_by_pk;
  if (!result) return null;
  if (admin) return result;
  if (session?.uid && result.customer_id === session.uid) return result;
  if (guest?.email === result.customer_email && guest?.orderId === result.order_id) return result;
  return false;
}

async function submitRequest(request, env, session, guest) {
  const body = await request.json().catch(() => null);
  if (!body || !uuid(body.orderId)) return response({ error: "A valid order is required" }, 400);
  if (!session?.uid && (!guest || guest.orderId !== body.orderId)) {
    return response({ error: "Sign in or verify the guest order by email first" }, 401);
  }
  const requestType = clean(body.requestType, 32).toLowerCase();
  if (!VALID_REQUEST_TYPES.has(requestType)) return response({ error: "Invalid request type" }, 400);
  const idempotencyKey = clean(body.idempotencyKey, 80);
  if (!/^[0-9a-f-]{36}$/i.test(idempotencyKey)) {
    return response({ error: "A valid submission idempotency key is required" }, 400);
  }
  const order = await getOrder(env, body.orderId);
  if (!order) return response({ error: "Order not found" }, 404);
  if (session?.uid && order.user_id !== session.uid) return response({ error: "Order not found" }, 404);
  const customerEmail = emailOf(order);
  if (!customerEmail || (guest && customerEmail !== guest.email)) {
    return response({ error: "Verified order email does not match" }, 403);
  }
  const orderStatus = String(order.status || "").toLowerCase();
  const paymentStatus = String(order.content?.paymentStatus || "").toLowerCase();
  const isPaid = paymentStatus === "payment_received" || Boolean(order.content?.paypal?.captureId) || Boolean(order.content?.paidAt);
  if (
    ["cancelled", "canceled"].includes(orderStatus) &&
    !isPaid
  ) return response({ error: "This cancelled order has no completed payment to return" }, 409);
  if (
    requestType !== "withdrawal" &&
    orderStatus !== "delivered" &&
    !getDeliveryDate(order)
  ) {
    return response({ error: "Product issue requests are available after delivery" }, 409);
  }

  const existing = await nhost(
    env,
    `query ExistingReturnIdempotency($key: String!) {
      return_requests(where: { idempotency_key: { _eq: $key } }, limit: 1) {
        ${TABLE_FIELDS}
      }
    }`,
    { key: idempotencyKey },
  );
  if (existing.return_requests?.[0]) {
    const existingRow = existing.return_requests[0];
    if (
      existingRow.order_id !== order.id ||
      (session?.uid && existingRow.customer_id !== session.uid) ||
      (guest && existingRow.customer_email !== guest.email)
    ) return response({ error: "Idempotency key has already been used" }, 409);
    return response({ ok: true, duplicate: true, request: existingRow }, 200);
  }

  const orderItems = Array.isArray(order.content?.items) ? order.content.items : [];
  const requested = Array.isArray(body.items) ? body.items : [];
  if (!requested.length || requested.length > 50) return response({ error: "Select at least one product" }, 400);
  const selectedIndexes = new Set();
  const cleanItems = [];
  for (const selection of requested) {
    const index = Number(selection?.itemIndex);
    const quantity = Number(selection?.quantity);
    if (!Number.isInteger(index) || index < 0 || !Number.isInteger(quantity) || quantity < 1) {
      return response({ error: "Invalid product or quantity" }, 400);
    }
    if (selectedIndexes.has(index)) return response({ error: "Duplicate products are not allowed" }, 400);
    selectedIndexes.add(index);
    const item = orderItems[index];
    if (!item || quantity > Number(item.quantity || 0)) {
      return response({ error: "Selected quantity exceeds the purchased quantity" }, 400);
    }
    const price = refundableUnitPrice(item, order.content || {});
    cleanItems.push({
      order_item_index: index,
      product_id: itemId(item),
      product_name: itemName(item),
      quantity,
      unit_price: price,
      requested_refund_amount: Number((price * quantity).toFixed(2)),
    });
  }
  const reason = clean(body.description, 2000);
  if (requestType !== "withdrawal" && !reason) {
    return response({ error: "Please describe the issue for this request type" }, 400);
  }

  const deliveryDate = getDeliveryDate(order);
  const deadline = getWithdrawalDeadline(order, deliveryDate);
  if (requestType === "withdrawal" && deadline && Date.now() > deadline.getTime()) {
    return response({ error: "The recorded 14-day withdrawal period has expired" }, 400);
  }
  const openRequests = await nhost(
    env,
    `query ExistingReturnItems($orderId: uuid!) {
      return_requests(where: { order_id: { _eq: $orderId } }) {
        id status refund_status return_request_items { order_item_index quantity }
      }
    }`,
    { orderId: order.id },
  );
  const reserved = new Map();
  for (const prior of openRequests.return_requests || []) {
    if (
      prior.status === "rejected" ||
      (prior.status === "closed" && !["completed", "pending", "reconciliation_required"].includes(prior.refund_status))
    ) continue;
    for (const priorItem of prior.return_request_items || []) {
      const idx = Number(priorItem.order_item_index);
      reserved.set(idx, (reserved.get(idx) || 0) + Number(priorItem.quantity || 0));
    }
  }
  for (const selection of cleanItems) {
    const idx = selection.order_item_index;
    const totalQty = Number(orderItems[idx]?.quantity || 0);
    if ((reserved.get(idx) || 0) + selection.quantity > totalQty) {
      return response({ error: "A return request already exists for some of this product quantity" }, 409);
    }
  }

  const content = order.content || {};
  const total = Number(
    content.priceSnapshot?.finalTotal ??
      content.priceSnapshot?.itemsSubtotal ??
      content.finalTotal ??
      content.itemsSubtotal ??
      0,
  );
  const requestedAmount = Number(cleanItems.reduce((sum, item) => sum + item.requested_refund_amount, 0).toFixed(2));
  const returnReference = `RET-${new Date().getUTCFullYear()}-${cryptoHex(5).toUpperCase()}`;
  const data = await nhost(
    env,
    `mutation CreateReturnRequest($object: return_requests_insert_input!) {
      insert_return_requests_one(object: $object) { ${TABLE_FIELDS} }
    }`,
    {
      object: {
        return_reference: returnReference,
        order_id: order.id,
        customer_id: order.user_id || null,
        customer_email: customerEmail,
        customer_name: nameOf(order),
        request_type: requestType,
        status: "submitted",
        description: reason,
        order_number: clean(content.orderNumber || String(order.id).slice(0, 8), 60),
        currency: clean(content.priceSnapshot?.currency || "EUR", 3).toUpperCase(),
        requested_refund_amount: requestedAmount,
        refund_status: "not_started",
        paypal_capture_id: clean(content.paypal?.captureId, 100) || null,
        delivered_at: deliveryDate?.toISOString() || null,
        withdrawal_deadline: deadline?.toISOString() || null,
        idempotency_key: idempotencyKey,
      },
    },
  );
  const created = data.insert_return_requests_one;
  if (!created) throw new Error("Could not create return request");

  await nhost(
    env,
    `mutation CreateReturnItems($objects: [return_request_items_insert_input!]!) {
      insert_return_request_items(objects: $objects) { affected_rows }
    }`,
    { objects: cleanItems.map((item) => ({ ...item, return_request_id: created.id })) },
  );
  await addEvent(
    env,
    created.id,
    {
      type: "submitted",
      newStatus: "submitted",
      message: "",
      metadata: {
        deadlineReviewRequired: requestType === "withdrawal" && !deadline,
        orderTotalSnapshot: Number.isFinite(total) ? total : 0,
      },
    },
    session,
    Boolean(guest),
  );
  const responseRow = {
    ...created,
    return_request_items: cleanItems,
    return_request_events: [],
    return_attachments: [],
    return_refund_attempts: [],
  };
  await notify(env, responseRow, `return:${created.id}:submitted`, "return_received");
  return response({ ok: true, request: responseRow }, 201);
}

async function listCustomerRequests(env, session, guest) {
  if (!session?.uid && !guest) return response({ error: "Authentication required" }, 401);
  const where = session?.uid
    ? `{ customer_id: { _eq: $uid } }`
    : `{ order_id: { _eq: $orderId }, customer_email: { _eq: $email } }`;
  const variables = session?.uid
    ? { uid: session.uid }
    : { orderId: guest.orderId, email: guest.email };
  const data = await nhost(
    env,
    `query ListCustomerReturns(${session?.uid ? "$uid: uuid!" : "$orderId: uuid!, $email: String!"}) {
      return_requests(where: ${where}, order_by: { submitted_at: desc }) {
      ${TABLE_FIELDS}
      return_request_items { id order_item_index product_id product_name quantity unit_price approved_quantity requested_refund_amount }
      return_request_events(order_by: { created_at: asc }) { id actor_type event_type previous_status new_status message metadata created_at }
      return_attachments(order_by: { created_at: asc }) { id file_name file_type file_size created_at }
      return_refund_attempts(order_by: { created_at: desc }) { id paypal_refund_id amount currency status error_message created_at completed_at }
    } }`,
    variables,
  );
  return response({ requests: data.return_requests || [] });
}

async function getCustomerOrders(env, session) {
  if (!session?.uid) return response({ error: "Sign in to choose an order" }, 401);
  const data = await nhost(
    env,
    `query ReturnEligibleOrders($uid: uuid!) {
      orders_in_progress(where: { user_id: { _eq: $uid } }, order_by: { created_at: desc }, limit: 100) {
        id created_at status content
      }
    }`,
    { uid: session.uid },
  );
  return response({
    orders: (data.orders_in_progress || []).map((order) => ({
      id: order.id,
      orderNumber: order.content?.orderNumber || String(order.id).slice(0, 8),
      createdAt: order.created_at,
      status: order.status,
      deliveredAt: getDeliveryDate(order)?.toISOString() || null,
      items: (Array.isArray(order.content?.items) ? order.content.items : []).map((item, index) => ({
        itemIndex: index,
        productId: itemId(item),
        name: itemName(item),
        quantity: Number(item.quantity || 0),
        unitPrice: itemPrice(item),
      })),
    })),
  });
}

async function getGuestOrderInfo(env, guest) {
  if (!guest) return response({ error: "Verify the order email first" }, 401);
  const order = await getOrder(env, guest.orderId);
  if (!order || order.user_id || emailOf(order) !== guest.email) {
    return response({ error: "Order not found" }, 404);
  }
  const content = order.content || {};
  return response({
    order: {
      id: order.id,
      orderNumber: content.orderNumber || String(order.id).slice(0, 8),
      createdAt: order.created_at,
      status: order.status,
      deliveredAt: getDeliveryDate(order)?.toISOString() || null,
      items: (Array.isArray(content.items) ? content.items : []).map((item, index) => ({
        itemIndex: index,
        productId: itemId(item),
        name: itemName(item),
        quantity: Number(item.quantity || 0),
        unitPrice: itemPrice(item),
      })),
    },
  });
}

function validTransition(from, to) {
  const allowed = {
    submitted: ["under_review", "approved", "rejected"],
    under_review: ["approved", "rejected"],
    approved: ["return_instructions_sent", "received", "refund_processing", "closed"],
    return_instructions_sent: ["in_transit", "received", "refund_processing", "closed"],
    in_transit: ["received", "closed"],
    received: ["refund_processing", "closed"],
    refund_processing: ["refunded", "received", "closed"],
    refunded: ["closed"],
    rejected: ["closed"],
    closed: [],
  };
  return (allowed[from] || []).includes(to);
}

async function adminList(env, url) {
  const status = clean(url.searchParams.get("status"), 32);
  const requestType = clean(url.searchParams.get("type"), 32);
  const search = clean(url.searchParams.get("search"), 100).toLowerCase();
  const from = clean(url.searchParams.get("from"), 10);
  const to = clean(url.searchParams.get("to"), 10);
  const data = await nhost(
    env,
    `query AdminReturns {
      return_requests(order_by: { submitted_at: desc }, limit: 500) {
        ${TABLE_FIELDS}
        return_request_items { id order_item_index product_id product_name quantity unit_price approved_quantity requested_refund_amount }
      }
    }`,
  );
  let requests = data.return_requests || [];
  if (status) requests = requests.filter((request) => request.status === status);
  if (requestType) requests = requests.filter((request) => request.request_type === requestType);
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    requests = requests.filter((request) => String(request.submitted_at || "").slice(0, 10) >= from);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    requests = requests.filter((request) => String(request.submitted_at || "").slice(0, 10) <= to);
  }
  if (search) requests = requests.filter((request) =>
    [request.return_reference, request.order_number, request.customer_email]
      .some((value) => String(value || "").toLowerCase().includes(search)),
  );
  const counts = {
    total: (data.return_requests || []).length,
    submitted: (data.return_requests || []).filter((r) => r.status === "submitted").length,
    under_review: (data.return_requests || []).filter((r) => r.status === "under_review").length,
    approved: (data.return_requests || []).filter((r) => ["approved", "return_instructions_sent", "in_transit"].includes(r.status)).length,
    awaiting_receipt: (data.return_requests || []).filter((r) => ["return_instructions_sent", "in_transit"].includes(r.status)).length,
    pending_refunds: (data.return_requests || []).filter((r) => r.status === "refund_processing").length,
    refunded: (data.return_requests || []).filter((r) => r.status === "refunded").length,
    rejected: (data.return_requests || []).filter((r) => r.status === "rejected").length,
  };
  return response({ requests, counts });
}

async function adminAction(request, env, requestId, adminSession) {
  const body = await request.json().catch(() => null);
  if (!body) return response({ error: "Invalid action body" }, 400);
  const current = await authorizedRequest(request, env, requestId, null, null, true);
  if (!current) return response({ error: "Return request not found" }, 404);
  const action = clean(body.action, 40);
  const adminMessage = clean(body.message, 2000);
  const adminId = adminSession?.uid || null;
  const actorSession = adminSession
    ? { uid: adminId, status: adminSession.status, roles: adminSession.roles }
    : null;
  const update = {};
  let nextStatus = current.status;
  let eventType = action;
  let auditMetadata = {};
  let shippingDetails = null;
  let sendShipping = false;

  if (action === "under_review") nextStatus = "under_review";
  else if (action === "approve") {
    if (current.request_type === "withdrawal") {
      return response({ error: "Statutory withdrawal instructions do not require discretionary approval. Use the shipping-instructions action when arrangements are ready." }, 409);
    }
    shippingDetails = getShippingDetails(body.shippingDetails);
    const shippingError = validateShippingDetails(shippingDetails);
    if (shippingError) return response({ error: shippingError }, 400);
    Object.assign(update, shippingFields(shippingDetails));
    nextStatus = "approved";
    sendShipping = true;
  }
  else if (action === "reject") {
    const reason = clean(body.reason, 1000);
    if (!reason) return response({ error: "A rejection explanation is required" }, 400);
    if (current.request_type === "withdrawal") {
      const legalBasis = clean(body.legalBasis, 48);
      const basisDetails = clean(body.legalBasisDetails, 1000);
      const validBases = new Set([
        "outside_withdrawal_period",
        "sealed_hygiene_exception",
        "not_consumer_distance_contract",
        "other_legal_ground",
      ]);
      if (!validBases.has(legalBasis) || !basisDetails) {
        return response({
          error: "A statutory withdrawal may only be rejected with a documented legal ground and case-specific details.",
        }, 400);
      }
      if (
        legalBasis === "outside_withdrawal_period" &&
        (!current.withdrawal_deadline || Date.now() <= new Date(current.withdrawal_deadline).getTime())
      ) {
        return response({ error: "The recorded withdrawal deadline has not expired or is unavailable." }, 409);
      }
      auditMetadata = { legalBasis, legalBasisDetails: basisDetails };
    }
    nextStatus = "rejected";
    update.rejection_reason = reason;
  } else if (action === "instructions") {
    if (current.request_type !== "withdrawal" && current.status !== "approved") {
      return response({ error: "Approve this request before configuring its return shipment" }, 409);
    }
    if (FINAL_STATUSES.has(current.status)) {
      return response({ error: "Closed return requests cannot receive shipping instructions" }, 409);
    }
    shippingDetails = getShippingDetails(body.shippingDetails);
    const shippingError = validateShippingDetails(shippingDetails);
    if (shippingError) return response({ error: shippingError }, 400);
    Object.assign(update, shippingFields(shippingDetails));
    nextStatus = current.status;
    eventType = "shipping_instructions_prepared";
    sendShipping = true;
  } else if (action === "tracking") {
    if (!clean(body.trackingNumber, 100)) return response({ error: "Tracking number is required" }, 400);
    nextStatus = "in_transit";
    update.return_tracking_number = clean(body.trackingNumber, 100);
    if (body.returnAddress) update.return_shipping_address = clean(body.returnAddress, 500);
  } else if (action === "received") {
    nextStatus = "received";
    eventType = "received";
  } else if (action === "close") {
    nextStatus = "closed";
    update.closed_at = new Date().toISOString();
  } else if (action === "manual_refund_complete") {
    const reference = clean(body.reference, 120);
    if (!reference) return response({ error: "A manual payout reference is required" }, 400);
    if (current.refund_status !== "manual_required") {
      return response({ error: "This request is not awaiting a manual payout" }, 409);
    }
    nextStatus = "refunded";
    update.refund_status = "completed";
    update.refunded_at = new Date().toISOString();
    update.administrator_notes = clean(`${current.administrator_notes || ""}\nManual payout reference: ${reference}`, 4000);
  } else if (action === "refund") {
    if (!["received", "refund_processing"].includes(current.status)) {
      return response({ error: "The returned item must be received before refund processing" }, 409);
    }
    const order = await getOrder(env, current.order_id);
    if (!order) return response({ error: "Original order not found" }, 404);
    const captureId = clean(order.content?.paypal?.captureId, 100);
    const paymentMethod = String(order.content?.paymentMethod || "").toLowerCase();
    const currency = clean(order.content?.priceSnapshot?.currency || "EUR", 3).toUpperCase();
    const requestItems = current.return_request_items || [];
    if (!requestItems.length) return response({ error: "Return request has no items" }, 409);
    const lineAmount = Number(requestItems.reduce((sum, item) => {
      const quantity = Number(item.approved_quantity ?? item.quantity);
      return sum + Number(item.unit_price) * quantity;
    }, 0).toFixed(2));
    const amount = Number(current.approved_refund_amount ?? lineAmount);
    if (!(amount > 0)) return response({ error: "Approved refund amount must be positive" }, 400);
    if (!captureId || paymentMethod !== "paypal") {
      nextStatus = "refund_processing";
      update.approved_refund_amount = amount;
      update.refund_status = "manual_required";
      await updateRequestAndAudit(env, current, nextStatus, update, eventType, "Manual refund required; no PayPal refund was attempted.", actorSession, {
        manualPayment: true,
        paymentMethod: paymentMethod || "unknown",
      });
      await notify(
        env,
        { ...current, status: nextStatus, approved_refund_amount: amount, refund_status: "manual_required" },
        `return:${current.id}:manual-refund-required`,
        "refund_manual",
        { message: "We will contact you about the manual refund process." },
      );
      return response({ ok: true, manualRequired: true, request: { ...current, ...update, status: nextStatus } });
    }

    const priorData = await nhost(
      env,
      `query CaptureRefunds($captureId: String!) {
        return_refund_attempts(where: { capture_id: { _eq: $captureId }, status: { _in: ["pending", "completed", "reconciliation_required"] } }) {
          id amount status
        }
      }`,
      { captureId },
    );
    const paidOrPending = (priorData.return_refund_attempts || []).reduce(
      (sum, attempt) => sum + Number(attempt.amount || 0),
      0,
    );
    const originalCaptureAmount = Number(
      order.content?.priceSnapshot?.finalTotal ??
        order.content?.finalTotal ??
        order.content?.priceSnapshot?.itemsSubtotal ??
        0,
    );
    if (!Number.isFinite(originalCaptureAmount) || amount + paidOrPending > originalCaptureAmount + 0.001) {
      return response({ error: "Refund exceeds the remaining refundable capture balance" }, 409);
    }
    const attemptKey = `return-${current.id}-${cryptoHex(12)}`;
    let attempt;
    try {
      const saved = await nhost(
        env,
        `mutation BeginReturnRefund($object: return_refund_attempts_insert_input!) {
          insert_return_refund_attempts_one(object: $object) { id status amount }
        }`,
        {
          object: {
            return_request_id: current.id,
            capture_id: captureId,
            idempotency_key: attemptKey,
            amount,
            currency,
            status: "pending",
          },
        },
      );
      attempt = saved.insert_return_refund_attempts_one;
    } catch {
      return response({ error: "A refund for this capture is already in progress" }, 409);
    }
    if (!attempt) return response({ error: "Could not reserve a refund attempt" }, 502);
    await updateRequestAndAudit(
      env,
      current,
      "refund_processing",
      { approved_refund_amount: amount, refund_status: "pending" },
      "refund_started",
      adminMessage,
      actorSession,
      { amount, currency, paypalCaptureId: captureId, attemptId: attempt.id },
    );
    let refund;
    let refundError = "";
    let refundStatus;
    try {
      refund = await refundPayPalCapture(env, {
        captureId,
        amountEur: amount,
        currency,
        noteToPayer: `Return ${current.return_reference}`,
        modeOverride: String(order.content?.isTest ? "sandbox" : ""),
        requestId: attemptKey,
      });
    } catch (error) {
      refundError = clean(error?.message || "PayPal refund failed", 500);
      refundStatus =
        Number(error?.httpStatus) >= 500 || !error?.httpStatus
          ? "reconciliation_required"
          : "failed";
    }
    refundStatus = refundStatus || (!refund
      ? "failed"
      : refund.status === "COMPLETED"
        ? "completed"
        : refund.status === "PENDING"
          ? "pending"
          : "reconciliation_required");
    await nhost(
      env,
      `mutation FinishReturnRefund($id: uuid!, $status: String!, $refundId: String, $response: jsonb!, $error: String, $completedAt: timestamptz) {
        update_return_refund_attempts_by_pk(
          pk_columns: { id: $id },
          _set: { status: $status, paypal_refund_id: $refundId, provider_response: $response, error_message: $error, completed_at: $completedAt, updated_at: "${new Date().toISOString()}" }
        ) { id }
      }`,
      {
        id: attempt.id,
        status: refundStatus,
        refundId: refund?.refundId || null,
        response: refund || {},
        error: refundError || null,
        completedAt: refundStatus === "completed" ? new Date().toISOString() : null,
      },
    );
    if (refundStatus === "completed") {
      await updateRequestAndAudit(
        env,
        { ...current, status: "refund_processing" },
        "refunded",
        { refund_status: "completed", paypal_refund_id: refund.refundId, refunded_at: new Date().toISOString() },
        "refunded",
        "PayPal confirmed the refund as completed.",
        actorSession,
        { refundId: refund.refundId, amount },
      );
      await notify(env, { ...current, status: "refunded", approved_refund_amount: amount }, `return:${current.id}:refunded:${refund.refundId}`, "refund_completed");
    } else {
      await nhost(
        env,
        `mutation UpdateReturnRefundStatus($id: uuid!, $refundStatus: String!) {
          update_return_requests_by_pk(pk_columns: { id: $id }, _set: { refund_status: $refundStatus, updated_at: "${new Date().toISOString()}" }) { id }
        }`,
        { id: current.id, refundStatus: refundStatus === "pending" ? "pending" : refundStatus },
      );
      await addEvent(env, current.id, {
        type: `refund_${refundStatus}`,
        previousStatus: "refund_processing",
        newStatus: "refund_processing",
        message: refundError || "PayPal refund is awaiting confirmation.",
        metadata: { refundId: refund?.refundId || null, amount, attemptId: attempt.id },
      }, actorSession);
      if (refundStatus === "pending") {
        await notify(env, { ...current, status: "refund_processing", approved_refund_amount: amount }, `return:${current.id}:refund-pending:${attempt.id}`, "refund_processing");
      }
    }
    const refreshed = await authorizedRequest(request, env, current.id, null, null);
    return response({
      ok: refundStatus === "completed" || refundStatus === "pending",
      refundStatus,
      refund,
      error: refundError || undefined,
      request: refreshed,
    }, refundError ? 502 : 200);
  } else {
    return response({ error: "Unsupported return action" }, 400);
  }

  if (action === "instructions") {
    await updateRequestAndAudit(
      env,
      current,
      current.status,
      update,
      eventType,
      adminMessage,
      actorSession,
      { carrierAcceptsPerfume: true, costResponsibility: shippingDetails.shippingCostResponsibility },
    );
    const configured = { ...current, ...update, status: current.status };
    const shippingEmail = await deliverShippingEmail(env, configured);
    let updated = configured;
    if (shippingEmail.status === "sent" && current.request_type !== "withdrawal") {
      await updateRequestAndAudit(
        env,
        configured,
        "return_instructions_sent",
        {},
        "shipping_instructions_sent",
        "Localized return shipping instructions were sent.",
        actorSession,
        { language: shippingEmail.record?.language || "en" },
      );
      updated = { ...configured, status: "return_instructions_sent" };
    }
    return response({
      ok: true,
      request: updated,
      shippingEmail: shippingEmail.record,
      shippingEmailStatus: shippingEmail.status,
      shippingEmailError: shippingEmail.error || undefined,
    });
  }

  if (!validTransition(current.status, nextStatus)) {
    return response({ error: `Invalid return status transition: ${current.status} → ${nextStatus}` }, 409);
  }
  if (action === "approve") {
    const order = await getOrder(env, current.order_id);
    const lineAmount = Number((current.return_request_items || []).reduce((sum, item) => {
      const quantity = Number(item.approved_quantity ?? item.quantity);
      return sum + Number(item.unit_price) * quantity;
    }, 0).toFixed(2));
    let amount = lineAmount;
    if (order && current.request_type === "withdrawal") {
      const purchased = Array.isArray(order.content?.items) ? order.content.items : [];
      const selected = current.return_request_items || [];
      const fullGoodsReturn =
        purchased.length > 0 &&
        selected.length === purchased.length &&
        selected.every((item) =>
          Number(item.approved_quantity ?? item.quantity) >= Number(purchased[item.order_item_index]?.quantity || 0),
        );
      if (fullGoodsReturn) {
        const shipping = Number(order.content?.priceSnapshot?.shippingCost || 0);
        const freeShipping = Boolean(order.content?.coupon?.isFreeShipping);
        if (!freeShipping && Number.isFinite(shipping) && shipping > 0) amount += shipping;
      }
      const totalPaid = Number(
        order.content?.priceSnapshot?.finalTotal ??
          order.content?.finalTotal ??
          amount,
      );
      amount = Math.min(amount, totalPaid);
    }
    update.approved_refund_amount = Number(amount.toFixed(2));
  }
  if (action === "reject") update.refund_status = "not_started";
  await updateRequestAndAudit(env, current, nextStatus, update, eventType, adminMessage || update.rejection_reason || "", actorSession, auditMetadata);
  let updated = { ...current, ...update, status: nextStatus };
  let shippingEmail = null;
  if (sendShipping) {
    shippingEmail = await deliverShippingEmail(env, updated);
    if (shippingEmail.status === "sent") {
      await updateRequestAndAudit(
        env,
        updated,
        "return_instructions_sent",
        {},
        "shipping_instructions_sent",
        "Localized return shipping instructions were sent.",
        actorSession,
        { language: shippingEmail.record?.language || "en" },
      );
      updated = { ...updated, status: "return_instructions_sent" };
    }
  }
  if (!sendShipping) {
    if (nextStatus === "rejected") {
      await notify(env, updated, `return:${current.id}:rejected`, "return_rejected", { message: update.rejection_reason });
    } else if (nextStatus === "approved") {
      await notify(env, updated, `return:${current.id}:approved`, "return_approved");
    } else if (nextStatus === "under_review") {
      await notify(env, updated, `return:${current.id}:under-review`, "return_under_review");
    } else if (nextStatus === "received") {
      await notify(env, updated, `return:${current.id}:received`, "return_received_item");
    } else if (action === "manual_refund_complete") {
      await notify(env, updated, `return:${current.id}:manual-refund-completed`, "refund_manual_completed");
    } else {
      await notify(env, updated, `return:${current.id}:${nextStatus}`, "return_status");
    }
  }
  return response({
    ok: true,
    request: updated,
    shippingEmail: shippingEmail?.record || null,
    shippingEmailStatus: shippingEmail?.status || null,
    shippingEmailError: shippingEmail?.error || undefined,
  });
}

async function updateRequestAndAudit(env, current, status, fields, eventType, message, session, metadata) {
  const now = new Date().toISOString();
  const updated = await nhost(
    env,
    `mutation UpdateReturnRequest($id: uuid!, $previousStatus: String!, $fields: return_requests_set_input!) {
      update_return_requests(
        where: { id: { _eq: $id }, status: { _eq: $previousStatus } },
        _set: $fields
      ) { affected_rows }
    }`,
    {
      id: current.id,
      previousStatus: current.status,
      fields: { ...fields, status, updated_at: now },
    },
  );
  if (updated.update_return_requests?.affected_rows !== 1) {
    const error = new Error("Return request changed during this action. Reload and try again.");
    error.code = "RETURN_CONFLICT";
    throw error;
  }
  await addEvent(
    env,
    current.id,
    {
      type: eventType,
      previousStatus: current.status,
      newStatus: status,
      message,
      metadata,
    },
    session,
  );
}

function detectImage(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v)) return "image/png";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) return "image/webp";
  return "";
}

async function attachmentRoute(request, env, requestId, attachmentId, session, guest, admin = false) {
  const authorized = await authorizedRequest(request, env, requestId, admin ? null : session, admin ? null : guest, admin);
  if (authorized === false) return response({ error: "Forbidden" }, 403);
  if (!authorized) return response({ error: "Return request not found" }, 404);
  const bucket = env?.RETURN_EVIDENCE_BUCKET;
  if (!bucket) return response({ error: "Private return evidence storage is not configured" }, 503);
  if (request.method === "POST") {
    if ((authorized.return_attachments || []).length >= 5) {
      return response({ error: "A request may contain no more than five evidence files" }, 413);
    }
    const form = await request.formData();
    const file = form.get("file");
    if (!file || typeof file.arrayBuffer !== "function" || file.size < 1 || file.size > MAX_UPLOAD_BYTES) {
      return response({ error: "Evidence must be an image no larger than 5 MB" }, 400);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = detectImage(bytes);
    if (!type || type !== file.type) return response({ error: "Only valid JPEG, PNG, or WebP images are accepted" }, 400);
    const id = crypto.randomUUID();
    const extension = type === "image/jpeg" ? "jpg" : type.split("/")[1];
    const objectKey = `returns/${requestId}/${id}.${extension}`;
    await bucket.put(objectKey, bytes, {
      httpMetadata: { contentType: type, cacheControl: "private, no-store" },
      customMetadata: { returnRequestId: requestId },
    });
    try {
      const inserted = await nhost(
        env,
        `mutation AddReturnAttachment($object: return_attachments_insert_input!) {
          insert_return_attachments_one(object: $object) { id file_name file_type file_size created_at }
        }`,
        {
          object: {
            return_request_id: requestId,
            object_key: objectKey,
            file_name: clean(file.name || `evidence.${extension}`, 180),
            file_type: type,
            file_size: bytes.byteLength,
            uploaded_by: session?.uid || null,
          },
        },
      );
      await addEvent(env, requestId, {
        type: "evidence_uploaded",
        previousStatus: authorized.status,
        newStatus: authorized.status,
        message: "Customer uploaded return evidence.",
        metadata: { attachmentId: inserted.insert_return_attachments_one?.id },
      }, session, Boolean(guest));
      return response({ attachment: inserted.insert_return_attachments_one }, 201);
    } catch (error) {
      await bucket.delete(objectKey).catch(() => {});
      throw error;
    }
  }
  const attachments = authorized.return_attachments || [];
  const attachment = attachments.find((item) => item.id === attachmentId);
  if (!attachment) return response({ error: "Evidence not found" }, 404);
  const metadata = await nhost(
    env,
    `query PrivateReturnAttachment($id: uuid!) {
      return_attachments_by_pk(id: $id) { object_key file_type file_name }
    }`,
    { id: attachmentId },
  );
  const stored = metadata.return_attachments_by_pk;
  if (!stored) return response({ error: "Evidence not found" }, 404);
  const object = await bucket.get(stored.object_key);
  if (!object) return response({ error: "Evidence file is unavailable" }, 404);
  const headers = new Headers({
    "Content-Type": stored.file_type,
    "Content-Disposition": `inline; filename="${clean(stored.file_name, 180).replace(/["\\\r\n]/g, "_")}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  return new Response(object.body, { status: 200, headers });
}

async function guestLink(request, env) {
  const kv = env?.SESSION_REVOCATION_KV;
  if (!kv) return response({ error: "Guest order verification is temporarily unavailable" }, 503);
  const body = await request.json().catch(() => ({}));
  const orderReference = clean(body.orderId || body.orderNumber, 80);
  const email = clean(body.email, 254).toLowerCase();
  if ((!uuid(orderReference) && !/^AW-[A-Z0-9-]{4,40}$/i.test(orderReference)) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return response({ error: "Enter a valid order and email address" }, 400);
  }
  const order = await findGuestOrderForClaim(env, orderReference);
  if (!order || order.user_id || emailOf(order) !== email) {
    return response({ ok: true, message: "If the order details match, a verification code will be emailed." });
  }
  const orderId = order.id;
  const countKey = `return-otp-count:${await digest(`${email}:${orderId}`)}`;
  const count = Number(await kv.get(countKey) || 0);
  if (count >= 3) return response({ error: "Too many verification attempts. Try again later." }, 429);
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
  const otpKey = `return-otp:${await digest(`${email}:${orderId}`)}`;
  await kv.put(otpKey, code, { expirationTtl: 600 });
  await kv.put(countKey, String(count + 1), { expirationTtl: 3600 });
  const mailed = await sendEmailJsEmail({
    to: email,
    template: "registration_verification",
    data: {
      code,
      language: "en",
      subject: "Al-Warda — Verify your order for a return request",
      text: `Use this one-time code to access return options for your Al-Warda order: ${code}\n\nThe code expires in 10 minutes. If you did not request it, ignore this email.`,
    },
    env,
  });
  if (!mailed?.success) return response({ error: "Could not send verification email" }, 503);
  return response({ ok: true, message: "If the order details match, a verification code will be emailed." });
}

async function digest(value) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return b64url(hash);
}

async function guestVerify(request, env) {
  const kv = env?.SESSION_REVOCATION_KV;
  if (!kv) return response({ error: "Guest order verification is temporarily unavailable" }, 503);
  const body = await request.json().catch(() => ({}));
  const orderReference = clean(body.orderId || body.orderNumber, 80);
  const email = clean(body.email, 254).toLowerCase();
  const code = clean(body.code, 6);
  const order = await findGuestOrderForClaim(env, orderReference);
  if (!order || order.user_id || emailOf(order) !== email) {
    return response({ error: "Order verification failed" }, 403);
  }
  const orderId = order.id;
  const identity = await digest(`${email}:${orderId}`);
  const key = `return-otp:${identity}`;
  const stored = await kv.get(key);
  const attemptsKey = `return-otp-attempts:${identity}`;
  const attempts = Number(await kv.get(attemptsKey) || 0);
  if (attempts >= 5) return response({ error: "Too many verification attempts. Request a new code later." }, 429);
  if (!stored || stored !== code) {
    await kv.put(attemptsKey, String(attempts + 1), { expirationTtl: 600 });
    return response({ error: "Verification code is invalid or expired" }, 401);
  }
  await kv.delete(key);
  await kv.delete(attemptsKey);
  const token = await signGuestToken({ orderId, email, exp: Date.now() + 4 * 60 * 60 * 1000 }, env);
  return response(
    { ok: true },
    200,
    {
      "Set-Cookie": `alwarda_return_guest=${encodeURIComponent(token)}; Path=/api/returns; HttpOnly; SameSite=Strict; Max-Age=14400${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`,
    },
  );
}

export async function handleReturnsRoute(request, env, pathname, method) {
  const mergedEnv = { ...(env || {}) };
  const session = await getVerifiedSession(request, mergedEnv);
  const guest = await guestAccess(request, mergedEnv);
  const url = new URL(request.url);

  if (method !== "GET" && !isSameOriginMutation(request)) {
    return response({ error: "Cross-origin request rejected" }, 403);
  }
  if (method === "POST" && pathname === "/api/returns/guest-link") return guestLink(request, mergedEnv);
  if (method === "POST" && pathname === "/api/returns/guest-verify") return guestVerify(request, mergedEnv);
  if (method === "POST" && pathname === "/api/returns/guest-logout") {
    return response({ ok: true }, 200, {
      "Set-Cookie": `alwarda_return_guest=; Path=/api/returns; HttpOnly; SameSite=Strict; Max-Age=0${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`,
    });
  }
  if (pathname.startsWith("/api/admin/returns/")) {
    if (method === "GET" && pathname === "/api/admin/returns/list") return adminList(mergedEnv, url);
    const previewMatch = pathname.match(/^\/api\/admin\/returns\/([0-9a-f-]+)\/shipping-preview$/i);
    if (method === "POST" && previewMatch) {
      return previewShippingEmail(request, mergedEnv, previewMatch[1]);
    }
    const retryMatch = pathname.match(/^\/api\/admin\/returns\/([0-9a-f-]+)\/shipping-email\/retry$/i);
    if (method === "POST" && retryMatch) {
      const item = await authorizedRequest(request, mergedEnv, retryMatch[1], null, null, true);
      if (!item) return response({ error: "Return request not found" }, 404);
      if (FINAL_STATUSES.has(item.status)) {
        return response({ error: "Shipping instructions cannot be retried for a closed request" }, 409);
      }
      const shippingEmail = await deliverShippingEmail(mergedEnv, item, { retry: true });
      let updatedRequest = item;
      if (shippingEmail.status === "sent" && item.status === "approved" && item.request_type !== "withdrawal") {
        await updateRequestAndAudit(
          mergedEnv,
          item,
          "return_instructions_sent",
          {},
          "shipping_instructions_sent",
          "Localized return shipping instructions were sent after retry.",
          session,
          { language: shippingEmail.record?.language || "en" },
        );
        updatedRequest = { ...item, status: "return_instructions_sent" };
      }
      return response({
        ok: shippingEmail.status === "sent",
        request: updatedRequest,
        shippingEmail: shippingEmail.record,
        shippingEmailStatus: shippingEmail.status,
        shippingEmailError: shippingEmail.error || undefined,
      });
    }
    const actionMatch = pathname.match(/^\/api\/admin\/returns\/([0-9a-f-]+)\/action$/i);
    if (method === "POST" && actionMatch) {
      try {
        return await adminAction(request, mergedEnv, actionMatch[1], session);
      } catch (error) {
        if (error?.code === "RETURN_CONFLICT") {
          return response({ error: error.message }, 409);
        }
        throw error;
      }
    }
    const detailMatch = pathname.match(/^\/api\/admin\/returns\/([0-9a-f-]+)$/i);
    if (method === "GET" && detailMatch) {
      const item = await authorizedRequest(request, mergedEnv, detailMatch[1], null, null, true);
      if (!item) return response({ error: "Return request not found" }, 404);
      const order = await getOrder(mergedEnv, item.order_id);
      const shippingEmail = await getShippingEmailRecord(mergedEnv, item.id);
      return response({
        request: {
          ...item,
          shippingEmail,
          originalOrder: order
            ? {
                id: order.id,
                status: order.status,
                created_at: order.created_at,
                paymentMethod: order.content?.paymentMethod || "",
                paymentStatus: order.content?.paymentStatus || "",
                paypalCaptureId: order.content?.paypal?.captureId || "",
                address: order.content?.address || {},
                items: Array.isArray(order.content?.items) ? order.content.items : [],
                priceSnapshot: order.content?.priceSnapshot || {},
              }
            : null,
        },
      });
    }
    const adminAttachment = pathname.match(/^\/api\/admin\/returns\/([0-9a-f-]+)\/attachments\/([0-9a-f-]+)$/i);
    if (method === "GET" && adminAttachment) {
      return attachmentRoute(request, mergedEnv, adminAttachment[1], adminAttachment[2], session, null, true);
    }
  }
  if (method === "GET" && pathname === "/api/returns/orders") return getCustomerOrders(mergedEnv, session);
  if (method === "GET" && pathname === "/api/returns/guest-order") return getGuestOrderInfo(mergedEnv, guest);
  if (method === "GET" && pathname === "/api/returns") return listCustomerRequests(mergedEnv, session, guest);
  if (method === "POST" && pathname === "/api/returns") return submitRequest(request, mergedEnv, session, guest);
  const detail = pathname.match(/^\/api\/returns\/([0-9a-f-]+)$/i);
  if (method === "GET" && detail) {
    const item = await authorizedRequest(request, mergedEnv, detail[1], session, guest);
    if (item === false) return response({ error: "Forbidden" }, 403);
    return item ? response({ request: item }) : response({ error: "Return request not found" }, 404);
  }
  const attachment = pathname.match(/^\/api\/returns\/([0-9a-f-]+)\/attachments(?:\/([0-9a-f-]+))?$/i);
  if (attachment && ["GET", "POST"].includes(method)) {
    return attachmentRoute(request, mergedEnv, attachment[1], attachment[2], session, guest);
  }
  return null;
}

export const returnManagementInternals = {
  getDeliveryDate,
  getWithdrawalDeadline,
  validTransition,
  detectImage,
  verifyGuestToken,
  signGuestToken,
};

export async function reconcilePayPalReturnWebhook(env, event) {
  const eventType = String(event?.event_type || "").toUpperCase();
  if (eventType !== "PAYMENT.CAPTURE.REFUNDED") return { matched: false };
  const captureId = clean(event?.resource?.id, 100);
  if (!captureId) return { matched: false };
  const attempts = await nhost(
    env,
    `query PendingReturnRefundByCapture($captureId: String!) {
      return_refund_attempts(
        where: { capture_id: { _eq: $captureId }, status: { _in: ["pending", "reconciliation_required"] } }
        order_by: { created_at: desc }, limit: 1
      ) { id return_request_id paypal_refund_id amount currency }
    }`,
    { captureId },
  );
  const attempt = attempts.return_refund_attempts?.[0];
  if (!attempt) return { matched: false };
  const now = new Date().toISOString();
  await nhost(
    env,
    `mutation CompleteReturnRefundFromWebhook($id: uuid!, $now: timestamptz!) {
      update_return_refund_attempts_by_pk(
        pk_columns: { id: $id },
        _set: { status: "completed", completed_at: $now, updated_at: $now }
      ) { id }
    }`,
    { id: attempt.id, now },
  );
  const requestData = await nhost(
    env,
    `query ReturnByRefundAttempt($id: uuid!) {
      return_requests_by_pk(id: $id) { ${TABLE_FIELDS} }
    }`,
    { id: attempt.return_request_id },
  );
  const requestRow = requestData.return_requests_by_pk;
  if (!requestRow) return { matched: true, requestUpdated: false };
  await nhost(
    env,
    `mutation MarkReturnRefundedFromWebhook($id: uuid!, $now: timestamptz!, $refundId: String) {
      update_return_requests_by_pk(
        pk_columns: { id: $id },
        _set: { status: "refunded", refund_status: "completed", paypal_refund_id: $refundId, refunded_at: $now, updated_at: $now }
      ) { id }
    }`,
    { id: requestRow.id, now, refundId: attempt.paypal_refund_id || null },
  );
  await addEvent(
    env,
    requestRow.id,
    {
      type: "refunded",
      previousStatus: requestRow.status,
      newStatus: "refunded",
      message: "PayPal confirmed the refund through a verified webhook.",
      metadata: {
        refundId: attempt.paypal_refund_id || null,
        amount: attempt.amount,
        captureId,
        source: "paypal_webhook",
      },
    },
    null,
  );
  await notify(
    env,
    { ...requestRow, status: "refunded", approved_refund_amount: attempt.amount },
    `return:${requestRow.id}:refunded:${attempt.paypal_refund_id || attempt.id}`,
    "refund_completed",
  );
  return { matched: true, requestUpdated: true };
}
