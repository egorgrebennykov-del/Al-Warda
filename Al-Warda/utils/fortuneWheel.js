// Shared constants & helpers for the "Golden Wheel" (Колесо фортуны) welcome promotion.
// Used by both the browser (FortuneWheel.jsx, UserCouponsContext.jsx) and the
// Cloudflare Worker (server/promoCouponsService.js) so segment layout, coupon
// lifetime and price-discount rules stay identical on both sides.

export const WHEEL_CAMPAIGN_ID = "golden_wheel_welcome";
export const WHEEL_COUPON_CODE_PREFIX = "SPIN-";
export const WHEEL_COUPON_TTL_HOURS = 24;
export const WHEEL_COUPON_TTL_MS = WHEEL_COUPON_TTL_HOURS * 60 * 60 * 1000;
// A spin result (signed token) can be claimed by registering within 7 days.
export const WHEEL_SPIN_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// 11 sections around the wheel, clockwise starting at 12 o'clock:
// -10% x5, -15% x3, -20% x2, -25% x1 (the single highlighted jackpot section).
export const WHEEL_SEGMENTS = Object.freeze([10, 15, 10, 20, 10, 25, 10, 15, 20, 10, 15]);
export const WHEEL_SEGMENT_ANGLE = 360 / WHEEL_SEGMENTS.length;
export const WHEEL_JACKPOT_PERCENT = 25;

export function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function isWheelCoupon(coupon) {
  return coupon?.action?.campaign === WHEEL_CAMPAIGN_ID;
}

function toTime(value) {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

/**
 * Returns "active" | "used" | "expired" | "scheduled" for a coupon owned by `userId`.
 */
export function getPersonalCouponStatus(coupon, userId, now = Date.now()) {
  if (!coupon) return "expired";
  const act = coupon.action || {};
  const startsAt = toTime(coupon.starts_at);
  const endsAt = toTime(coupon.ends_at);
  const usedByUsers = Array.isArray(act.usedByUsers) ? act.usedByUsers : [];
  const usageType = act.usageType || (act.maxUses === 1 ? "single" : "unlimited");
  if (
    coupon.usedByMe === true ||
    (userId && usedByUsers.includes(userId) && usageType === "single") ||
    (usageType === "single" && Number(act.usedCount) >= 1)
  ) {
    return "used";
  }
  if (endsAt !== null && endsAt <= now) return "expired";
  if (startsAt !== null && startsAt > now) return "scheduled";
  return "active";
}

/**
 * A coupon changes the *displayed* catalog price only when it is a personal,
 * currently active percent discount on products (no shipping, no minimum order).
 */
export function isPriceAffectingCoupon(coupon, userId, now = Date.now()) {
  if (!coupon?.action) return false;
  const act = coupon.action;
  if (act.type !== "percent") return false;
  const percent = Number(act.percent);
  if (!Number.isFinite(percent) || percent <= 0 || percent >= 100) return false;
  if (act.applyToShipping === true || act.applyScope === "with_shipping") return false;
  if (act.minAmount != null && act.minAmount !== "" && Number(act.minAmount) > 0) return false;
  if (act.maxAmount != null && act.maxAmount !== "" && Number(act.maxAmount) > 0) return false;
  return getPersonalCouponStatus(coupon, userId, now) === "active";
}

/**
 * Applies a list of percent discounts sequentially (same order the checkout
 * applies them) to a single EUR price.
 */
export function applyPercentDiscounts(price, percents = []) {
  let value = Number(price) || 0;
  for (const p of percents) {
    const pct = Math.min(100, Math.max(0, Number(p) || 0));
    value -= (value * pct) / 100;
  }
  return round2(Math.max(0, value));
}

/**
 * Target clockwise wheel rotation (deg) so that the pointer at 12 o'clock
 * lands inside `segmentIndex` at relative offset `offset` (0..1).
 */
export function computeWheelRotation(currentRotation, segmentIndex, offset = 0.5, fullTurns = 6) {
  const theta = (segmentIndex + offset) * WHEEL_SEGMENT_ANGLE;
  const desiredMod = (360 - theta + 360) % 360;
  const currentMod = ((currentRotation % 360) + 360) % 360;
  const delta = (desiredMod - currentMod + 360) % 360;
  return currentRotation + fullTurns * 360 + delta;
}

/** Inverse of computeWheelRotation: which segment sits under the pointer. */
export function segmentIndexAtRotation(rotation) {
  const theta = ((360 - (((rotation % 360) + 360) % 360)) + 360) % 360;
  return Math.floor(theta / WHEEL_SEGMENT_ANGLE) % WHEEL_SEGMENTS.length;
}
