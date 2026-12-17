import {
  fromBase64Url,
  getSessionSecret,
  hmacSha256,
  timingSafeEqual,
  toBase64Url,
} from "./authGuard.js";
import {
  applyCouponsToCart,
  isTestOneCentCode,
  normalizeCouponCodes,
} from "../utils/coupons.js";
import {
  getPersonalCouponStatus,
  isPriceAffectingCoupon,
  isWheelCoupon,
  WHEEL_CAMPAIGN_ID,
  WHEEL_COUPON_CODE_PREFIX,
  WHEEL_COUPON_TTL_HOURS,
  WHEEL_COUPON_TTL_MS,
  WHEEL_SEGMENTS,
  WHEEL_SPIN_TOKEN_TTL_MS,
} from "../utils/fortuneWheel.js";

export const WHEEL_SPIN_COOKIE_NAME = "alwarda_wheel_spin";

function randomInt(maxExclusive) {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % maxExclusive;
}

function randomCodeSuffix(length = 6) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function generateUuidLike() {
  if (typeof crypto?.randomUUID === "function") return crypto.randomUUID();
  return randomCodeSuffix(16);
}

export async function signWheelSpinToken(segmentIndex, env) {
  const secret = getSessionSecret(env);
  if (!secret) throw new Error("SESSION_SECRET is not configured");
  const idx = Number(segmentIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= WHEEL_SEGMENTS.length) {
    throw new Error("Invalid wheel segment index");
  }
  const now = Date.now();
  const payload = {
    t: "wheel_spin",
    jti: generateUuidLike(),
    segmentIndex: idx,
    percent: WHEEL_SEGMENTS[idx],
    iat: now,
    exp: now + WHEEL_SPIN_TOKEN_TTL_MS,
  };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSha256(secret, payloadB64);
  return { token: `${payloadB64}.${sig}`, payload };
}

export async function verifyWheelSpinToken(token, env) {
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
    const json = new TextDecoder().decode(fromBase64Url(payloadB64));
    const payload = JSON.parse(json);
    if (payload?.t !== "wheel_spin") return null;
    if (!Number.isInteger(payload.segmentIndex)) return null;
    const expectedPercent = WHEEL_SEGMENTS[payload.segmentIndex];
    if (!expectedPercent || Number(payload.percent) !== expectedPercent) return null;
    if (!payload.exp || Date.now() > Number(payload.exp)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function extractWheelSpinCookie(request) {
  const cookieHeader = request?.headers?.get("cookie") || "";
  const match = new RegExp(`(?:^|;\\s*)${WHEEL_SPIN_COOKIE_NAME}=([^;]+)`).exec(cookieHeader);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

export function buildWheelSpinCookieHeader(token, isHttps) {
  const maxAge = Math.floor(WHEEL_SPIN_TOKEN_TTL_MS / 1000);
  return `${WHEEL_SPIN_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps ? "; Secure" : ""}`;
}

export function clearWheelSpinCookieHeader(isHttps) {
  return `${WHEEL_SPIN_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps ? "; Secure" : ""}`;
}

export async function createWheelSpinResult({ env }) {
  const segmentIndex = randomInt(WHEEL_SEGMENTS.length);
  const { token, payload } = await signWheelSpinToken(segmentIndex, env);
  return {
    ok: true,
    segmentIndex: payload.segmentIndex,
    percent: payload.percent,
    spinToken: token,
    ttlHours: WHEEL_COUPON_TTL_HOURS,
    expiresAt: new Date(payload.exp).toISOString(),
  };
}

function couponBelongsToUser(coupon, userId) {
  if (!coupon?.action || !userId) return false;
  const target = coupon.action.target || {};
  return (
    target.applyToAll === false &&
    Array.isArray(target.userIds) &&
    target.userIds.includes(userId)
  );
}

export async function fetchPersonalCouponsForUser({
  graphqlUrl,
  adminSecret,
  userId,
  now = Date.now(),
}) {
  if (!graphqlUrl || !adminSecret || !userId) return [];
  const res = await fetch(graphqlUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-hasura-admin-secret": adminSecret,
    },
    body: JSON.stringify({
      query: `query ListCouponsForUser {
        coupons(order_by: { created_at: desc }, limit: 500) {
          id created_at starts_at ends_at code name action
        }
      }`,
    }),
  });
  if (!res.ok) return [];
  const json = await res.json().catch(() => null);
  const rows = Array.isArray(json?.data?.coupons) ? json.data.coupons : [];
  return rows
    .filter((c) => couponBelongsToUser(c, userId))
    .map((c) => ({
      ...c,
      status: getPersonalCouponStatus(c, userId, now),
      isWheel: isWheelCoupon(c),
      isPriceAffecting: isPriceAffectingCoupon(c, userId, now),
    }));
}

export async function isNewlyRegisteredUser({
  graphqlUrl,
  adminSecret,
  userId,
  maxAgeMs = 10 * 60 * 1000,
}) {
  if (!graphqlUrl || !adminSecret || !userId) return false;
  try {
    const res = await fetch(graphqlUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-hasura-admin-secret": adminSecret,
      },
      body: JSON.stringify({
        query: `query CheckUserCreatedAt($id: uuid!) {
          app_user(where: { id: { _eq: $id } }, limit: 1) { id created_at }
        }`,
        variables: { id: userId },
      }),
    });
    if (!res.ok) return false;
    const json = await res.json().catch(() => null);
    const createdAt = json?.data?.app_user?.[0]?.created_at;
    if (!createdAt) return false;
    const ageMs = Date.now() - new Date(createdAt).getTime();
    return Number.isFinite(ageMs) && ageMs >= -60_000 && ageMs <= maxAgeMs;
  } catch {
    return false;
  }
}

export async function claimWheelCouponForUser({
  userId,
  spinToken,
  env,
  graphqlUrl,
  adminSecret,
}) {
  if (!userId || !spinToken || !graphqlUrl || !adminSecret) {
    return { claimed: false, reason: "missing_params", coupon: null };
  }
  const verified = await verifyWheelSpinToken(spinToken, env);
  if (!verified) {
    return { claimed: false, reason: "invalid_or_expired_token", coupon: null };
  }

  // Ensure a user can only ever receive one wheel welcome coupon
  const existing = await fetchPersonalCouponsForUser({ graphqlUrl, adminSecret, userId });
  const existingWheel = existing.find((c) => isWheelCoupon(c));
  if (existingWheel) {
    return { claimed: false, reason: "already_claimed", coupon: existingWheel };
  }

  const now = Date.now();
  const startsAt = new Date(now).toISOString();
  const endsAt = new Date(now + WHEEL_COUPON_TTL_MS).toISOString();
  const percent = Number(verified.percent);
  const code = `${WHEEL_COUPON_CODE_PREFIX}${percent}-${randomCodeSuffix(6)}`;
  const action = {
    type: "percent",
    percent,
    personal: true,
    campaign: WHEEL_CAMPAIGN_ID,
    ttlHours: WHEEL_COUPON_TTL_HOURS,
    usageType: "single",
    maxUses: 1,
    usedCount: 0,
    usedByUsers: [],
    target: {
      applyToAll: false,
      userIds: [userId],
    },
  };

  const insRes = await fetch(graphqlUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-hasura-admin-secret": adminSecret,
    },
    body: JSON.stringify({
      query: `mutation InsertWheelCoupon($obj: coupons_insert_input!) {
        insert_coupons_one(object: $obj) {
          id created_at starts_at ends_at code name action
        }
      }`,
      variables: {
        obj: {
          code,
          name: `Golden Wheel -${percent}%`,
          starts_at: startsAt,
          ends_at: endsAt,
          action,
        },
      },
    }),
  });
  const insJson = insRes.ok ? await insRes.json().catch(() => null) : null;
  const created = insJson?.data?.insert_coupons_one || null;
  if (!created?.id) {
    return { claimed: false, reason: "insert_failed", coupon: null };
  }

  return {
    claimed: true,
    coupon: {
      ...created,
      status: "active",
      isWheel: true,
      isPriceAffecting: true,
    },
  };
}

export async function resolveAndValidateOrderCoupons({
  graphqlUrl,
  adminSecret,
  couponCodes = [],
  couponCode = null,
  itemsSubtotal = 0,
  shippingCost = 0,
  user = null,
  language = "en",
}) {
  const codes = normalizeCouponCodes(couponCodes, couponCode);
  if (codes.length === 0) {
    return {
      ok: true,
      codes: [],
      couponDocs: [],
      applied: [],
      discount: 0,
      shippingWaived: 0,
      effectiveShipping: shippingCost,
      finalTotal: Number(Math.max(0, itemsSubtotal + shippingCost).toFixed(2)),
      isFreeShipping: false,
      isTestOneCent: false,
      snapshots: [],
    };
  }

  const realCodes = codes.filter((c) => !isTestOneCentCode(c));
  let dbCoupons = [];
  if (realCodes.length > 0) {
    const res = await fetch(graphqlUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-hasura-admin-secret": adminSecret,
      },
      body: JSON.stringify({
        query: `query LookupCoupons($codes: [String!]!) {
          coupons(where: { code: { _in: $codes } }) {
            id code name starts_at ends_at action
          }
        }`,
        variables: { codes: realCodes },
      }),
    });
    const json = res.ok ? await res.json().catch(() => null) : null;
    dbCoupons = Array.isArray(json?.data?.coupons) ? json.data.coupons : [];
  }

  const byCode = new Map(dbCoupons.map((c) => [String(c.code || "").trim().toUpperCase(), c]));
  const orderedCoupons = [];
  for (const code of codes) {
    const found =
      byCode.get(code) ||
      (isTestOneCentCode(code)
        ? {
            id: "builtin-test-001",
            code,
            name: "Test €0.01",
            action: { type: "test_one_cent", applyToShipping: true, usageType: "unlimited" },
          }
        : null);
    if (!found) {
      return { ok: false, status: 400, error: `Coupon not found: ${code}` };
    }
    orderedCoupons.push(found);
  }

  const result = applyCouponsToCart({
    coupons: orderedCoupons,
    itemsSubtotal,
    shippingCost,
    user,
    language,
  });

  if (result.errors.length > 0) {
    return {
      ok: false,
      status: 400,
      error: result.errors[0].error || "Invalid coupon",
    };
  }

  const snapshots = result.applied.map((item) => ({
    id: item.coupon.id,
    code: item.code,
    name: item.coupon.name || "",
    deductionEur: item.deduction,
    isFreeShipping: Boolean(item.isFreeShipping),
    isTestOneCent: Boolean(item.isTestOneCent),
    percent: item.coupon?.action?.type === "percent" ? Number(item.coupon.action.percent) || 0 : null,
  }));

  return {
    ok: true,
    codes,
    couponDocs: result.applied.map((a) => a.coupon),
    ...result,
    snapshots,
  };
}

export async function redeemAppliedCoupons({
  graphqlUrl,
  adminSecret,
  coupons = [],
  userId = null,
}) {
  if (!graphqlUrl || !adminSecret || !Array.isArray(coupons) || coupons.length === 0) return;
  for (const item of coupons) {
    const id = item?.id;
    if (!id || id === "builtin-test-001") continue;
    try {
      const lookupRes = await fetch(graphqlUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hasura-admin-secret": adminSecret,
        },
        body: JSON.stringify({
          query: `query GetCouponForRedeem($id: uuid!) {
            coupons_by_pk(id: $id) { id action }
          }`,
          variables: { id },
        }),
      });
      const lookupJson = lookupRes.ok ? await lookupRes.json().catch(() => null) : null;
      const current = lookupJson?.data?.coupons_by_pk;
      if (!current) continue;
      const action = current.action || {};
      const usedByUsers = Array.isArray(action.usedByUsers) ? [...action.usedByUsers] : [];
      if (userId && usedByUsers.includes(userId)) {
        // Already redeemed by this user (idempotent retry guard)
        continue;
      }
      if (userId) usedByUsers.push(userId);
      const nextAction = {
        ...action,
        usedCount: (Number(action.usedCount) || 0) + 1,
        usedByUsers,
      };
      await fetch(graphqlUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hasura-admin-secret": adminSecret,
        },
        body: JSON.stringify({
          query: `mutation RedeemCoupon($id: uuid!, $action: jsonb!) {
            update_coupons_by_pk(pk_columns: { id: $id }, _set: { action: $action }) { id }
          }`,
          variables: { id, action: nextAction },
        }),
      }).catch(() => {});
    } catch {
      // Best-effort redemption
    }
  }
}
