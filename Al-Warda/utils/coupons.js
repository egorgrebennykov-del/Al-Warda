import { restUrl } from "./restBase.js";

const TABLE_URL = restUrl("coupons");
const headers = {
  apikey: "",
  Authorization: "",
  "Content-Type": "application/json",
};

export async function getAllCoupons() {
  try {
    const response = await fetch(
      `${TABLE_URL}?select=*&order=created_at.desc`,
      {
        headers,
      },
    );
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.warn("Error fetching coupons:", err);
    return [];
  }
}

export function isTestOneCentCode(code) {
  const clean = String(code || "").trim().toUpperCase();
  return clean === "TEST" || clean === "ТЕСТ";
}

export async function getCouponByCode(code) {
  if (!code || typeof code !== "string") return null;
  const cleanCode = code.trim().toUpperCase();
  try {
    const response = await fetch(
      `${TABLE_URL}?select=*&code=eq.${encodeURIComponent(cleanCode)}&limit=1`,
      { headers },
    );
    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data) && data.length > 0) return data[0];
    }
  } catch (err) {
    console.warn("Error fetching coupon by code:", err);
  }
  if (isTestOneCentCode(cleanCode)) {
    return {
      id: "builtin-test-001",
      code: cleanCode,
      name: "Test €0.01",
      action: { type: "test_one_cent", applyToShipping: true, usageType: "unlimited" },
    };
  }
  return null;
}

export async function createCoupon({ code, name, starts_at, ends_at, action }) {
  const response = await fetch(TABLE_URL, {
    method: "POST",
    headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify({
      code: code.trim().toUpperCase(),
      name: name ? name.trim() : "",
      starts_at: starts_at || new Date().toISOString(),
      ends_at: ends_at || null,
      action: action || { type: "percent", percent: 10 },
    }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.message || "Failed to create coupon");
  }
  return (await response.json())[0];
}

export async function deleteCoupon(couponId) {
  const response = await fetch(
    `${TABLE_URL}?id=eq.${encodeURIComponent(couponId)}`,
    {
      method: "DELETE",
      headers,
    },
  );
  if (!response.ok) {
    throw new Error("Failed to delete coupon");
  }
  return true;
}

/**
 * Validates whether a coupon can be applied to a given cart state.
 * Returns { valid: boolean, error?: string, deduction: number, isFreeShipping: boolean, discountText?: string }
 */
export function validateCouponForCart({
  coupon,
  itemsSubtotal = 0,
  shippingCost = 0,
  user = null,
  language = "ru",
}) {
  if (!coupon || !coupon.action) {
    return {
      valid: false,
      error: language === "ru" ? "Купон не найден" : "Coupon not found",
      deduction: 0,
    };
  }

  const now = new Date();
  if (coupon.starts_at && new Date(coupon.starts_at) > now) {
    return {
      valid: false,
      error:
        language === "ru"
          ? "Срок действия купона еще не наступил"
          : "Coupon is not active yet",
      deduction: 0,
    };
  }

  if (coupon.ends_at && new Date(coupon.ends_at) < now) {
    return {
      valid: false,
      error:
        language === "ru" ? "Срок действия купона истек" : "Coupon has expired",
      deduction: 0,
    };
  }

  const act = coupon.action || {};

  // Security compliance: restrict public 100% test coupons (e.g. TEST / ТЕСТ) to privileged accounts only
  const normalizedCode = String(coupon.code || "").trim().toUpperCase();
  const isTestCode = isTestOneCentCode(normalizedCode) || act.type === "test_one_cent";
  const isPrivilegedAccount =
    user?.status === "privileged" ||
    user?.status === "priveleged" ||
    user?.role === "privileged" ||
    (Array.isArray(user?.roles) &&
      (user.roles.includes("admin") || user.roles.includes("developer") || user.roles.includes("privileged")));
  if (
    !isPrivilegedAccount &&
    (isTestCode ||
      (act.type === "percent" && Number(act.percent) >= 100))
  ) {
    return {
      valid: false,
      error:
        language === "ru"
          ? "Тестовый купон недоступен для обычных заказов"
          : "Test coupon is not available for public orders",
      deduction: 0,
    };
  }

  // Privileged TEST / ТЕСТ promo code: reduce any order total (including shipping) to €0.01
  if (isPrivilegedAccount && isTestCode) {
    const itemDeduction = Number(Math.max(0, itemsSubtotal - 0.01).toFixed(2));
    return {
      valid: true,
      deduction: itemDeduction,
      isFreeShipping: false,
      isTestOneCent: true,
      applyWithShipping: true,
      discountDescription:
        language === "ru"
          ? "Тестовый промокод — итого 0.01 €"
          : "Test promo — total €0.01",
      action: act,
    };
  }

  // Check target audience
  const target = act.target || {};
  if (
    target.applyToAll === false &&
    Array.isArray(target.userIds) &&
    target.userIds.length > 0
  ) {
    if (!user || !user.id || !target.userIds.includes(user.id)) {
      return {
        valid: false,
        error:
          language === "ru"
            ? "Этот купон недоступен для вашего аккаунта"
            : "This coupon is not available for your account",
        deduction: 0,
      };
    }
  }

  // Check usage limit (single / limited / unlimited)
  const usageType =
    act.usageType || (act.maxUses === 1 ? "single" : "unlimited");
  const usedCount = Number(act.usedCount) || 0;
  const usedByUsers = Array.isArray(act.usedByUsers) ? act.usedByUsers : [];

  if (usageType === "single") {
    if (usedCount >= 1) {
      return {
        valid: false,
        error:
          language === "ru"
            ? "Этот купон одноразовый и уже был использован"
            : "This single-use coupon has already been used",
        deduction: 0,
      };
    }
    if (user && user.id && usedByUsers.includes(user.id)) {
      return {
        valid: false,
        error:
          language === "ru"
            ? "Вы уже использовали этот купон"
            : "You have already used this coupon",
        deduction: 0,
      };
    }
  } else if (usageType === "limited") {
    const maxUses = Number(act.maxUses) || 1;
    if (usedCount >= maxUses) {
      return {
        valid: false,
        error:
          language === "ru"
            ? `Лимит использований данного купона исчерпан (максимум ${maxUses})`
            : `This coupon's usage limit has been reached (max ${maxUses})`,
        deduction: 0,
      };
    }
  }

  const applyWithShipping = Boolean(
    act.applyToShipping === true || act.applyScope === "with_shipping",
  );
  const baseOrderAmount = applyWithShipping
    ? itemsSubtotal + shippingCost
    : itemsSubtotal;

  // Check minimum purchase amount
  if (act.minAmount != null && act.minAmount !== "") {
    const min = Number(act.minAmount);
    if (!isNaN(min) && min > 0 && baseOrderAmount < min) {
      return {
        valid: false,
        error:
          language === "ru"
            ? `Минимальная сумма заказа для этого купона: ${min.toFixed(2)} €`
            : `Minimum order amount for this coupon is ${min.toFixed(2)} €`,
        deduction: 0,
      };
    }
  }

  // Calculate deduction from the total order amount
  let deduction = 0;
  let isFreeShipping = false;
  let discountDescription = "";

  if (act.type === "free_shipping") {
    isFreeShipping = true;
    deduction = shippingCost;
    discountDescription =
      language === "ru"
        ? `Бесплатная доставка (экономия ${shippingCost.toFixed(2)} €)`
        : `Free Shipping (save ${shippingCost.toFixed(2)} €)`;
  } else if (act.type === "percent") {
    const percent = Math.min(100, Math.max(0, Number(act.percent) || 0));
    const raw = (baseOrderAmount * percent) / 100;
    const max = Number(act.maxAmount);
    deduction = !isNaN(max) && max > 0 ? Math.min(raw, max) : raw;
    deduction = Math.min(deduction, itemsSubtotal + shippingCost);
    discountDescription =
      language === "ru"
        ? `Скидка ${percent}% (-${deduction.toFixed(2)} €)${applyWithShipping ? " (с доставкой)" : ""}`
        : `Discount ${percent}% (-${deduction.toFixed(2)} €)${applyWithShipping ? " (with shipping)" : ""}`;
  } else if (act.type === "fixed") {
    const fixed = Math.max(0, Number(act.amount) || 0);
    deduction = Math.min(fixed, baseOrderAmount);
    discountDescription =
      language === "ru"
        ? `Скидка ${fixed.toFixed(2)} €${applyWithShipping ? " (с доставкой)" : ""}`
        : `Discount ${fixed.toFixed(2)} €${applyWithShipping ? " (with shipping)" : ""}`;
  } else if (act.type === "gift") {
    deduction = 0;
    const giftTitle =
      act.gift?.name || act.name || (language === "ru" ? "Подарок" : "Gift");
    discountDescription = `🎁 ${giftTitle}`;
  }

  return {
    valid: true,
    deduction,
    isFreeShipping,
    applyWithShipping,
    discountDescription,
    action: act,
  };
}

export const MAX_COUPONS_PER_ORDER = 5;

function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function normalizeCouponCodes(codes = [], singleCode = null) {
  const list = [];
  const push = (raw) => {
    const clean = String(raw || "").trim().toUpperCase();
    if (clean && clean.length <= 64 && !list.includes(clean)) list.push(clean);
  };
  if (Array.isArray(codes)) codes.forEach(push);
  if (singleCode) push(singleCode);
  return list.slice(0, MAX_COUPONS_PER_ORDER);
}

/**
 * Applies several coupons to one order (used identically by Checkout.jsx and the Worker).
 * Order of application: regular promo codes -> personal coupons -> free shipping.
 * Percent coupons are applied sequentially on the remaining amount.
 * The privileged TEST coupon is exclusive (total becomes €0.01).
 *
 * Returns {
 *   applied: [{ coupon, code, deduction, isFreeShipping, isTestOneCent, discountDescription, applyWithShipping }],
 *   errors: [{ code, error }],
 *   discount,          // money discount (excluding waived shipping)
 *   shippingWaived,    // shipping amount removed by free-shipping / TEST coupons
 *   effectiveShipping, // shipping charged after coupons
 *   itemsAfterDiscount,
 *   finalTotal,
 *   isFreeShipping, isTestOneCent
 * }
 */
export function applyCouponsToCart({
  coupons = [],
  itemsSubtotal = 0,
  shippingCost = 0,
  user = null,
  language = "ru",
}) {
  const subtotal = roundMoney(itemsSubtotal);
  const shipping = roundMoney(shippingCost);
  const errors = [];
  const applied = [];
  const seen = new Set();
  const unique = [];
  for (const c of Array.isArray(coupons) ? coupons : []) {
    const code = String(c?.code || "").trim().toUpperCase();
    if (!c || !code || seen.has(code)) continue;
    seen.add(code);
    unique.push(c);
  }

  const base = {
    applied,
    errors,
    discount: 0,
    shippingWaived: 0,
    effectiveShipping: shipping,
    itemsAfterDiscount: subtotal,
    finalTotal: roundMoney(subtotal + shipping),
    isFreeShipping: false,
    isTestOneCent: false,
  };
  if (unique.length === 0) return base;

  // Exclusive privileged TEST coupon
  for (const coupon of unique) {
    const v = validateCouponForCart({ coupon, itemsSubtotal: subtotal, shippingCost: shipping, user, language });
    if (v.valid && v.isTestOneCent) {
      const discount = roundMoney(Math.max(0, subtotal - 0.01));
      applied.push({
        coupon,
        code: coupon.code,
        deduction: discount,
        isFreeShipping: false,
        isTestOneCent: true,
        applyWithShipping: true,
        discountDescription: v.discountDescription,
      });
      return {
        ...base,
        discount,
        shippingWaived: shipping,
        effectiveShipping: 0,
        itemsAfterDiscount: 0.01,
        finalTotal: 0.01,
        isTestOneCent: true,
      };
    }
  }

  const rank = (c) => {
    const type = c?.action?.type;
    if (type === "free_shipping") return 2;
    return c?.action?.personal === true ? 1 : 0;
  };
  const ordered = unique
    .map((c, i) => ({ c, i }))
    .sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i)
    .map((x) => x.c);

  let remainingItems = subtotal;
  let remainingShipping = shipping;
  let discount = 0;
  let shippingWaived = 0;
  let isFreeShipping = false;

  for (const coupon of ordered) {
    const v = validateCouponForCart({
      coupon,
      itemsSubtotal: remainingItems,
      shippingCost: remainingShipping,
      user,
      language,
    });
    if (!v.valid) {
      errors.push({ code: coupon.code, error: v.error || "Invalid coupon" });
      continue;
    }
    if (v.isTestOneCent) continue;
    if (v.isFreeShipping) {
      const waived = roundMoney(remainingShipping);
      shippingWaived = roundMoney(shippingWaived + waived);
      remainingShipping = 0;
      isFreeShipping = true;
      applied.push({
        coupon,
        code: coupon.code,
        deduction: waived,
        isFreeShipping: true,
        isTestOneCent: false,
        applyWithShipping: false,
        discountDescription: v.discountDescription,
      });
      continue;
    }
    const d = roundMoney(Math.min(Number(v.deduction) || 0, remainingItems + remainingShipping));
    const fromItems = Math.min(d, remainingItems);
    const fromShipping = Math.min(roundMoney(d - fromItems), remainingShipping);
    remainingItems = roundMoney(remainingItems - fromItems);
    remainingShipping = roundMoney(remainingShipping - fromShipping);
    discount = roundMoney(discount + fromItems + fromShipping);
    applied.push({
      coupon,
      code: coupon.code,
      deduction: roundMoney(fromItems + fromShipping),
      isFreeShipping: false,
      isTestOneCent: false,
      applyWithShipping: Boolean(v.applyWithShipping),
      discountDescription: v.discountDescription,
    });
  }

  const effectiveShipping = roundMoney(shipping - shippingWaived);
  return {
    ...base,
    discount,
    shippingWaived,
    effectiveShipping,
    itemsAfterDiscount: remainingItems,
    finalTotal: roundMoney(Math.max(0, subtotal + effectiveShipping - discount)),
    isFreeShipping,
  };
}

/**
 * Increment coupon usage count and record user ID in Supabase.
 */
export async function redeemCoupon(couponId, userId = null) {
  if (!couponId) return null;
  try {
    const res = await fetch(
      `${TABLE_URL}?id=eq.${encodeURIComponent(couponId)}`,
      {
        headers,
      },
    );
    if (!res.ok) return null;
    const list = await res.json();
    const coupon = list?.[0];
    if (!coupon) return null;

    const action = coupon.action || {};
    const usedCount = (Number(action.usedCount) || 0) + 1;
    const usedByUsers = Array.isArray(action.usedByUsers)
      ? [...action.usedByUsers]
      : [];
    if (userId && !usedByUsers.includes(userId)) {
      usedByUsers.push(userId);
    }

    const updatedAction = {
      ...action,
      usedCount,
      usedByUsers,
    };

    const patchRes = await fetch(
      `${TABLE_URL}?id=eq.${encodeURIComponent(couponId)}`,
      {
        method: "PATCH",
        headers: { ...headers, Prefer: "return=representation" },
        body: JSON.stringify({ action: updatedAction }),
      },
    );

    if (!patchRes.ok) return null;
    const updated = await patchRes.json();
    return updated?.[0] || null;
  } catch (err) {
    console.warn("Error redeeming coupon:", err);
    return null;
  }
}
