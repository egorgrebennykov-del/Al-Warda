// Order access layer for the returns domain.
//
// The authoritative order storage is `public.orders` + `public.order_items`
// (`order_items.order_id -> orders.id`, `order_items.id` is the primary key).
// `orders_in_progress` is NOT used here and must not be created for returns.
//
// The live column set of `orders` / `order_items` is discovered once per isolate
// through GraphQL introspection, so only columns that exist are selected. Rows
// are normalized to `{ id, created_at, user_id, status, content, items }` where
// `content` mirrors the order snapshot shape the returns service consumes and
// every entry of `items` carries `orderItemId` (the `order_items.id` value).

const ORDER_CANDIDATES = [
  "id", "user_id", "status", "created_at", "updated_at",
  "order_number", "customer_email", "email", "customer_name", "name",
  "customer_first_name", "customer_last_name",
  "currency", "total_amount", "total", "final_total", "subtotal", "items_subtotal",
  "shipping_cost", "discount_amount", "coupon_deduction",
  "delivered_at", "paid_at", "payment_status", "payment_method",
  "paypal_capture_id", "paypal_payer_email", "country_code", "delivery_country",
  "delivery_address", "address", "is_test", "content",
];
const ITEM_CANDIDATES = [
  "id", "order_id", "product_id", "stock_id", "product_name", "name", "title",
  "quantity", "unit_price", "price", "unit_price_eur",
];

const schemaCache = new Map();

export function isOrderId(value) {
  const text = String(value ?? "").trim();
  return (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(text) ||
    /^[1-9][0-9]{0,17}$/.test(text)
  );
}

// Validated GraphQL literal for an orders.id / order_items.id value (uuid or integer),
// so queries do not depend on the column's declared GraphQL scalar type.
export function gqlIdLiteral(value) {
  const text = String(value ?? "").trim();
  if (!isOrderId(text)) throw new Error("Invalid order identifier");
  return /^[0-9]+$/.test(text) ? text : JSON.stringify(text.toLowerCase());
}

export function sameId(a, b) {
  return String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase() && a != null && b != null;
}

async function gql(env, query, variables = {}) {
  const url = String(env?.NHOST_GRAPHQL_URL || "").trim();
  const secret = String(env?.NHOST_ADMIN_SECRET || env?.HASURA_GRAPHQL_ADMIN_SECRET || "").trim();
  if (!url || !secret) throw new Error("Return database is not configured");
  const result = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-hasura-admin-secret": secret },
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

async function selectableFields(env, typeName, candidates) {
  const key = `${env?.NHOST_GRAPHQL_URL}|${typeName}`;
  if (!schemaCache.has(key)) {
    const data = await gql(env, `query { __type(name: "${typeName}") { fields { name } } }`);
    const names = new Set((data.__type?.fields || []).map((field) => field.name));
    if (!names.size) {
      throw new Error(`field '${typeName}' not found in type: 'query_root'`);
    }
    schemaCache.set(key, names);
  }
  const names = schemaCache.get(key);
  return candidates.filter((name) => names.has(name));
}

export function resetReturnOrderSchemaCache() {
  schemaCache.clear();
}

function pick(row, ...names) {
  for (const name of names) {
    if (row?.[name] !== undefined && row[name] !== null && row[name] !== "") return row[name];
  }
  return undefined;
}

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizeItem(row) {
  const unit = number(pick(row, "unit_price_eur", "unit_price", "price")) ?? 0;
  return {
    orderItemId: row.id,
    id: String(pick(row, "product_id", "stock_id") ?? ""),
    title: String(pick(row, "product_name", "title", "name") ?? "Order item"),
    quantity: Number(row.quantity || 0),
    unitPriceEur: unit,
  };
}

export function normalizeOrder(row, itemRows = []) {
  const legacy = row.content && typeof row.content === "object" ? row.content : {};
  const address = {
    ...(pick(row, "delivery_address", "address") && typeof pick(row, "delivery_address", "address") === "object"
      ? pick(row, "delivery_address", "address")
      : legacy.address || {}),
  };
  const email = pick(row, "customer_email", "email");
  if (email && !address.email) address.email = email;
  const customerName =
    pick(row, "customer_name", "name") ||
    [row.customer_first_name, row.customer_last_name].filter(Boolean).join(" ") ||
    legacy.customerName;
  const country = pick(row, "country_code", "delivery_country");
  if (country && !address.countryCode) address.countryCode = country;
  const items = itemRows.length
    ? [...itemRows].sort((a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true })).map(normalizeItem)
    : (Array.isArray(legacy.items) ? legacy.items : []).map((item) => ({ ...item, orderItemId: item.orderItemId }));
  const itemsSubtotal =
    number(pick(row, "subtotal", "items_subtotal")) ??
    number(legacy.priceSnapshot?.itemsSubtotal) ??
    Number(items.reduce((sum, item) => sum + (Number(item.unitPriceEur ?? item.price) || 0) * Number(item.quantity || 0), 0).toFixed(2));
  const finalTotal =
    number(pick(row, "final_total", "total_amount", "total")) ?? number(legacy.priceSnapshot?.finalTotal);
  const content = {
    ...legacy,
    orderNumber: pick(row, "order_number") || legacy.orderNumber,
    customerEmail: email || legacy.customerEmail,
    customerName,
    address,
    delivery: {
      ...(legacy.delivery || {}),
      ...(row.delivered_at ? { deliveredAt: row.delivered_at } : {}),
      ...(country ? { countryCode: country } : {}),
    },
    paymentMethod: pick(row, "payment_method") || legacy.paymentMethod,
    paymentStatus: pick(row, "payment_status") || legacy.paymentStatus,
    paidAt: pick(row, "paid_at") || legacy.paidAt,
    paypal: {
      ...(legacy.paypal || {}),
      ...(pick(row, "paypal_capture_id") ? { captureId: row.paypal_capture_id } : {}),
      ...(pick(row, "paypal_payer_email") ? { payerEmail: row.paypal_payer_email } : {}),
    },
    isTest: row.is_test === true || legacy.isTest === true,
    priceSnapshot: {
      ...(legacy.priceSnapshot || {}),
      currency: pick(row, "currency") || legacy.priceSnapshot?.currency || "EUR",
      itemsSubtotal,
      ...(finalTotal !== undefined ? { finalTotal } : {}),
      ...(number(pick(row, "shipping_cost")) !== undefined ? { shippingCost: number(row.shipping_cost) } : {}),
      ...(number(pick(row, "discount_amount", "coupon_deduction")) !== undefined
        ? { couponDeduction: number(pick(row, "discount_amount", "coupon_deduction")) }
        : {}),
    },
    items,
  };
  return {
    id: row.id,
    created_at: row.created_at,
    user_id: row.user_id ?? null,
    status: row.status,
    content,
    items,
  };
}

async function loadItems(env, orderIds) {
  if (!orderIds.length) return new Map();
  const fields = await selectableFields(env, "order_items", ITEM_CANDIDATES);
  if (!fields.includes("id") || !fields.includes("order_id") || !fields.includes("quantity")) {
    throw new Error("order_items must expose id, order_id and quantity for returns");
  }
  const list = orderIds.map(gqlIdLiteral).join(", ");
  const data = await gql(
    env,
    `query ReturnOrderItems { order_items(where: { order_id: { _in: [${list}] } }, order_by: { id: asc }) { ${fields.join(" ")} } }`,
  );
  const byOrder = new Map();
  for (const row of data.order_items || []) {
    const key = String(row.order_id);
    if (!byOrder.has(key)) byOrder.set(key, []);
    byOrder.get(key).push(row);
  }
  return byOrder;
}

async function queryOrders(env, where, { limit = 1, orderByCreated = false } = {}) {
  const fields = await selectableFields(env, "orders", ORDER_CANDIDATES);
  if (!fields.includes("id")) throw new Error("orders table does not expose id");
  const orderBy = orderByCreated && fields.includes("created_at") ? ", order_by: { created_at: desc }" : "";
  const data = await gql(
    env,
    `query ReturnOrders { orders(where: ${where}, limit: ${Number(limit)}${orderBy}) { ${fields.join(" ")} } }`,
  );
  const rows = data.orders || [];
  const items = await loadItems(env, rows.map((row) => row.id));
  return rows.map((row) => normalizeOrder(row, items.get(String(row.id)) || []));
}

export async function fetchOrderById(env, id) {
  if (!isOrderId(id)) return null;
  const rows = await queryOrders(env, `{ id: { _eq: ${gqlIdLiteral(id)} } }`);
  return rows[0] || null;
}

export async function fetchOrderByNumber(env, reference) {
  const fields = await selectableFields(env, "orders", ORDER_CANDIDATES);
  if (!fields.includes("order_number")) return null;
  const rows = await queryOrders(env, `{ order_number: { _eq: ${JSON.stringify(String(reference))} } }`, { limit: 2 });
  return rows.length === 1 ? rows[0] : null;
}

export async function fetchOrdersForUser(env, uid) {
  if (!/^[0-9a-f-]{36}$/i.test(String(uid || ""))) return [];
  return queryOrders(env, `{ user_id: { _eq: ${JSON.stringify(String(uid))} } }`, { limit: 100, orderByCreated: true });
}
