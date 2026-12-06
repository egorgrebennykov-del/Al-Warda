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
  paymentMethod = ORDER_PAYMENT_METHODS.CASH_ON_DELIVERY,
  consents = null,
  idempotencyKey = null,
}) {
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
      couponCode: coupon?.code || null,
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

export async function getCurrentOrders(userId) {
  const all = await getUserOrders(userId);
  return all.filter(
    (o) => (o.status || "in_progress").toLowerCase() !== "completed",
  );
}

export async function getCompletedOrders(userId) {
  const all = await getUserOrders(userId);
  return all.filter((o) => (o.status || "").toLowerCase() === "completed");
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
  const response = await fetch(
    `${TABLE_URL}?id=eq.${encodeURIComponent(orderId)}`,
    {
      method: "PATCH",
      headers: {
        apikey: "",
        Authorization: "",
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({ status: newStatus }),
    },
  );
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.message || "Could not update order status");
  }
  return (await response.json())[0];
}
