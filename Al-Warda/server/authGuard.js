import workerEnv from "./workerEnv.js";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_ISSUER = "al-warda";
const SESSION_AUDIENCE = "al-warda-web";

// Local-dev / unit-test in-memory KV adapter (NEVER used in production when env.NODE_ENV === "production" or env.REQUIRE_KV === "true")
export function createMemoryRevocationKv() {
  const store = new Map();
  return {
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      if (entry.expiresAt && Date.now() > entry.expiresAt) {
        store.delete(key);
        return null;
      }
      return entry.value;
    },
    async put(key, value, opts = {}) {
      const ttlSec = Number(opts?.expirationTtl || 0);
      store.set(key, {
        value: String(value),
        expiresAt: ttlSec > 0 ? Date.now() + ttlSec * 1000 : null,
      });
    },
    _clear() {
      store.clear();
    },
  };
}

const DEFAULT_TEST_KV = createMemoryRevocationKv();

function resolveRevocationKv(env) {
  if (env?.SESSION_REVOCATION_KV) {
    return env.SESSION_REVOCATION_KV;
  }
  const isProd =
    env?.ENVIRONMENT === "production" ||
    env?.NODE_ENV === "production" ||
    env?.REQUIRE_KV === "true" ||
    env?.REQUIRE_KV === true;
  if (isProd) {
    // Fail closed in production if KV binding is missing
    return null;
  }
  return DEFAULT_TEST_KV;
}

const PUBLIC_READ_TABLES = new Set([
  "stocks",
  "bestsellers",
  "discounts",
  "new_perfumes",
  "perfume_picks",
  "perfumes_on_home_page",
  "announcements",
  "feedbacks",
  "book_picks",
  "books_on_home_page",
  "new_books",
]);

const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "PATCH", "DELETE"]);

export function getSessionSecret(env) {
  const configured = String(
    env?.SESSION_SECRET ||
      env?.NHOST_ADMIN_SECRET ||
      workerEnv?.SESSION_SECRET ||
      workerEnv?.NHOST_ADMIN_SECRET ||
      globalThis.process?.env?.SESSION_SECRET ||
      globalThis.process?.env?.NHOST_ADMIN_SECRET ||
      "",
  ).trim();
  return configured || null;
}

export function toBase64Url(bytes) {
  let binary = "";
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function hmacSha256(secret, data) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return toBase64Url(new Uint8Array(sig));
}

export function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function generateJti() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export async function signSessionToken(user, env, { ttlMs = SESSION_TTL_MS } = {}) {
  const secret = getSessionSecret(env);
  if (!secret) {
    throw new Error("SESSION_SECRET is not configured");
  }
  const now = Date.now();
  const jti = generateJti();
  let roles = ["user"];
  if (Array.isArray(user?.roles)) {
    roles = user.roles;
  } else if (Array.isArray(user?.role)) {
    roles = user.role;
  } else if (typeof user?.role === "string" && user.role.trim()) {
    const trimmedRole = user.role.trim();
    if (trimmedRole.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmedRole);
        roles = Array.isArray(parsed) && parsed.length > 0 ? parsed : [trimmedRole];
      } catch {
        roles = [trimmedRole];
      }
    } else {
      roles = [trimmedRole];
    }
  }
  const payload = {
    iss: SESSION_ISSUER,
    aud: SESSION_AUDIENCE,
    jti,
    uid: String(user.id),
    firstName: String(user.firstName || user.firstname || ""),
    lastName: String(user.lastName || user.lastname || ""),
    email: String(user.email || ""),
    gender: String(user.gender || ""),
    status: String(user.status || "user"),
    roles,
    iat: now,
    exp: now + ttlMs,
  };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSha256(secret, payloadB64);
  return `${payloadB64}.${sig}`;
}

export async function verifySessionToken(token, env) {
  if (!token || typeof token !== "string") return null;
  const secret = getSessionSecret(env);
  if (!secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;
  try {
    const expectedSig = await hmacSha256(secret, payloadB64);
    if (!timingSafeEqual(providedSig, expectedSig)) return null;
    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const payload = JSON.parse(payloadJson);
    if (!payload?.uid || !payload?.exp || !payload?.jti) return null;
    if (payload.iss !== SESSION_ISSUER || payload.aud !== SESSION_AUDIENCE) return null;
    if (Date.now() > Number(payload.exp)) return null;

    // Check persistent KV revocation store — FAIL CLOSED if unavailable
    const kv = resolveRevocationKv(env);
    if (!kv) return null;
    const revoked = await kv.get(`revoked:${payload.jti}`);
    if (revoked) return null;
    return payload;
  } catch {
    // Fail closed on KV read error or malformed payload
    return null;
  }
}

export function extractSessionCookie(request) {
  const cookieHeader = request?.headers?.get("cookie") || "";
  const match = /(?:^|;\s*)alwarda_session=([^;]+)/.exec(cookieHeader);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

export async function getVerifiedSession(request, env) {
  const token = extractSessionCookie(request);
  if (!token) return null;
  return await verifySessionToken(token, env);
}

export async function revokeSessionFromRequest(request, env) {
  const token = extractSessionCookie(request);
  if (!token) return { ok: true, revoked: false };
  const session = await verifySessionToken(token, env);
  if (!session?.jti) return { ok: true, revoked: false };
  const kv = resolveRevocationKv(env);
  if (!kv) {
    return { ok: false, error: "Revocation storage unavailable" };
  }
  const remainingSec = Math.max(
    60,
    Math.ceil((Number(session.exp) - Date.now()) / 1000) + 60,
  );
  await kv.put(`revoked:${session.jti}`, "1", { expirationTtl: remainingSec });
  return { ok: true, revoked: true, jti: session.jti };
}

export function isPrivilegedSession(session) {
  if (!session) return false;
  if (session.status === "privileged" || session.status === "priveleged") {
    return true;
  }
  if (Array.isArray(session.roles)) {
    return session.roles.some(
      (r) => r === "admin" || r === "developer" || r === "privileged",
    );
  }
  return false;
}

function jsonErr(message, status) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export async function requireAdminSession(request, env) {
  const session = await getVerifiedSession(request, env);
  if (!session) return { response: jsonErr("Authentication required", 401) };
  if (!isPrivilegedSession(session)) {
    return { response: jsonErr("Forbidden: admin privileges required", 403) };
  }
  return { session };
}

function getStrictSingleEqParam(searchParams, key) {
  if (searchParams.has("or")) return null;
  const all = searchParams.getAll(key);
  if (all.length !== 1) return null;
  const val = all[0];
  if (!val || !val.startsWith("eq.")) return null;
  return val.slice(3);
}

/**
 * Server-side authorization & integrity guard for /api/rest/v1/* and /rest/v1/*.
 * Customer order creation via legacy POST /api/rest/v1/orders_in_progress is now BLOCKED (403);
 * customers must use POST /api/orders exclusively.
 */
export async function authorizeRestRequest(request, env) {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  if (!ALLOWED_METHODS.has(method)) {
    return { response: jsonErr("Method not allowed", 405) };
  }

  const tableMatch = /^\/(?:api\/)?rest\/v1\/([a-zA-Z0-9_]+)/.exec(url.pathname);
  const table = tableMatch ? tableMatch[1].toLowerCase() : "";

  if (!table) {
    return { response: jsonErr("Invalid REST table", 400) };
  }

  const session = await getVerifiedSession(request, env);
  const admin = isPrivilegedSession(session);

  // 1. Public catalog read-only tables
  if (PUBLIC_READ_TABLES.has(table)) {
    if (method === "GET" || method === "HEAD") {
      return { request, session, cacheable: true };
    }
    if (table === "feedbacks" && method === "POST") {
      if (!session) return { response: jsonErr("Authentication required", 401) };
      const rawBody = await request.clone().json().catch(() => null);
      if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
        return { response: jsonErr("Invalid feedback payload", 400) };
      }
      const nextReq = new Request(request.url, {
        method,
        headers: request.headers,
        body: JSON.stringify({ ...rawBody, user_id: session.uid }),
      });
      return { request: nextReq, session, cacheable: false };
    }
    if (!session) return { response: jsonErr("Authentication required", 401) };
    if (!admin) return { response: jsonErr("Forbidden: admin privileges required", 403) };
    return { request, session, cacheable: false };
  }

  // 2. Coupons table
  if (table === "coupons" || table === "order_coupons") {
    if (method === "GET" || method === "HEAD") {
      if (admin) return { request, session, cacheable: false };
      if (table === "coupons" && getStrictSingleEqParam(url.searchParams, "code")) {
        return { request, session, cacheable: false };
      }
      return { response: jsonErr("Forbidden", session ? 403 : 401) };
    }
    if (!session) return { response: jsonErr("Authentication required", 401) };
    if (!admin) return { response: jsonErr("Forbidden: admin privileges required", 403) };
    return { request, session, cacheable: false };
  }

  // 3. User table
  if (table === "user") {
    if (method === "POST") {
      const rawBody = await request.clone().json().catch(() => null);
      if (!rawBody || typeof rawBody !== "object") {
        return { response: jsonErr("Invalid user payload", 400) };
      }
      if (!admin) {
        if (Array.isArray(rawBody)) {
          return { response: jsonErr("Bulk user registration is not allowed", 400) };
        }
        const sanitized = {
          ...rawBody,
          status: "user",
          role: JSON.stringify(["user"]),
        };
        delete sanitized.roles;
        delete sanitized.id;
        const nextReq = new Request(request.url, {
          method,
          headers: request.headers,
          body: JSON.stringify(sanitized),
        });
        return { request: nextReq, session, cacheable: false };
      }
      return { request, session, cacheable: false };
    }

    if (!session) return { response: jsonErr("Authentication required", 401) };

    if (method === "DELETE") {
      if (!admin) return { response: jsonErr("Forbidden: use /api/gdpr/delete-account", 403) };
      return { request, session, cacheable: false };
    }

    if (!admin) {
      const targetId = getStrictSingleEqParam(url.searchParams, "id");
      if (!targetId || String(targetId) !== String(session.uid)) {
        return { response: jsonErr("Forbidden: cannot access or modify another user", 403) };
      }
      if (method === "PATCH") {
        const rawBody = await request.clone().json().catch(() => null);
        if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
          return { response: jsonErr("Invalid profile update payload", 400) };
        }
        const cleaned = { ...rawBody };
        delete cleaned.status;
        delete cleaned.role;
        delete cleaned.roles;
        delete cleaned.id;
        delete cleaned.password_hash;
        const nextReq = new Request(request.url, {
          method,
          headers: request.headers,
          body: JSON.stringify(cleaned),
        });
        return { request: nextReq, session, cacheable: false };
      }
    }
    return { request, session, cacheable: false };
  }

  // 4. Orders table — legacy direct POST is BLOCKED for non-admins (must use POST /api/orders)
  // In PRE_LAUNCH_MODE, order creation is blocked for ALL users including administrators.
  if (table === "orders_in_progress") {
    if (
      method === "POST" &&
      String(env?.PRE_LAUNCH_MODE || "").toLowerCase() === "true"
    ) {
      return {
        response: new Response(
          JSON.stringify({
            error:
              "Al-Warda is currently in pre-launch testing and is not accepting orders or payments.",
            code: "PRE_LAUNCH_ORDERS_DISABLED",
          }),
          {
            status: 503,
            headers: { "Content-Type": "application/json; charset=utf-8" },
          },
        ),
      };
    }
    if (method === "GET" || method === "HEAD") {
      if (!session) return { response: jsonErr("Authentication required", 401) };
      if (!admin) {
        const targetUid = getStrictSingleEqParam(url.searchParams, "user_id");
        if (!targetUid || String(targetUid) !== String(session.uid)) {
          return { response: jsonErr("Forbidden: cannot access another customer's orders", 403) };
        }
      }
      return { request, session, cacheable: false };
    }

    if (method === "POST") {
      if (!admin) {
        return {
          response: jsonErr(
            "Direct order creation via REST proxy is disabled; use POST /api/orders",
            403,
          ),
        };
      }
      return { request, session, cacheable: false };
    }

    if (!session) return { response: jsonErr("Authentication required", 401) };
    if (!admin) {
      return {
        response: jsonErr("Forbidden: customers cannot modify order or payment status", 403),
      };
    }
    return { request, session, cacheable: false };
  }

  // 5. Cart & Favorites tables (strictly owner-scoped)
  if (table === "cart" || table === "favorites") {
    if (!session) return { response: jsonErr("Authentication required", 401) };
    if (!admin) {
      if (method === "POST") {
        const rawBody = await request.clone().json().catch(() => null);
        if (!rawBody || typeof rawBody !== "object") {
          return { response: jsonErr(`Invalid ${table} payload`, 400) };
        }
        const bindOwner = (row) => ({ ...row, user_id: session.uid });
        const bound = Array.isArray(rawBody) ? rawBody.map(bindOwner) : bindOwner(rawBody);
        const nextReq = new Request(request.url, {
          method,
          headers: request.headers,
          body: JSON.stringify(bound),
        });
        return { request: nextReq, session, cacheable: false };
      }
      const targetUid = getStrictSingleEqParam(url.searchParams, "user_id");
      if (!targetUid || String(targetUid) !== String(session.uid)) {
        return { response: jsonErr(`Forbidden: cannot access another customer's ${table}`, 403) };
      }
    }
    return { request, session, cacheable: false };
  }

  // 6. Inquiries table
  if (table === "inquiries") {
    if (method === "POST") {
      return { request, session, cacheable: false };
    }
    if (!session) return { response: jsonErr("Authentication required", 401) };
    if (!admin) {
      return { response: jsonErr("Forbidden: admin privileges required", 403) };
    }
    return { request, session, cacheable: false };
  }

  return { response: jsonErr("Forbidden", 403) };
}
