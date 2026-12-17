import { getCookieUser } from "./auth.js";
import { restUrl } from "./restBase.js";
import { buildAromadealCartPermalink } from "./aromadealProductUrls.js";

const TABLE_URL = restUrl("orders_in_progress");
const STOCKS_URL = restUrl("stocks");

async function enrichOrderItemsWithAromadeal(items = []) {
  if (!Array.isArray(items) || items.length === 0) return [];
  return Promise.all(
    items.map(async (item) => {
      if (!item) return item;
      if (item.aromadealVariantId || item.info?.aromadealVariantId) {
        return {
          ...item,
          aromadealVariantId:
            item.aromadealVariantId || item.info?.aromadealVariantId || "",
          aromadealHandle:
            item.aromadealHandle || item.info?.aromadealHandle || "",
        };
      }
      const stockId = String(item.id || "").replace(/^stock-/, "").trim();
      if (!/^\d+$/.test(stockId)) return item;
      try {
        const res = await fetch(
          `${STOCKS_URL}?select=id,info&id=eq.${stockId}&limit=1`,
          { headers: { apikey: "", Authorization: "" } },
        );
        if (!res.ok) return item;
        const rows = await res.json();
        const row = Array.isArray(rows) ? rows[0] : null;
        const info = row?.info && typeof row.info === "object" ? row.info : {};
        return {
          ...item,
          aromadealVariantId: info.aromadealVariantId || "",
          aromadealHandle: info.aromadealHandle || item.aromadealHandle || "",
          aromadealUrl: info.aromadealUrl || item.aromadealUrl || "",
        };
      } catch {
        return item;
      }
    }),
  );
}

export const ORDER_PAYMENT_STATUSES = {
  PENDING: "payment_pending",
  RECEIVED: "payment_received",
  FAILED: "payment_failed",
  REFUNDED: "refund",
  CANCELLED: "cancellation",
};

export const ORDER_PAYMENT_METHODS = {
  CASH_ON_DELIVERY: "cash_on_delivery",
  PAYPAL: "paypal",
  CARD: "card_payment",
  POSTAL_MONEY_TRANSFER: "postal_money_transfer",
};

export async function createOrderInProgress({
  items,
  address,
  deliveryMethodId = "",
  deliverySelection = null,
  coupon = null,
  coupons = null,
  paymentMethod = ORDER_PAYMENT_METHODS.CASH_ON_DELIVERY,
  consents = null,
  idempotencyKey = null,
}) {
  const couponCodes = Array.isArray(coupons)
    ? coupons.map((c) => (typeof c === "string" ? c : c?.code)).filter(Boolean)
    : coupon?.code
      ? [coupon.code]
      : [];
  // Exclusive server-side order creation path: frontend never determines prices, totals, or payment status.
  const response = await fetch("/api/orders", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      items: Array.isArray(items)
        ? items.map((i) => ({
            id: i.perfume_id || i.id,
            perfume_id: i.perfume_id || "",
            link: i.link || i.url || "",
            title: i.title || i.name || "",
            quantity: Number(i.quantity) || 1,
          }))
        : [],
      address,
      deliveryMethodId,
      deliverySelection: deliverySelection || null,
      couponCode: couponCodes[0] || null,
      couponCodes,
      paymentMethod,
      consents: consents || null,
      idempotencyKey: idempotencyKey || null,
    }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.order) {
    throw new Error(payload?.error || "Failed to submit order");
  }
  return payload.order;
}

export async function getUserOrders(userId) {
  const id = userId ?? getCookieUser()?.id;
  if (!id) return [];
  try {
    const params = new URLSearchParams({
      select: "id,created_at,user_id,content,status,link",
      user_id: `eq.${id}`,
      order: "created_at.desc",
    });
    const response = await fetch(`${TABLE_URL}?${params}`, {
      headers: {
        apikey: "",
        Authorization: "",
      },
    });
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.warn("Error fetching user orders:", err);
    return [];
  }
}

export const ORDER_LIFECYCLE_STATUSES = {
  PENDING: "pending",
  ORDERED: "ordered",
  SHIPPED: "shipped",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
};

export function normalizeOrderStatus(rawStatus) {
  const s = String(rawStatus || "pending").trim().toLowerCase();
  if (s === "in_progress") return "pending";
  if (s === "completed") return "delivered";
  return s || "pending";
}

export async function getCurrentOrders(userId) {
  const all = await getUserOrders(userId);
  return all.filter((o) => {
    const s = normalizeOrderStatus(o.status);
    return s !== "delivered";
  });
}

export async function getCompletedOrders(userId) {
  const all = await getUserOrders(userId);
  return all.filter((o) => normalizeOrderStatus(o.status) === "delivered");
}

export async function getAllOrdersAdmin() {
  try {
    const params = new URLSearchParams({
      select: "id,created_at,user_id,content,status,link",
      order: "created_at.desc",
    });
    const response = await fetch(`${TABLE_URL}?${params}`, {
      headers: {
        apikey: "",
        Authorization: "",
      },
    });
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.warn("Error fetching all orders:", err);
    return [];
  }
}

export async function updateOrderStatus(orderId, newStatus) {
  const response = await fetch("/api/admin/orders/status", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ orderId, status: newStatus }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.order) {
    throw new Error(payload?.error || "Could not update order status");
  }
  return payload.order;
}

export async function cancelOrder(orderId) {
  const response = await fetch("/api/orders/cancel", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderId }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || "Could not cancel order");
  }
  return payload;
}

export async function updateOrderDelivery(orderId, address) {
  const response = await fetch("/api/orders/update-delivery", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderId, address }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || "Could not update delivery details");
  }
  return payload;
}
