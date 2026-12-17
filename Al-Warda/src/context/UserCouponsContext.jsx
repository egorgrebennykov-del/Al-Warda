import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import {
  applyPercentDiscounts,
  getPersonalCouponStatus,
  isPriceAffectingCoupon,
} from "../../utils/fortuneWheel";

export const WHEEL_SPIN_STORAGE_KEY = "alwarda_wheel_spin_result";

const UserCouponsContext = createContext({
  coupons: [],
  activeCoupons: [],
  priceAffectingCoupons: [],
  hasActivePriceCoupons: false,
  loading: false,
  refreshCoupons: async () => {},
  getDiscountedPrice: (price) => ({
    originalPrice: Number(price) || 0,
    finalPrice: Number(price) || 0,
    hasDiscount: false,
    couponCount: 0,
  }),
});

export function UserCouponsProvider({ children }) {
  const { user, isLoggedIn, loading: authLoading } = useAuth();
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetchMyCoupons = useCallback(async () => {
    if (!isLoggedIn || !user?.id) {
      setCoupons([]);
      return [];
    }
    setLoading(true);
    try {
      // If a guest spin token is still in localStorage (e.g. after Google OAuth signup), claim it now.
      try {
        const raw = window.localStorage.getItem(WHEEL_SPIN_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.spinToken) {
            await fetch("/api/promo/wheel/claim", {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ wheelSpinToken: parsed.spinToken }),
            }).catch(() => {});
          }
          window.localStorage.removeItem(WHEEL_SPIN_STORAGE_KEY);
        }
      } catch {}

      const res = await fetch("/api/my/coupons", {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        setCoupons([]);
        return [];
      }
      const data = await res.json().catch(() => null);
      const list = Array.isArray(data?.coupons) ? data.coupons : [];
      setCoupons(list);
      setNowMs(Date.now());
      return list;
    } catch {
      return [];
    } finally {
      setLoading(false);
    }
  }, [isLoggedIn, user?.id]);

  useEffect(() => {
    if (authLoading) return;
    if (!isLoggedIn || !user?.id) {
      setCoupons([]);
      return;
    }
    fetchMyCoupons();
  }, [authLoading, isLoggedIn, user?.id, fetchMyCoupons]);

  // Periodically update `nowMs` so expiring coupons drop off automatically.
  useEffect(() => {
    if (coupons.length === 0) return;
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [coupons.length]);

  const annotatedCoupons = useMemo(() => {
    const uid = user?.id || null;
    return coupons.map((c) => ({
      ...c,
      status: getPersonalCouponStatus(c, uid, nowMs),
      isPriceAffecting: isPriceAffectingCoupon(c, uid, nowMs),
    }));
  }, [coupons, user?.id, nowMs]);

  const activeCoupons = useMemo(
    () => annotatedCoupons.filter((c) => c.status === "active"),
    [annotatedCoupons],
  );

  const priceAffectingCoupons = useMemo(
    () => annotatedCoupons.filter((c) => c.isPriceAffecting),
    [annotatedCoupons],
  );

  const activePercents = useMemo(
    () => priceAffectingCoupons.map((c) => Number(c.action?.percent) || 0).filter((p) => p > 0),
    [priceAffectingCoupons],
  );

  const getDiscountedPrice = useCallback(
    (priceInEur) => {
      const original = Number(priceInEur) || 0;
      if (original <= 0 || activePercents.length === 0) {
        return {
          originalPrice: original,
          finalPrice: original,
          hasDiscount: false,
          couponCount: 0,
        };
      }
      const discounted = applyPercentDiscounts(original, activePercents);
      return {
        originalPrice: original,
        finalPrice: discounted,
        hasDiscount: discounted < original,
        couponCount: activePercents.length,
      };
    },
    [activePercents],
  );

  const value = useMemo(
    () => ({
      coupons: annotatedCoupons,
      activeCoupons,
      priceAffectingCoupons,
      hasActivePriceCoupons: activePercents.length > 0,
      loading,
      refreshCoupons: fetchMyCoupons,
      getDiscountedPrice,
    }),
    [
      annotatedCoupons,
      activeCoupons,
      priceAffectingCoupons,
      activePercents.length,
      loading,
      fetchMyCoupons,
      getDiscountedPrice,
    ],
  );

  return (
    <UserCouponsContext.Provider value={value}>
      {children}
    </UserCouponsContext.Provider>
  );
}

export function useUserCoupons() {
  return useContext(UserCouponsContext);
}

export default UserCouponsContext;
