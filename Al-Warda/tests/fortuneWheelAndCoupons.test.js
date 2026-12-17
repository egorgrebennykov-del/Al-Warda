import test from "node:test";
import assert from "node:assert/strict";
import {
  applyPercentDiscounts,
  computeWheelRotation,
  getPersonalCouponStatus,
  isPriceAffectingCoupon,
  segmentIndexAtRotation,
  WHEEL_COUPON_TTL_HOURS,
  WHEEL_COUPON_TTL_MS,
  WHEEL_SEGMENTS,
} from "../utils/fortuneWheel.js";
import { applyCouponsToCart, normalizeCouponCodes } from "../utils/coupons.js";
import {
  isNewlyRegisteredUser,
  signWheelSpinToken,
  verifyWheelSpinToken,
} from "../server/promoCouponsService.js";

test("WHEEL_SEGMENTS has 5x -10%, 3x -15%, 2x -20%, 1x -25%", () => {
  const counts = WHEEL_SEGMENTS.reduce((acc, pct) => {
    acc[pct] = (acc[pct] || 0) + 1;
    return acc;
  }, {});
  assert.equal(WHEEL_SEGMENTS.length, 11);
  assert.equal(counts[10], 5);
  assert.equal(counts[15], 3);
  assert.equal(counts[20], 2);
  assert.equal(counts[25], 1);
  assert.equal(WHEEL_COUPON_TTL_HOURS, 24);
  assert.equal(WHEEL_COUPON_TTL_MS, 24 * 60 * 60 * 1000);
});

test("computeWheelRotation lands pointer accurately on target segment", () => {
  let rot = 0;
  for (let i = 0; i < WHEEL_SEGMENTS.length; i++) {
    rot = computeWheelRotation(rot, i, 0.5, 6);
    assert.equal(segmentIndexAtRotation(rot), i);
  }
});

test("signWheelSpinToken and verifyWheelSpinToken roundtrip and reject tampering", async () => {
  const env = { SESSION_SECRET: "test-wheel-secret-0123456789abcdef" };
  const { token, payload } = await signWheelSpinToken(5, env);
  assert.equal(payload.percent, 25);
  const verified = await verifyWheelSpinToken(token, env);
  assert.equal(verified?.segmentIndex, 5);
  assert.equal(verified?.percent, 25);

  const tampered = `${token.slice(0, -4)}AAAA`;
  assert.equal(await verifyWheelSpinToken(tampered, env), null);
});

test("applyCouponsToCart applies single and multiple coupons and recalculates when removed", () => {
  const user = { id: "user-1", status: "user", roles: ["user"] };
  const now = Date.now();
  const c10 = {
    id: "c-10",
    code: "SPIN-10-ABC",
    starts_at: new Date(now - 1000).toISOString(),
    ends_at: new Date(now + 72 * 3600 * 1000).toISOString(),
    action: {
      type: "percent",
      percent: 10,
      personal: true,
      usageType: "single",
      usedCount: 0,
      usedByUsers: [],
      target: { applyToAll: false, userIds: ["user-1"] },
    },
  };
  const c5 = {
    id: "c-5",
    code: "PROMO5",
    action: { type: "percent", percent: 5, usageType: "unlimited" },
  };

  // €100 item with -10% coupon -> €90 total without shipping
  const single = applyCouponsToCart({
    coupons: [c10],
    itemsSubtotal: 100,
    shippingCost: 0,
    user,
    language: "ru",
  });
  assert.equal(single.discount, 10);
  assert.equal(single.finalTotal, 90);
  assert.equal(applyPercentDiscounts(100, [10]), 90);

  // Two coupons: promo -5% (100 -> 95) then personal -10% (95 -> 85.50)
  const multi = applyCouponsToCart({
    coupons: [c10, c5],
    itemsSubtotal: 100,
    shippingCost: 5,
    user,
    language: "ru",
  });
  assert.equal(multi.discount, 14.5);
  assert.equal(multi.finalTotal, 90.5);

  // Removing c10 recalculates to only c5
  const afterRemove = applyCouponsToCart({
    coupons: [c5],
    itemsSubtotal: 100,
    shippingCost: 5,
    user,
    language: "ru",
  });
  assert.equal(afterRemove.discount, 5);
  assert.equal(afterRemove.finalTotal, 100);
});

test("personal coupon status expires after 72h and hides from price display", () => {
  const now = Date.now();
  const activeCoupon = {
    id: "w-1",
    code: "SPIN-15-XYZ",
    starts_at: new Date(now - 1000).toISOString(),
    ends_at: new Date(now + 10000).toISOString(),
    action: {
      type: "percent",
      percent: 15,
      personal: true,
      usageType: "single",
      usedCount: 0,
      usedByUsers: [],
      target: { applyToAll: false, userIds: ["u1"] },
    },
  };
  assert.equal(getPersonalCouponStatus(activeCoupon, "u1", now), "active");
  assert.equal(isPriceAffectingCoupon(activeCoupon, "u1", now), true);

  const expiredCoupon = {
    ...activeCoupon,
    ends_at: new Date(now - 1).toISOString(),
  };
  assert.equal(getPersonalCouponStatus(expiredCoupon, "u1", now), "expired");
  assert.equal(isPriceAffectingCoupon(expiredCoupon, "u1", now), false);

  assert.deepEqual(normalizeCouponCodes([" a ", "b", "A"], "c"), ["A", "B", "C"]);
});

test("isNewlyRegisteredUser allows only freshly created accounts and rejects existing ones", async () => {
  const originalFetch = globalThis.fetch;
  try {
    // Existing account created 2 hours ago -> rejected
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          data: {
            app_user: [{ id: "u-old", created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString() }],
          },
        }),
        { status: 200 },
      );
    assert.equal(
      await isNewlyRegisteredUser({ graphqlUrl: "https://example.test/v1", adminSecret: "sec", userId: "u-old" }),
      false,
    );

    // Fresh account created 15 seconds ago -> allowed
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          data: {
            app_user: [{ id: "u-new", created_at: new Date(Date.now() - 15_000).toISOString() }],
          },
        }),
        { status: 200 },
      );
    assert.equal(
      await isNewlyRegisteredUser({ graphqlUrl: "https://example.test/v1", adminSecret: "sec", userId: "u-new" }),
      true,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
