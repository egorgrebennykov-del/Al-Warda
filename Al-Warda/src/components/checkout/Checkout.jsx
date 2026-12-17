import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { clearCart, getCart, resolveLiveCartItems } from "../../../utils/cart";
import { getPerfumes, getCachedPerfumes, loadPublicMarketPrices } from "../../../utils/perfumes";
import {
  deleteUserAddress,
  deleteUserPhone,
  getCookieUser,
  getProfile,
  getUserAddresses,
  getUserPhones,
  isLoggedIn,
  isPrivileged,
  saveUserAddress,
  saveUserPhone,
} from "../../../utils/auth";
import { createOrderInProgress } from "../../../utils/orders";
import {
  applyCouponsToCart,
  getCouponByCode,
  MAX_COUPONS_PER_ORDER,
  validateCouponForCart,
} from "../../../utils/coupons";
import { useUserCoupons } from "../../context/UserCouponsContext";
import BookImage from "../common/BookImage";
import decodeHtmlEntities from "../../../utils/decodeHtmlEntities";
import { useLanguage } from "../../context/languageContext";
import { useCurrency } from "../../context/currencyContext";
import { useConfirm } from "../../context/ConfirmContext";
import { useAuth } from "../../context/AuthContext";
import PhoneInput from "../common/PhoneInput";
import {
  findCountryByPhone,
  normalizePhone,
  stripCountryCodeAndLeadingZero,
} from "../../../utils/phone.js";
import { countries } from "./countryPhoneCodes.js";
import {
  calculateBlazoShippingQuote,
  getLocalizedCarrierLabel,
  BLAZO_TRACK_URL,
} from "../../../utils/blazoDelivery.js";
import { buildAromadealAddToCartUrl } from "../../../utils/aromadealProductUrls.js";
import PreLaunchNotify from "../legal/PreLaunchNotify";
import PayPalCheckoutButtons from "./PayPalCheckoutButtons";
import DeliveryPointModal from "./DeliveryPointModal";
import "./Checkout.css";

const DELIVERY_STORAGE_KEY = "warda_checkout_delivery_v1";

function loadSavedDeliveryState() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(DELIVERY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

const IS_PRE_LAUNCH_MODE =
  typeof import.meta !== "undefined" &&
  import.meta.env?.VITE_PRE_LAUNCH_MODE === "true";

function calculateShipping(address, options = {}) {
  if (!address) return 0;
  return calculateBlazoShippingQuote({
    country: address.country || "",
    countryIso: options.countryIso || "",
    city: address.city || "",
    street: address.street || "",
    methodId: options.methodId || "",
    subtotalEur: options.subtotalEur || 0,
  }).shippingCostEur;
}

const LOCALE_MAP = { ru: "ru-RU", en: "en-GB", hu: "hu-HU", bg: "bg-BG", el: "el-GR", ro: "ro-RO" };

function generateOrderNumber() {
  return `AW-${Math.floor(100000 + Math.random() * 900000)}`;
}

function formatPrice(price, currency, language) {
  const locale = LOCALE_MAP[language] || "en-GB";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency || "EUR",
    maximumFractionDigits: currency === "EUR" ? 2 : 0,
  }).format(price);
}

export default function Checkout() {
  const { language, t } = useLanguage();
  const { currency, formatPrice: currencyFormatPrice } = useCurrency();
  const formatPrice = (price) => currencyFormatPrice(price);
  const { user, isLoggedIn: loggedIn } = useAuth();
  const confirm = useConfirm();
  const navigate = useNavigate();

  if (IS_PRE_LAUNCH_MODE) {
    return (
      <main className="checkout-page container" style={{ paddingTop: "6.5rem", paddingBottom: "4rem" }}>
        <section
          className="warda-legal-card"
          role="status"
          style={{ maxWidth: "760px", margin: "0 auto 2rem", textAlign: "center", padding: "2rem" }}
        >
          <h1 style={{ fontFamily: "var(--second-font, serif)", color: "#f3dfb3", marginBottom: "0.75rem" }}>
            Pre-Launch Testing — Orders Unavailable
          </h1>
          <p style={{ color: "#d6c8b6", lineHeight: 1.65, marginBottom: "1rem" }}>
            Al-Warda is currently in its pre-launch demand-testing stage.{" "}
            <strong>Commercial orders, checkout, and payments are not currently being accepted.</strong>
          </p>
          <p style={{ color: "#bfb2a2", fontSize: "0.9rem", marginBottom: "1.25rem" }}>
            Register below to receive a one-time notification when our store officially launches.
          </p>
          <Link to="/featured" className="warda-btn">
            Explore Fragrance Catalog
          </Link>
        </section>
        <PreLaunchNotify />
      </main>
    );
  }

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(loggedIn);
  const [error, setError] = useState("");

  // Step 1: books list review; Step 2: address & payment
  const [step, setStep] = useState(1);

  // Address state
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [loadingAddresses, setLoadingAddresses] = useState(loggedIn);
  const [selectedAddressId, setSelectedAddressId] = useState("new");
  const [saveAddressOption, setSaveAddressOption] = useState(true);
  const [addressForm, setAddressForm] = useState({
    recipientName: "",
    country: "",
    city: "",
    street: "",
    postalCode: "",
  });
  const [addressError, setAddressError] = useState("");

  // Country selector & phone state (defaults to Bulgaria "BG")
  const [selectedCountryIso, setSelectedCountryIso] = useState("BG");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [primaryPhone, setPrimaryPhone] = useState("");
  const [usePrimaryPhone, setUsePrimaryPhone] = useState(false);
  const [savedPhones, setSavedPhones] = useState([]);

  // Coupon state (supports multiple coupons + auto-applied personal coupons)
  const { activeCoupons: personalCoupons, refreshCoupons } = useUserCoupons();
  const [couponCodeInput, setCouponCodeInput] = useState("");
  const [appliedCoupons, setAppliedCoupons] = useState([]);
  const [dismissedAutoCodes, setDismissedAutoCodes] = useState([]);
  const [couponError, setCouponError] = useState("");
  const [couponValidating, setCouponValidating] = useState(false);

  // Automatically include active personal coupons (unless user explicitly removed them)
  useEffect(() => {
    if (!Array.isArray(personalCoupons) || personalCoupons.length === 0) return;
    setAppliedCoupons((prev) => {
      const existingCodes = new Set(prev.map((c) => String(c.code || "").toUpperCase()));
      const dismissed = new Set(dismissedAutoCodes.map((c) => String(c).toUpperCase()));
      const additions = personalCoupons.filter((c) => {
        const code = String(c?.code || "").toUpperCase();
        return code && !existingCodes.has(code) && !dismissed.has(code);
      });
      if (additions.length === 0) return prev;
      return [...prev, ...additions].slice(0, MAX_COUPONS_PER_ORDER);
    });
  }, [personalCoupons, dismissedAutoCodes]);
  // Delivery provider, receive mode & verified pickup point (persisted across reload)
  const [savedDeliveryInit] = useState(() => loadSavedDeliveryState());
  const [deliveryCountryOverride, setDeliveryCountryOverride] = useState(
    () => savedDeliveryInit?.countryCode || "",
  );
  const [deliveryProvider, setDeliveryProvider] = useState(
    () => savedDeliveryInit?.provider || "speedy",
  );
  const [deliveryReceiveType, setDeliveryReceiveType] = useState(
    () => savedDeliveryInit?.receiveType || "office",
  );
  const [selectedDeliveryPoint, setSelectedDeliveryPoint] = useState(
    () => savedDeliveryInit?.point || null,
  );
  const [isDeliveryModalOpen, setIsDeliveryModalOpen] = useState(false);
  const [courierValidation, setCourierValidation] = useState(null);
  const [validatingCourierAddr, setValidatingCourierAddr] = useState(false);
  const [deliveryMethodId, setDeliveryMethodId] = useState(
    () => savedDeliveryInit?.methodId || "speedy_office",
  );
  const [blazoQuote, setBlazoQuote] = useState(null);
  const [isTestOrder, setIsTestOrder] = useState(false);

  // Persist delivery selection across page refreshes
  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        DELIVERY_STORAGE_KEY,
        JSON.stringify({
          countryCode: deliveryCountryOverride,
          provider: deliveryProvider,
          receiveType: deliveryReceiveType,
          methodId: deliveryMethodId,
          point: selectedDeliveryPoint,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [deliveryCountryOverride, deliveryProvider, deliveryReceiveType, deliveryMethodId, selectedDeliveryPoint]);

  const selectedCountry = useMemo(
    () => countries.find((c) => c.iso2 === selectedCountryIso) || countries.find((c) => c.iso2 === "BG") || countries[0],
    [selectedCountryIso],
  );

  const handleTogglePrimaryPhone = (e) => {
    const checked = e.target.checked;
    setUsePrimaryPhone(checked);
    if (checked) {
      if (primaryPhone) {
        const matched = findCountryByPhone(primaryPhone);
        if (matched) {
          setSelectedCountryIso(matched.iso2);
          const sub = stripCountryCodeAndLeadingZero(primaryPhone, matched.dialCode);
          setPhoneNumber(sub);
        } else {
          setPhoneNumber(primaryPhone);
        }
      }
    } else {
      setPhoneNumber("");
      setSelectedCountryIso("BG");
    }
  };

  const handlePhoneInputChange = (newSubscriber) => {
    setPhoneNumber(newSubscriber);
    if (primaryPhone) {
      const full = newSubscriber.trim()
        ? `${selectedCountry.dialCode} ${newSubscriber.trim()}`
        : "";
      const isMatch =
        Boolean(full) &&
        normalizePhone(full) === normalizePhone(primaryPhone);
      setUsePrimaryPhone(isMatch);
    }
  };

  const handleCountryInputChange = (newIso) => {
    setSelectedCountryIso(newIso);
    if (primaryPhone) {
      const c = countries.find((item) => item.iso2 === newIso) || countries[0];
      const full = phoneNumber.trim()
        ? `${c.dialCode} ${phoneNumber.trim()}`
        : "";
      const isMatch =
        Boolean(full) &&
        normalizePhone(full) === normalizePhone(primaryPhone);
      setUsePrimaryPhone(isMatch);
    }
  };

  const handleSelectSavedPhone = (savedNumber) => {
    if (primaryPhone) {
      const isMatch =
        normalizePhone(savedNumber) === normalizePhone(primaryPhone);
      setUsePrimaryPhone(isMatch);
    }
  };

  const handleDeleteSavedPhone = async (phoneToDelete) => {
    if (!user?.id) return;
    const ok = await confirm({
      title: t("checkout.deletePhoneTitle"),
      message: `${t("phone.delete")} ${phoneToDelete}?`,
      confirmText: t("confirm.delete"),
      type: "danger",
    });
    if (!ok) return;

    try {
      const updated = await deleteUserPhone(user.id, phoneToDelete);
      setSavedPhones(updated);
      if (normalizePhone(phoneToDelete) === normalizePhone(primaryPhone)) {
        setPrimaryPhone(updated[0] || "");
      }
    } catch (err) {
      console.error("Could not delete phone:", err);
    }
  };

  // Order completion & compliance consent state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderComplete, setOrderComplete] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("paypal");
  const [paypalConfig, setPaypalConfig] = useState({
    enabled: false,
    clientId: "",
    environment: "live",
    currency: "EUR",
    sandbox: { enabled: false, clientId: "" },
  });

  useEffect(() => {
    let active = true;
    fetch("/api/payments/paypal/config", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (active && cfg && typeof cfg === "object") {
          const isEnabled = Boolean(cfg.enabled && cfg.clientId);
          const sandboxEnabled = Boolean(cfg.sandbox?.enabled && cfg.sandbox?.clientId);
          setPaypalConfig({
            enabled: isEnabled,
            clientId: String(cfg.clientId || ""),
            environment: cfg.environment || "live",
            currency: cfg.currency || "EUR",
            sandbox: {
              enabled: sandboxEnabled,
              clientId: String(cfg.sandbox?.clientId || ""),
            },
          });
          if (isEnabled) {
            setPaymentMethod("paypal");
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [consentError, setConsentError] = useState("");
  const submittedKeyRef = useRef(null);

  // Load cart items & user profile
  useEffect(() => {
    let cancelled = false;

    if (!loggedIn) {
      Promise.all([
        getCart(null),
        (async () => {
          await loadPublicMarketPrices().catch(() => {});
          const cached = getCachedPerfumes();
          return Array.isArray(cached) && cached.length > 0 ? cached : getPerfumes().catch(() => []);
        })(),
      ])
        .then(([cartRows, catalog]) => {
          if (!cancelled) {
            setItems(
              resolveLiveCartItems(cartRows, catalog, language).filter((i) => !i.isUnavailable),
            );
          }
        })
        .catch((err) => !cancelled && setError(err.message))
        .finally(() => !cancelled && setLoading(false));
      return () => {
        cancelled = true;
      };
    }

    Promise.all([
      getCart(user?.id),
      getProfile(),
      getUserPhones(user?.id),
      (async () => {
        await loadPublicMarketPrices().catch(() => {});
        const cached = getCachedPerfumes();
        return Array.isArray(cached) && cached.length > 0 ? cached : getPerfumes().catch(() => []);
      })(),
    ])
      .then(([cartRows, profile, fetchedPhones, catalog]) => {
        if (cancelled) return;
        setItems(
          resolveLiveCartItems(cartRows, catalog, language).filter((i) => !i.isUnavailable),
        );
        if (profile?.firstName || profile?.lastName) {
          const defaultName = `${profile.firstName || ""} ${profile.lastName || ""}`.trim();
          setAddressForm((current) => ({
            ...current,
            recipientName: current.recipientName || defaultName,
          }));
        }

        const phoneList =
          fetchedPhones && fetchedPhones.length > 0
            ? fetchedPhones
            : (profile?.phones || []);
        setSavedPhones(phoneList);

        const primaryRaw = (profile?.phone || phoneList[0] || "").trim();
        if (primaryRaw) {
          setPrimaryPhone(primaryRaw);
          setUsePrimaryPhone(true);
          const matched = findCountryByPhone(primaryRaw);
          if (matched) {
            setSelectedCountryIso(matched.iso2);
            const sub = stripCountryCodeAndLeadingZero(primaryRaw, matched.dialCode);
            setPhoneNumber(sub);
          } else {
            setPhoneNumber(primaryRaw);
          }
        }
      })
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [loggedIn, user?.id]);

  // Load user saved addresses from Supabase user.adresses JSON column
  useEffect(() => {
    if (!loggedIn || !user?.id) return;
    let cancelled = false;

    getUserAddresses(user.id)
      .then((addresses) => {
        if (cancelled) return;
        setSavedAddresses(addresses);
        if (addresses.length > 0) {
          setSelectedAddressId(addresses[0].id);
        } else {
          setSelectedAddressId("new");
        }
      })
      .catch(() => {})
      .finally(() => !cancelled && setLoadingAddresses(false));

    return () => {
      cancelled = true;
    };
  }, [loggedIn, user?.id]);

  // Calculate items subtotal
  const itemsSubtotal = items.reduce((acc, book) => {
    const qty = Math.max(1, Number(book.quantity) || 1);
    const unitPrice = Number(book.price) || 0;
    return acc + unitPrice * qty;
  }, 0);

  // Active address determination
  const selectedSavedAddress =
    selectedAddressId !== "new"
      ? savedAddresses.find((a) => a.id === selectedAddressId)
      : null;

  const fullPhone = phoneNumber.trim()
    ? `${selectedCountry.dialCode} ${phoneNumber.trim()}`
    : "";

  const currentAddress = selectedSavedAddress || addressForm;
  const activePickupPoint =
    selectedDeliveryPoint &&
    selectedDeliveryPoint.delivery_provider === deliveryProvider &&
    selectedDeliveryPoint.delivery_type === deliveryReceiveType &&
    selectedDeliveryPoint.delivery_validation_status === "verified"
      ? selectedDeliveryPoint
      : null;

  const effectiveCountryInput = deliveryCountryOverride || currentAddress?.country || "";
  const effectiveCountryIso = deliveryCountryOverride || selectedCountryIso;

  const localQuote = useMemo(
    () =>
      calculateBlazoShippingQuote({
        country: effectiveCountryInput,
        countryIso: effectiveCountryIso,
        city: activePickupPoint?.delivery_city || currentAddress?.city || "",
        street: activePickupPoint?.delivery_full_address || currentAddress?.street || "",
        methodId: deliveryMethodId,
        subtotalEur: itemsSubtotal,
        hasPickupPoint: Boolean(activePickupPoint),
      }),
    [
      effectiveCountryInput,
      effectiveCountryIso,
      currentAddress?.city,
      currentAddress?.street,
      activePickupPoint,
      deliveryMethodId,
      itemsSubtotal,
    ],
  );

  const isSupportedCourierSelector =
    localQuote.countryCode === "BG" ||
    localQuote.countryCode === "RO" ||
    localQuote.countryCode === "GR";
  const isBgCourierSelector = isSupportedCourierSelector;
  const activeCountryCode = localQuote.countryCode;

  // In RO and GR, Econt delivers by courier to address only (no Econt pickup offices outside BG)
  const econtSupportsPickup = activeCountryCode === "BG";
  const effectiveReceiveType =
    deliveryProvider === "econt" && !econtSupportsPickup
      ? "courier"
      : deliveryReceiveType;

  // Keep deliveryReceiveType, deliveryMethodId & pickup point synced when switching countries
  useEffect(() => {
    if (!isSupportedCourierSelector) return;
    if (deliveryProvider === "econt" && !econtSupportsPickup && deliveryReceiveType !== "courier") {
      setDeliveryReceiveType("courier");
      setDeliveryMethodId("econt_courier");
      setSelectedDeliveryPoint(null);
      return;
    }
    const expectedMethodId = `${deliveryProvider}_${effectiveReceiveType}`;
    if (deliveryMethodId !== expectedMethodId) {
      setDeliveryMethodId(expectedMethodId);
    }
    if (
      selectedDeliveryPoint &&
      selectedDeliveryPoint.countryCode &&
      selectedDeliveryPoint.countryCode !== activeCountryCode
    ) {
      setSelectedDeliveryPoint(null);
    }
  }, [
    isSupportedCourierSelector,
    activeCountryCode,
    deliveryProvider,
    econtSupportsPickup,
    deliveryReceiveType,
    effectiveReceiveType,
    deliveryMethodId,
    selectedDeliveryPoint,
  ]);

  const isPickupMode =
    isSupportedCourierSelector &&
    (effectiveReceiveType === "office" || effectiveReceiveType === "locker");

  useEffect(() => {
    if (!loggedIn) return;
    let cancelled = false;
    const payload = {
      country: effectiveCountryInput,
      countryIso: effectiveCountryIso,
      city: activePickupPoint?.delivery_city || currentAddress?.city || "",
      street: activePickupPoint?.delivery_full_address || currentAddress?.street || "",
      methodId: deliveryMethodId,
      subtotalEur: itemsSubtotal,
      hasPickupPoint: Boolean(activePickupPoint),
    };
    fetch("/api/delivery/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.shippingCostEur === "number") {
          setBlazoQuote(data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    loggedIn,
    effectiveCountryInput,
    effectiveCountryIso,
    currentAddress?.city,
    currentAddress?.street,
    activePickupPoint,
    deliveryMethodId,
    itemsSubtotal,
  ]);

  const activeQuote = blazoQuote && blazoQuote.countryCode === localQuote.countryCode ? blazoQuote : localQuote;

  // Shipping cost calculation tied to Blazo delivery platform
  const baseShippingCost = activeQuote.shippingCostEur;
  const hasValidHomeAddress = Boolean(
    (currentAddress.city && currentAddress.city.trim().length > 0) &&
      (currentAddress.street && currentAddress.street.trim().length > 0),
  );
  const hasValidAddress = isPickupMode
    ? Boolean(activePickupPoint)
    : hasValidHomeAddress;

  const handleSelectProvider = (nextProvider) => {
    const nextReceiveType =
      nextProvider === "econt" && activeCountryCode !== "BG"
        ? "courier"
        : deliveryReceiveType;
    setDeliveryProvider(nextProvider);
    setDeliveryReceiveType(nextReceiveType);
    setDeliveryMethodId(`${nextProvider}_${nextReceiveType}`);
    setCourierValidation(null);
    if (
      nextReceiveType === "courier" ||
      (selectedDeliveryPoint && selectedDeliveryPoint.delivery_provider !== nextProvider)
    ) {
      setSelectedDeliveryPoint(null);
    }
  };

  const handleSelectReceiveType = (nextType) => {
    setDeliveryReceiveType(nextType);
    setDeliveryMethodId(`${deliveryProvider}_${nextType}`);
    setCourierValidation(null);
    if (
      nextType === "courier" ||
      (selectedDeliveryPoint && selectedDeliveryPoint.delivery_type !== nextType)
    ) {
      setSelectedDeliveryPoint(null);
    }
  };

  const handleConfirmDeliveryPoint = (verifiedDelivery) => {
    setSelectedDeliveryPoint(verifiedDelivery);
    setIsDeliveryModalOpen(false);
    setAddressError("");
    if (verifiedDelivery?.delivery_city && !addressForm.city.trim()) {
      setAddressForm((prev) => ({
        ...prev,
        city: verifiedDelivery.delivery_city,
      }));
    }
  };

  const handleValidateCourierAddress = async () => {
    setCourierValidation(null);
    if (!currentAddress?.city?.trim() || !currentAddress?.street?.trim()) {
      setAddressError(t("checkout.fillRequired"));
      return;
    }
    setValidatingCourierAddr(true);
    try {
      const res = await fetch("/api/delivery/validate-address", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: deliveryProvider,
          countryCode: activeQuote?.countryCode || selectedCountryIso || "BG",
          city: currentAddress.city,
          street: currentAddress.street,
          postalCode: currentAddress.postalCode || "",
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setCourierValidation(data);
        setAddressError("");
      } else {
        setCourierValidation({
          ok: false,
          error: data?.error || "Could not validate courier address right now.",
        });
      }
    } catch {
      setCourierValidation({
        ok: false,
        error: "Network error while validating courier address.",
      });
    } finally {
      setValidatingCourierAddr(false);
    }
  };

  // Validate all applied coupons against current cart & address state
  const couponResult = useMemo(() => {
    return applyCouponsToCart({
      coupons: appliedCoupons,
      itemsSubtotal,
      shippingCost: baseShippingCost,
      user,
      language,
    });
  }, [appliedCoupons, itemsSubtotal, baseShippingCost, user, language]);

  const appliedCoupon = couponResult.applied[0]?.coupon || null;

  if (!loggedIn) {
    return (
      <section className="checkout section container">
        <div className="checkout__guest">
          <i className="ri-shopping-bag-3-line checkout__guest-icon" />
          <h1 className="checkout__title">{t("checkout.title")}</h1>
          <p>{t("cart.guestDesc")}</p>
          <div className="checkout__actions">
            <Link className="button" to="/login?redirect=%2Fcheckout">
              {t("auth.loginBtn")}
            </Link>
            <Link className="checkout__signup" to="/sign-up?redirect=%2Fcheckout">
              {t("auth.signUpBtn")}
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const isTestOneCent = Boolean(couponResult.isTestOneCent);
  const isFreeShipping = Boolean(couponResult.isFreeShipping);
  const effectiveShipping = couponResult.effectiveShipping;
  const couponDeduction = couponResult.discount || 0;

  // The actual final total:
  // If privileged TEST coupon, final total is €0.01.
  // If free shipping, base shipping is waived (effectiveShipping = 0).
  // Otherwise, all active coupons are subtracted sequentially.
  const finalTotal = isTestOneCent ? 0.01 : couponResult.finalTotal;

  const handleApplyCoupon = async (e) => {
    if (e) e.preventDefault();
    const code = couponCodeInput.trim().toUpperCase();
    if (!code) return;

    if (appliedCoupons.some((c) => String(c.code || "").toUpperCase() === code)) {
      setCouponCodeInput("");
      setCouponError("");
      return;
    }
    if (appliedCoupons.length >= MAX_COUPONS_PER_ORDER) {
      setCouponError(
        language === "ru"
          ? `Максимум ${MAX_COUPONS_PER_ORDER} купонов в одном заказе`
          : `Maximum ${MAX_COUPONS_PER_ORDER} coupons per order`,
      );
      return;
    }

    setCouponError("");
    setCouponValidating(true);
    try {
      const coupon = await getCouponByCode(code);
      if (!coupon) {
        setCouponError(t("checkout.couponErrorNotFound"));
        return;
      }
      const nextList = [...appliedCoupons, coupon];
      const nextResult = applyCouponsToCart({
        coupons: nextList,
        itemsSubtotal,
        shippingCost: baseShippingCost,
        user,
        language,
      });
      const errForThis = nextResult.errors.find((er) => er.code === coupon.code);
      if (errForThis) {
        setCouponError(errForThis.error || t("checkout.couponErrorNotFound"));
        return;
      }
      setAppliedCoupons(nextList);
      setDismissedAutoCodes((prev) => prev.filter((c) => c !== code));
      setCouponCodeInput("");
      setCouponError("");
    } catch (err) {
      setCouponError(err.message || t("checkout.couponErrorNotFound"));
    } finally {
      setCouponValidating(false);
    }
  };

  const handleRemoveCoupon = (codeToRemove) => {
    const clean = String(codeToRemove || "").trim().toUpperCase();
    setAppliedCoupons((prev) =>
      prev.filter((c) => String(c.code || "").trim().toUpperCase() !== clean),
    );
    if (clean) {
      setDismissedAutoCodes((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    }
    setCouponError("");
  };

  // Handle continuing from books list to address step
  const handleContinueToAddress = () => {
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Handle address deletion
  const handleDeleteAddress = async (id, e) => {
    e.stopPropagation();
    const ok = await confirm({
      title: t("checkout.deleteAddressTitle"),
      message:
        language === "ru"
          ? "Вы действительно хотите удалить этот сохранённый адрес доставки?"
          : language === "hu"
          ? "Biztosan törölni szeretné ezt a mentett szállítási címet?"
          : language === "bg"
          ? "Сигурни ли сте, че искате да изтриете този запазен адрес за доставка?"
          : language === "el"
          ? "Είστε βέβαιοι ότι θέλετε να διαγράψετε αυτή τη διεύθυνση παράδοσης;"
          : language === "ro"
          ? "Sigur doriți să ștergeți această adresă de livrare salvată?"
          : "Are you sure you want to delete this saved delivery address?",
      confirmText: t("checkout.deleteAddressBtn"),
      type: "danger",
    });
    if (!ok) return;

    try {
      const updated = await deleteUserAddress(user.id, id);
      setSavedAddresses(updated);
      if (selectedAddressId === id) {
        if (updated.length > 0) {
          setSelectedAddressId(updated[0].id);
        } else {
          setSelectedAddressId("new");
        }
      }
    } catch (err) {
      setError(err.message);
    }
  };

  // Handle payment and order placement
  const handlePay = async () => {
    if (isSubmitting) return;
    setAddressError("");
    setConsentError("");
    setError("");

    const isDryRunTestOrder = isPrivileged(user) && isTestOrder;

    // Validate delivery selection, phone, country & terms for real orders
    // (privileged dry-run test orders can be placed without address/office/phone)
    if (!isDryRunTestOrder) {
      if (isPickupMode) {
        if (!activePickupPoint) {
          setAddressError(
            language === "bg"
              ? "Моля, изберете офис или автомат от картата преди да завършите поръчката."
              : language === "ru"
                ? "Пожалуйста, выберите офис или автомат на карте перед оформлением заказа."
                : "Please select a pickup office or locker on the map before placing your order.",
          );
          return;
        }
      } else if (selectedAddressId === "new") {
        if (!addressForm.city.trim() || !addressForm.street.trim()) {
          setAddressError(t("checkout.fillRequired"));
          return;
        }
      }

      if (!phoneNumber.trim()) {
        setAddressError(t("checkout.phoneRequired"));
        return;
      }

      if (!activeQuote?.supported) {
        setAddressError(
          activeQuote?.unsupportedReason ||
            "Delivery is currently supported only in Bulgaria, Romania, and Greece.",
        );
        return;
      }

      if (!termsAccepted) {
        setConsentError("You must read and agree to the Terms and Conditions before placing an order.");
        return;
      }
    }

    const attemptKey =
      submittedKeyRef.current ||
      `idem-${user?.id || "guest"}-${items.map((i) => `${i.id}:${i.quantity}`).join(",")}-${selectedCountryIso}-${deliveryMethodId || "std"}`;
    submittedKeyRef.current = attemptKey;
    setIsSubmitting(true);
    try {
      let finalShippingAddress = currentAddress;

      // Save address if user opted in for new address (saves address only, not phone)
      if (!isDryRunTestOrder && selectedAddressId === "new" && saveAddressOption) {
        try {
          const addressToSave = {
            recipientName: addressForm.recipientName.trim(),
            country: addressForm.country.trim(),
            city: addressForm.city.trim(),
            street: addressForm.street.trim(),
            postalCode: addressForm.postalCode.trim(),
          };
          if (user?.id) {
            const saved = await saveUserAddress(user.id, addressToSave);
            finalShippingAddress = saved;
          }
        } catch {
          // Continue even if saving address fails
        }
      }

      // Save phone to user's phone list if not already saved
      if (!isDryRunTestOrder && fullPhone && user?.id) {
        try {
          const updatedPhones = await saveUserPhone(user.id, fullPhone);
          setSavedPhones(updatedPhones);
        } catch {
          // Continue even if saving phone fails
        }
      }

      const consentTimestamp = new Date().toISOString();
      const finalOrderAddress = isPickupMode && activePickupPoint
        ? {
            ...finalShippingAddress,
            country: finalShippingAddress?.country || "Bulgaria",
            countryIso: selectedCountryIso,
            city: activePickupPoint.delivery_city || finalShippingAddress?.city || "",
            street: activePickupPoint.delivery_full_address || activePickupPoint.delivery_office_name || "",
            postalCode: activePickupPoint.postCode || finalShippingAddress?.postalCode || "",
            phone: fullPhone,
          }
        : {
            ...finalShippingAddress,
            countryIso: selectedCountryIso,
            phone: fullPhone,
          };

      const deliverySelectionPayload = isPickupMode && activePickupPoint
        ? {
            provider: activePickupPoint.delivery_provider,
            deliveryType: activePickupPoint.delivery_type,
            officeId: activePickupPoint.delivery_office_id,
            officeCode: activePickupPoint.delivery_office_code,
          }
        : isBgCourierSelector
          ? { provider: deliveryProvider, deliveryType: "courier" }
          : null;

      const recordedConsents = {
        terms: {
          accepted: true,
          version: "1.0",
          timestamp: consentTimestamp,
          userId: user?.id || null,
        },
        marketing: {
          accepted: Boolean(marketingConsent),
          version: "1.0",
          timestamp: consentTimestamp,
          source: "checkout",
          wording:
            "I would like to receive promotional emails and updates from Al-Warda. I understand that I can unsubscribe at any time.",
        },
      };

      let confirmedOrder = null;
      if (isDryRunTestOrder) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        confirmedOrder = {
          orderNumber: generateOrderNumber(),
          paymentMethod,
          paymentStatus: "payment_pending",
          priceSnapshot: {
            itemsSubtotal,
            shippingCost: effectiveShipping,
            couponDeduction: isFreeShipping ? baseShippingCost : couponDeduction,
            finalTotal,
          },
          coupon: appliedCoupon
            ? {
                code: appliedCoupon.code,
                deductionEur: isFreeShipping ? baseShippingCost : couponDeduction,
                isFreeShipping,
              }
            : null,
        };
      } else {
        // Exclusive server-side order creation via POST /api/orders
        confirmedOrder = await createOrderInProgress({
          items,
          address: finalOrderAddress,
          deliveryMethodId: activeQuote?.methodId || deliveryMethodId || "",
          deliverySelection: deliverySelectionPayload,
          paymentMethod,
          consents: recordedConsents,
          idempotencyKey: attemptKey,
          coupon: appliedCoupon ? { code: appliedCoupon.code } : null,
          coupons: couponResult.applied.map((a) => ({ code: a.code })),
        });
      }

      // Clear cart & persisted delivery selection only after server confirms order creation
      await clearCart(user?.id);
      refreshCoupons();
      try {
        window.sessionStorage.removeItem(DELIVERY_STORAGE_KEY);
      } catch {}
      submittedKeyRef.current = null;

      // Display server-confirmed totals & shipping (never trusting client totals)
      const serverSnapshot = confirmedOrder?.priceSnapshot || {};
      const resolvedAromadealUrl =
        confirmedOrder?.aromadealCartUrl ||
        buildAromadealAddToCartUrl(confirmedOrder?.items || items);
      setOrderComplete({
        orderNumber: confirmedOrder.orderNumber,
        isTest: isDryRunTestOrder,
        paymentMethod: confirmedOrder.paymentMethod || paymentMethod,
        paymentStatus: confirmedOrder.paymentStatus || "payment_pending",
        aromadealCartUrl: resolvedAromadealUrl || "",
        consents: recordedConsents,
        items: [...items],
        address: finalOrderAddress,
        itemsSubtotal: Number(serverSnapshot.itemsSubtotal ?? itemsSubtotal),
        shippingCost: Number(serverSnapshot.shippingCost ?? effectiveShipping),
        finalTotal: Number(serverSnapshot.finalTotal ?? finalTotal),
        coupon: confirmedOrder.coupon
          ? {
              code: confirmedOrder.coupon.code,
              deduction: confirmedOrder.coupon.deductionEur ?? 0,
              isFreeShipping: Boolean(confirmedOrder.coupon.isFreeShipping),
            }
          : null,
        date: new Date(),
      });
      setItems([]);
    } catch (err) {
      // Keep attemptKey on retryable network error so retrying reuses the exact same idempotencyKey
      setError(err.message || "Failed to submit order");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Order confirmation view
  if (orderComplete) {
    return (
      <section className="checkout section container">
        <div className="checkout__success-card">
          <div className="checkout__success-badge">
            <i className="ri-check-line" />
          </div>
          <h1 className="checkout__success-title">{t("checkout.successTitle")}</h1>
          <p className="checkout__success-desc">
            {orderComplete.paymentStatus === "payment_received"
              ? t("checkout.paymentConfirmed", "Your payment has been confirmed.")
              : orderComplete.paymentMethod === "cash_on_delivery"
              ? "Your order has been received. Payment will be collected upon delivery, subject to the selected delivery service."
              : t("checkout.paymentPending", "Your order has been received. Payment has not yet been confirmed.")}
          </p>

          <div className="checkout__order-meta">
            <div className="checkout__order-info-item">
              <span className="checkout__meta-label">{t("checkout.orderNumber")}:</span>
              <strong>#{orderComplete.orderNumber}</strong>
              {orderComplete.isTest && (
                <span className="checkout__test-order-badge">
                  TEST
                </span>
              )}
              <a
                href={`${BLAZO_TRACK_URL}?order=${encodeURIComponent(orderComplete.orderNumber)}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ marginLeft: "0.65rem", color: "#d4af37", fontSize: "0.85rem", textDecoration: "underline" }}
              >
                {language === "ru" ? "Отследить в Blazo ↗" : "Track via Blazo ↗"}
              </a>
              {isPrivileged(user) && orderComplete.aromadealCartUrl && (
                <a
                  href={orderComplete.aromadealCartUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ marginLeft: "0.75rem", color: "#6ee7a0", fontSize: "0.85rem", fontWeight: 600, textDecoration: "underline" }}
                >
                  {language === "ru"
                    ? "Открыть корзину Aromadeal ↗"
                    : language === "bg"
                      ? "Отвори количката в Aromadeal ↗"
                      : "Open Aromadeal Cart ↗"}
                </a>
              )}
            </div>
            <div className="checkout__order-info-item">
              <span className="checkout__meta-label">{t("checkout.deliveryAddress")}:</span>
              <span>
                {orderComplete.address?.recipientName && (
                  <strong>{orderComplete.address.recipientName}, </strong>
                )}
                {[
                  orderComplete.address?.street,
                  orderComplete.address?.city,
                  orderComplete.address?.country,
                ]
                  .filter((p) => p && String(p).trim())
                  .join(", ") ||
                  (orderComplete.isTest
                    ? language === "ru"
                      ? "Тестовый заказ без адреса"
                      : language === "bg"
                        ? "Тестова поръчка без адрес"
                        : "Test order (no address)"
                    : "—")}
                {orderComplete.address?.postalCode ? ` (${orderComplete.address.postalCode})` : ""}
              </span>
            </div>
            <div className="checkout__order-info-item">
              <span className="checkout__meta-label">{t("checkout.finalTotal")}:</span>
              <strong className="checkout__meta-total">
                {formatPrice(orderComplete.finalTotal, "EUR", language)}
              </strong>
            </div>
            {orderComplete.coupon && (
              <div className="checkout__order-info-item">
                <span className="checkout__meta-label">{t("checkout.couponDiscount")}:</span>
                <span className="checkout__order-coupon-used">
                  <i className="ri-coupon-3-line" /> {orderComplete.coupon.code}
                  {orderComplete.coupon.isFreeShipping
                    ? ` (${t("checkout.couponFreeShipping")})`
                    : ` (-${formatPrice(orderComplete.coupon.deduction, "EUR", language)})`}
                </span>
              </div>
            )}
          </div>

          <div className="checkout__success-items">
            {orderComplete.items.map((item) => (
              <div className="checkout__success-item" key={item.id}>
                <BookImage
                  className="checkout__success-thumb"
                  src={item.image}
                  alt={item.title}
                />
                <div className="checkout__success-item-info">
                  <span className="checkout__success-item-title">
                    {decodeHtmlEntities(item.title)}
                  </span>
                  <small className="checkout__success-item-meta">
                    {item.quantity} × {formatPrice(item.price, "EUR", language)}
                  </small>
                </div>
                <strong className="checkout__success-item-price">
                  {formatPrice(item.price * item.quantity, "EUR", language)}
                </strong>
              </div>
            ))}
          </div>

          <div className="checkout__success-actions">
            <button
              type="button"
              className="button"
              onClick={() => navigate("/")}
            >
              <i className="ri-home-4-line" />
              {t("checkout.toHome")}
            </button>
            <button
              type="button"
              className="button button--ghost"
              onClick={() => navigate("/featured")}
            >
              <i className="ri-book-open-line" />
              {t("checkout.toCatalog")}
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="checkout section container">
      <div className="checkout__heading">
        <div>
          <h1 className="checkout__title">{t("checkout.title")}</h1>
          <div className="checkout__steps-indicator">
            <button
              type="button"
              className={`checkout__step-tab ${step === 1 ? "checkout__step-tab--active" : ""}`}
              onClick={() => setStep(1)}
            >
              1. {t("checkout.booksTitle")}
            </button>
            <span className="checkout__step-divider">›</span>
            <button
              type="button"
              className={`checkout__step-tab ${step === 2 ? "checkout__step-tab--active" : ""}`}
              onClick={() => items.length > 0 && setStep(2)}
              disabled={items.length === 0}
            >
              2. {t("checkout.addressTitle")}
            </button>
          </div>
        </div>
        <Link to="/cart" className="checkout__back-link">
          <i className="ri-arrow-left-line" />
          {t("checkout.backToCart")}
        </Link>
      </div>

      {error && (
        <p className="checkout__error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <div className="checkout__loading" aria-label={t("cart.loading")} />
      ) : items.length === 0 ? (
        <div className="checkout__empty">
          <i className="ri-shopping-basket-line" />
          <h2>{t("checkout.emptyCart")}</h2>
          <Link to="/cart" className="button">
            {t("checkout.backToCart")}
          </Link>
        </div>
      ) : (
        <div className="checkout__content">
          {/* STEP 1: Books List & Subtotal */}
          {step === 1 && (
            <div className="checkout__step-container">
              <h2 className="checkout__section-title">
                <i className="ri-book-2-line" />
                {t("checkout.booksTitle")}
              </h2>

              <div className="checkout__items-list">
                {items.map((book) => {
                  const qty = Math.max(1, Number(book.quantity) || 1);
                  const unitPrice = Number(book.price) || 0;
                  const itemTotal = unitPrice * qty;

                  return (
                    <article className="checkout__item-card" key={book.id}>
                      <BookImage
                        className="checkout__item-img"
                        src={book.image}
                        alt={book.title || ""}
                      />
                      <div className="checkout__item-details">
                        <strong className="checkout__item-title">
                          {decodeHtmlEntities(book.title)}
                        </strong>
                        {isPrivileged(user) && book.shop && (
                          <span className="checkout__item-shop">{book.shop}</span>
                        )}
                        <div className="checkout__item-qty-row">
                          <span className="checkout__item-unit-price">
                            {formatPrice(unitPrice, "EUR", language)} × {qty}
                          </span>
                        </div>
                      </div>
                      <div className="checkout__item-total-col">
                        <strong className="checkout__item-total">
                          {formatPrice(itemTotal, "EUR", language)}
                        </strong>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Subtotal & Continue Button */}
              <div className="checkout__subtotal-card">
                <div className="checkout__subtotal-row">
                  <span className="checkout__subtotal-label">
                    {t("checkout.subtotal")}
                  </span>
                  <strong className="checkout__subtotal-value">
                    {couponDeduction > 0 ? (
                      <>
                        <span style={{ textDecoration: "line-through", opacity: 0.6, marginRight: "0.45rem", fontSize: "0.88em" }}>
                          {formatPrice(itemsSubtotal, "EUR", language)}
                        </span>
                        {formatPrice(Math.max(0, itemsSubtotal - couponDeduction), "EUR", language)}
                      </>
                    ) : (
                      formatPrice(itemsSubtotal, "EUR", language)
                    )}
                  </strong>
                </div>
                <button
                  type="button"
                  className="button checkout__continue-btn"
                  onClick={handleContinueToAddress}
                >
                  {t("checkout.continue")}
                  <i className="ri-arrow-right-line" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Address Entry/Selection & Shipping & Payment */}
          {step === 2 && (
            <div className="checkout__step-container">
              <div className="checkout__address-step-header">
                <h2 className="checkout__section-title">
                  <i className="ri-map-pin-line" />
                  {t("checkout.addressTitle")}
                </h2>
                <button
                  type="button"
                  className="checkout__back-btn"
                  onClick={() => setStep(1)}
                >
                  <i className="ri-arrow-left-s-line" />
                  {t("checkout.back")}
                </button>
              </div>

              {/* Contact phone section */}
              <div className="checkout__form-card checkout__contact-card">
                <h3 className="checkout__subset-title">
                  <i className="ri-phone-line" />
                  {t("checkout.phone")}
                </h3>

                <div className="checkout__form-field">
                  <PhoneInput
                    id="phone"
                    phone={phoneNumber}
                    countryIso={selectedCountryIso}
                    onPhoneChange={handlePhoneInputChange}
                    onCountryChange={handleCountryInputChange}
                    savedPhones={savedPhones}
                    onSelectSavedPhone={handleSelectSavedPhone}
                    onDeleteSavedPhone={handleDeleteSavedPhone}
                  />
                  {primaryPhone && (
                    <label className="checkout__primary-phone-label">
                      <input
                        type="checkbox"
                        checked={usePrimaryPhone}
                        onChange={handleTogglePrimaryPhone}
                      />
                      <span>{t("checkout.usePrimaryPhone")}</span>
                    </label>
                  )}
                </div>
              </div>

              {addressError && (
                <p className="checkout__form-error" role="alert">
                  {addressError}
                </p>
              )}

              {/* Delivery and Final Total Card */}
              <div className="checkout__summary-card">
                <h3 className="checkout__subset-title">
                  <i className="ri-secure-payment-line" />
                  {t("checkout.deliveryTitle")}
                </h3>

                <div className="checkout__summary-rows">
                  {isBgCourierSelector ? (
                    <div className="checkout__courier-picker">
                      <div className="checkout__courier-group">
                        <span className="checkout__courier-label">
                          {language === "bg"
                            ? "Държава на доставка:"
                            : language === "ru"
                              ? "Страна доставки:"
                              : language === "ro"
                                ? "Țara de livrare:"
                                : language === "el"
                                  ? "Χώρα παράδοσης:"
                                  : "Destination country:"}
                        </span>
                        <div className="checkout__courier-pills checkout__courier-pills--types" role="radiogroup" aria-label="Destination country">
                          {[
                            { code: "BG", name: "Bulgaria", label: language === "bg" ? "България" : language === "ru" ? "Болгария" : "Bulgaria" },
                            { code: "RO", name: "Romania", label: language === "bg" ? "Румъния" : language === "ru" ? "Румыния" : language === "ro" ? "România" : "Romania" },
                            { code: "GR", name: "Greece", label: language === "bg" ? "Гърция" : language === "ru" ? "Греция" : language === "el" ? "Ελλάδα" : "Greece" },
                          ].map((cnt) => (
                            <button
                              key={cnt.code}
                              type="button"
                              role="radio"
                              aria-checked={activeCountryCode === cnt.code}
                              className={`checkout__courier-pill ${activeCountryCode === cnt.code ? "checkout__courier-pill--active" : ""}`}
                              onClick={() => {
                                setDeliveryCountryOverride(cnt.code);
                                setSelectedCountryIso(cnt.code);
                                setAddressForm((prev) => ({ ...prev, country: cnt.name }));
                                setCourierValidation(null);
                                if (
                                  selectedDeliveryPoint &&
                                  selectedDeliveryPoint.countryCode !== cnt.code
                                ) {
                                  setSelectedDeliveryPoint(null);
                                }
                              }}
                            >
                              {cnt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="checkout__courier-group">
                        <span className="checkout__courier-label">
                          {language === "bg"
                            ? "Куриерска служба (Blazo):"
                            : language === "ru"
                              ? "Служба доставки (Blazo):"
                              : "Delivery carrier (Blazo):"}
                        </span>
                        <div className="checkout__courier-pills" role="radiogroup" aria-label="Delivery carrier">
                          {[
                            {
                              id: "speedy",
                              label: getLocalizedCarrierLabel("speedy", activeCountryCode, language),
                            },
                            {
                              id: "econt",
                              label: getLocalizedCarrierLabel("econt", activeCountryCode, language),
                            },
                          ].map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              role="radio"
                              aria-checked={deliveryProvider === c.id}
                              className={`checkout__courier-pill ${deliveryProvider === c.id ? "checkout__courier-pill--active" : ""}`}
                              onClick={() => handleSelectProvider(c.id)}
                            >
                              {c.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="checkout__courier-group">
                        <span className="checkout__courier-label">
                          {language === "bg"
                            ? "Начин на получаване:"
                            : language === "ru"
                              ? "Способ получения:"
                              : language === "ro"
                                ? "Mod de livrare:"
                                : language === "el"
                                  ? "Τρόπος παραλαβής:"
                                  : "Delivery option:"}
                        </span>
                        <div className="checkout__courier-pills checkout__courier-pills--types" role="radiogroup" aria-label="Delivery type">
                          {(() => {
                            const pickupPrice = activeCountryCode === "BG" ? 3.9 : 4.9;
                            const courierPrice = activeCountryCode === "BG" ? 4.9 : 5.9;
                            const allOpts = [
                              {
                                id: "office",
                                supported: deliveryProvider === "speedy" || econtSupportsPickup,
                                label:
                                  language === "bg"
                                    ? "Офис"
                                    : language === "ru"
                                      ? "Офис"
                                      : language === "ro"
                                        ? "Oficiu"
                                        : language === "el"
                                          ? "Κατάστημα"
                                          : "Office",
                                price: pickupPrice,
                              },
                              {
                                id: "locker",
                                supported: deliveryProvider === "speedy" || econtSupportsPickup,
                                label:
                                  deliveryProvider === "econt"
                                    ? language === "bg" || language === "ru"
                                      ? "Еконтомат"
                                      : "Econtomat"
                                    : language === "bg" || language === "ru"
                                      ? "Автомат (APT)"
                                      : "Locker (APT)",
                                price: pickupPrice,
                              },
                              {
                                id: "courier",
                                supported: true,
                                label:
                                  language === "bg"
                                    ? "Куриер до адрес"
                                    : language === "ru"
                                      ? "Курьер до адреса"
                                      : language === "ro"
                                        ? "Curier la adresă"
                                        : language === "el"
                                          ? "Courier στη διεύθυνση"
                                          : "Courier to address",
                                price: courierPrice,
                              },
                            ].filter((o) => o.supported);
                            return allOpts.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                role="radio"
                                aria-checked={effectiveReceiveType === opt.id}
                                className={`checkout__courier-pill ${effectiveReceiveType === opt.id ? "checkout__courier-pill--active" : ""}`}
                                onClick={() => handleSelectReceiveType(opt.id)}
                              >
                                <span>{opt.label}</span>
                                <small>{formatPrice(opt.price, "EUR", language)}</small>
                              </button>
                            ));
                          })()}
                        </div>
                      </div>

                      {isPickupMode ? (
                        activePickupPoint ? (
                          <div className="checkout__office-card">
                            <div className="checkout__office-card-top">
                              <span className="checkout__office-service">
                                {activePickupPoint.delivery_service_name}
                              </span>
                            </div>
                            <strong className="checkout__office-name">
                              {activePickupPoint.delivery_office_name}
                            </strong>
                            <p className="checkout__office-address">
                              {activePickupPoint.delivery_full_address}
                            </p>
                            <div className="checkout__office-meta">
                              <span>
                                ID: <strong>{activePickupPoint.delivery_office_code || activePickupPoint.delivery_office_id}</strong>
                              </span>
                              {activePickupPoint.workingHours && (
                                <span>{activePickupPoint.workingHours}</span>
                              )}
                            </div>
                            <button
                              type="button"
                              className="checkout__office-change-btn"
                              onClick={() => setIsDeliveryModalOpen(true)}
                            >
                              {language === "bg"
                                ? "Промени"
                                : language === "ru"
                                  ? "Изменить"
                                  : "Change"}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="checkout__map-open-btn"
                            onClick={() => setIsDeliveryModalOpen(true)}
                          >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                              <circle cx="12" cy="10" r="3" />
                            </svg>
                            <span>
                              {language === "bg"
                                ? "Избери офис от картата"
                                : language === "ru"
                                  ? "Выбрать офис на карте"
                                  : "Select office on the map"}
                            </span>
                          </button>
                        )
                      ) : (
                        <div className="checkout__courier-addr-check">
                          {/* Saved addresses integrated directly into Courier-to-Address */}
                          {loadingAddresses ? (
                            <div className="checkout__addresses-loading">
                              <div className="checkout__spinner" />
                            </div>
                          ) : savedAddresses.length > 0 ? (
                            <div className="checkout__saved-section" style={{ marginBottom: "0.75rem" }}>
                              <span className="checkout__courier-label" style={{ display: "block", marginBottom: "0.45rem" }}>
                                {t("checkout.savedAddresses")}:
                              </span>
                              <div className="checkout__saved-grid">
                                {savedAddresses.map((addr) => {
                                  const isSelected = selectedAddressId === addr.id;
                                  return (
                                    <label
                                      key={addr.id}
                                      className={`checkout__address-card ${isSelected ? "checkout__address-card--selected" : ""}`}
                                      onClick={() => {
                                        setSelectedAddressId(addr.id);
                                        setCourierValidation(null);
                                      }}
                                    >
                                      <div className="checkout__address-radio-wrap">
                                        <input
                                          type="radio"
                                          name="checkoutAddress"
                                          checked={isSelected}
                                          onChange={() => {
                                            setSelectedAddressId(addr.id);
                                            setCourierValidation(null);
                                          }}
                                        />
                                      </div>
                                      <div className="checkout__address-card-body">
                                        {addr.recipientName && (
                                          <strong className="checkout__address-name">
                                            {addr.recipientName}
                                          </strong>
                                        )}
                                        <p className="checkout__address-line">
                                          {addr.street}, {addr.city}
                                          {addr.country ? `, ${addr.country}` : ""}
                                        </p>
                                        {addr.postalCode && (
                                          <span className="checkout__address-postal">
                                            {addr.postalCode}
                                          </span>
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        className="checkout__address-delete-btn"
                                        title={t("checkout.deleteAddress")}
                                        aria-label={t("checkout.deleteAddress")}
                                        onClick={(e) => handleDeleteAddress(addr.id, e)}
                                      >
                                        <i className="ri-delete-bin-line" />
                                      </button>
                                    </label>
                                  );
                                })}

                                <button
                                  type="button"
                                  className={`checkout__address-card checkout__address-card--new ${selectedAddressId === "new" ? "checkout__address-card--selected" : ""}`}
                                  onClick={() => {
                                    setSelectedAddressId("new");
                                    setCourierValidation(null);
                                  }}
                                >
                                  <div className="checkout__address-card-body">
                                    <strong>+ {t("checkout.newAddress")}</strong>
                                  </div>
                                </button>
                              </div>
                            </div>
                          ) : null}

                          {/* New courier address form */}
                          {selectedAddressId === "new" && (
                            <div className="checkout__form-card" style={{ marginBottom: "0.75rem" }}>
                              <h4 className="checkout__subset-title" style={{ marginBottom: "0.65rem" }}>
                                {t("checkout.newAddress")}
                              </h4>

                              <div className="checkout__form-grid">
                                <div className="checkout__form-field checkout__form-field--full">
                                  <label htmlFor="recipientName">{t("checkout.recipientName")}</label>
                                  <input
                                    id="recipientName"
                                    type="text"
                                    value={addressForm.recipientName}
                                    onChange={(e) =>
                                      setAddressForm({ ...addressForm, recipientName: e.target.value })
                                    }
                                  />
                                </div>

                                <div className="checkout__form-field">
                                  <label htmlFor="city">
                                    {t("checkout.city")} <span className="checkout__required">*</span>
                                  </label>
                                  <input
                                    id="city"
                                    type="text"
                                    required
                                    value={addressForm.city}
                                    onChange={(e) => {
                                      setCourierValidation(null);
                                      setAddressForm({ ...addressForm, city: e.target.value });
                                    }}
                                  />
                                </div>

                                <div className="checkout__form-field">
                                  <label htmlFor="postalCode">{t("checkout.postalCode")}</label>
                                  <input
                                    id="postalCode"
                                    type="text"
                                    value={addressForm.postalCode}
                                    onChange={(e) => {
                                      setCourierValidation(null);
                                      setAddressForm({ ...addressForm, postalCode: e.target.value });
                                    }}
                                  />
                                </div>

                                <div className="checkout__form-field checkout__form-field--full">
                                  <label htmlFor="street">
                                    {t("checkout.street")} <span className="checkout__required">*</span>
                                  </label>
                                  <input
                                    id="street"
                                    type="text"
                                    required
                                    value={addressForm.street}
                                    onChange={(e) => {
                                      setCourierValidation(null);
                                      setAddressForm({ ...addressForm, street: e.target.value });
                                    }}
                                  />
                                </div>
                              </div>

                              <label className="checkout__checkbox-label">
                                <input
                                  type="checkbox"
                                  checked={saveAddressOption}
                                  onChange={(e) => setSaveAddressOption(e.target.checked)}
                                />
                                <span>{t("checkout.saveAddress")}</span>
                              </label>
                            </div>
                          )}

                          <button
                            type="button"
                            className="checkout__office-change-btn"
                            disabled={validatingCourierAddr || !hasValidHomeAddress}
                            onClick={handleValidateCourierAddress}
                          >
                            {validatingCourierAddr
                              ? language === "bg"
                                ? "Проверка на адреса..."
                                : language === "ru"
                                  ? "Проверка адреса..."
                                  : "Validating address..."
                              : language === "bg"
                                ? "Провери адреса с куриера"
                                : language === "ru"
                                  ? "Проверить адрес через курьера"
                                  : "Validate address with courier"}
                          </button>
                          {courierValidation && (
                            <span
                              className={`checkout__courier-check-status ${
                                courierValidation.ok && courierValidation.delivery_validation_status === "verified"
                                  ? "checkout__courier-check-status--ok"
                                  : "checkout__courier-check-status--warn"
                              }`}
                            >
                              {courierValidation.ok
                                ? courierValidation.delivery_validation_status === "verified"
                                  ? `✓ ${courierValidation.delivery_full_address}`
                                  : language === "bg"
                                    ? "Адресът е приет (ще бъде доуточнен от куриера)"
                                    : language === "ru"
                                      ? "Адрес принят (будет уточнён курьером)"
                                      : "Address format accepted"
                                : courierValidation.error}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ) : Array.isArray(activeQuote?.methods) && activeQuote.methods.length > 1 ? (
                    <div className="checkout__delivery-methods" style={{ marginBottom: "0.85rem" }}>
                      <label
                        htmlFor="blazo-delivery-method"
                        style={{ display: "block", fontSize: "0.8rem", color: "#c5a059", marginBottom: "0.35rem" }}
                      >
                        {language === "ru" ? "Служба доставки (Blazo):" : "Delivery service (Blazo):"}
                      </label>
                      <select
                        id="blazo-delivery-method"
                        value={activeQuote.methodId}
                        onChange={(e) => setDeliveryMethodId(e.target.value)}
                        style={{
                          width: "100%",
                          padding: "0.55rem 0.75rem",
                          borderRadius: "8px",
                          border: "1px solid rgba(212, 175, 55, 0.3)",
                          background: "rgba(12, 10, 8, 0.9)",
                          color: "#fff8ea",
                          fontSize: "0.88rem",
                        }}
                      >
                        {activeQuote.methods.map((m) => (
                          <option key={m.id} value={m.id}>
                            {(language === "ru" ? m.labelRu : m.labelEn)} — {formatPrice(m.priceEur, "EUR", language)}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                  <div className="checkout__summary-row">
                    <span>{t("checkout.itemsTotal")}</span>
                    <span>{formatPrice(itemsSubtotal, "EUR", language)}</span>
                  </div>

                  <div className="checkout__summary-row">
                    <span className="checkout__shipping-label">
                      <i className="ri-truck-line" />
                      {t("checkout.shipping")}
                    </span>
                    <span className="checkout__shipping-val">
                      {hasValidAddress ? (
                        isFreeShipping ? (
                          <span className="checkout__shipping-free-container">
                            <span className="checkout__shipping-strikethrough">
                              {formatPrice(baseShippingCost, "EUR", language)}
                            </span>
                            <span className="checkout__shipping-free-tag">
                              <i className="ri-gift-line" />
                              {t("checkout.free")}
                            </span>
                          </span>
                        ) : (
                          formatPrice(baseShippingCost, "EUR", language)
                        )
                      ) : (
                        `—`
                      )}
                    </span>
                  </div>

                  {couponDeduction > 0 && (
                    <div className="checkout__summary-row checkout__summary-row--discount">
                      <span className="checkout__discount-label">
                        <i className="ri-coupon-3-line" /> {t("checkout.couponDiscount")} ({couponResult.applied.map((a) => a.code).join(", ")})
                      </span>
                      <span className="checkout__discount-val">
                        -{formatPrice(couponDeduction, "EUR", language)}
                      </span>
                    </div>
                  )}

                  {!hasValidAddress && (
                    <p className="checkout__shipping-hint">
                      <i className="ri-information-line" />
                      {t("checkout.fillAddressPrompt")}
                    </p>
                  )}

                  {/* Coupon section: Directly above "Итого к оплате" */}
                  <div className="checkout__coupon-box">
                    <label htmlFor="checkoutCouponInput" className="checkout__coupon-label">
                      <i className="ri-coupon-2-line" />
                      {t("checkout.couponTitle")}
                    </label>

                    <div className="checkout__coupon-form">
                      <input
                        id="checkoutCouponInput"
                        type="text"
                        className="checkout__coupon-input"
                        placeholder={t("checkout.couponPlaceholder")}
                        value={couponCodeInput}
                        onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleApplyCoupon(e);
                          }
                        }}
                        disabled={couponValidating}
                        autoComplete="off"
                        spellCheck="false"
                      />
                      <button
                        type="button"
                        className="button checkout__coupon-apply-btn"
                        onClick={handleApplyCoupon}
                        disabled={!couponCodeInput.trim() || couponValidating}
                      >
                        {couponValidating ? "..." : t("checkout.couponApply")}
                      </button>
                    </div>

                    {couponResult.applied.length > 0 && (
                      <div className="checkout__coupon-list">
                        {couponResult.applied.map((item) => (
                          <div key={item.code} className="checkout__coupon-active-badge">
                            <div className="checkout__coupon-active-left">
                              <span className="checkout__coupon-code-pill">
                                <i className="ri-coupon-3-fill" /> {item.code}
                              </span>
                              <span className="checkout__coupon-name-text">
                                {item.isFreeShipping
                                  ? `-${formatPrice(hasValidAddress ? baseShippingCost : 5.0, "EUR", language)} (${t("checkout.couponFreeShipping")})`
                                  : `${item.coupon?.name ? `${item.coupon.name} · ` : ""}-${formatPrice(item.deduction, "EUR", language)}`}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="checkout__coupon-remove-btn"
                              onClick={() => handleRemoveCoupon(item.code)}
                              title={t("checkout.couponRemove")}
                              aria-label={`${t("checkout.couponRemove")} ${item.code}`}
                            >
                              <i className="ri-close-line" />
                              <span>{t("checkout.couponRemove")}</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Total coupon deduction summary */}
                    {couponResult.applied.length > 0 && (
                      <div className="checkout__coupon-deduction-msg">
                        <i className="ri-discount-percent-fill" />
                        <div className="checkout__coupon-deduction-content">
                          <span className="checkout__coupon-deduction-label">
                            {t("checkout.couponDeduction")}
                          </span>
                          <strong className="checkout__coupon-deduction-amount">
                            {isFreeShipping && couponDeduction === 0
                              ? `-${formatPrice(hasValidAddress ? baseShippingCost : 5.0, "EUR", language)} (${t("checkout.couponFreeShipping")})`
                              : `-${formatPrice(couponDeduction, "EUR", language)}`}
                          </strong>
                        </div>
                      </div>
                    )}

                    {couponError && (
                      <div className="checkout__coupon-error" role="alert">
                        <i className="ri-error-warning-line" />
                        <span>{couponError}</span>
                      </div>
                    )}
                  </div>

                  <div className="checkout__summary-row checkout__summary-row--total">
                    <span>{t("checkout.finalTotal")}</span>
                    <strong className="checkout__final-price">
                      {formatPrice(
                        isTestOneCent
                          ? 0.01
                          : hasValidAddress
                            ? finalTotal
                            : Math.max(0, itemsSubtotal - couponDeduction),
                        "EUR",
                        language,
                      )}
                    </strong>
                  </div>
                </div>

                {/* Separate legal consent controls (Section 4.10) */}
                <div className="checkout__consents">
                  <p className="checkout__privacy-notice">
                    {t("checkout.privacyPrefix", "Please read our")}{" "}
                    <Link to="/privacy-policy" className="checkout__legal-link">
                      {t("footer.privacyPolicy", "Privacy Policy")}
                    </Link>{" "}
                    {t("checkout.privacySuffix", "to understand how we collect and use your personal data.")}
                  </p>

                  <label className="checkout__consent-row">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => {
                        setTermsAccepted(e.target.checked);
                        if (e.target.checked) setConsentError("");
                      }}
                      required
                    />
                    <span>
                      {t("checkout.termsPrefix", "I have read and agree to the")}{" "}
                      <Link to="/terms" className="checkout__legal-link">
                        {t("footer.terms", "Terms and Conditions")}
                      </Link>
                      .
                    </span>
                  </label>

                  <label className="checkout__consent-row">
                    <input
                      type="checkbox"
                      checked={marketingConsent}
                      onChange={(e) => setMarketingConsent(e.target.checked)}
                    />
                    <span>
                      {t(
                        "checkout.marketingConsent",
                        "I would like to receive promotional emails and updates from Al-Warda. I understand that I can unsubscribe at any time.",
                      )}
                    </span>
                  </label>

                  {!activeQuote?.supported && (
                    <div className="checkout__consent-error" role="alert">
                      {activeQuote?.unsupportedReason ||
                        "Delivery is currently supported only in Bulgaria, Romania, and Greece. Hungary is not enabled."}
                    </div>
                  )}

                  {consentError && (
                    <div className="checkout__consent-error" role="alert">
                      {consentError}
                    </div>
                  )}
                </div>

                {/* Developer-only Test Order checkbox */}
                {isPrivileged(user) && (
                  <label className="checkout__test-order-toggle">
                    <input
                      type="checkbox"
                      checked={isTestOrder}
                      onChange={(e) => {
                        setIsTestOrder(e.target.checked);
                        setPaymentMethod("paypal");
                      }}
                    />
                    <span>
                      {language === "ru"
                        ? paypalConfig.sandbox?.enabled
                          ? "Тест (PayPal Sandbox — ненастоящая оплата)"
                          : "Тест (не отправлять заказ, имитировать оформление)"
                        : paypalConfig.sandbox?.enabled
                          ? "Test (PayPal Sandbox — test payment, no real charge)"
                          : "Test (do not submit order, simulate checkout)"}
                    </span>
                  </label>
                )}

                {/* Final order button or PayPal Checkout Buttons */}
                {(() => {
                  const isAdminTestMode = isPrivileged(user) && isTestOrder;
                  const activePayPalEnabled = isAdminTestMode
                    ? Boolean(paypalConfig.sandbox?.enabled)
                    : Boolean(paypalConfig.enabled);
                  const activePayPalClientId = isAdminTestMode
                    ? String(paypalConfig.sandbox?.clientId || "")
                    : String(paypalConfig.clientId || "");
                  return paymentMethod === "paypal" && activePayPalEnabled ? (
                    <PayPalCheckoutButtons
                      clientId={activePayPalClientId}
                      currency={paypalConfig.currency || "EUR"}
                      language={language}
                      disabled={!hasValidAddress || !activeQuote?.supported || !termsAccepted || isSubmitting}
                      buildOrderPayload={() => {
                        const attemptKey =
                          submittedKeyRef.current ||
                          (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
                            ? crypto.randomUUID()
                            : `pp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
                        submittedKeyRef.current = attemptKey;
                        const chosenAddr =
                          selectedAddressId === "new"
                            ? addressForm
                            : savedAddresses.find((a) => String(a.id) === String(selectedAddressId)) || addressForm;
                        const resolvedOrderAddr =
                          isPickupMode && activePickupPoint
                            ? {
                                ...chosenAddr,
                                country: chosenAddr?.country || "Bulgaria",
                                countryIso: selectedCountryIso,
                                city: activePickupPoint.delivery_city || chosenAddr?.city || "",
                                street:
                                  activePickupPoint.delivery_full_address ||
                                  activePickupPoint.delivery_office_name ||
                                  "",
                                postalCode: activePickupPoint.postCode || chosenAddr?.postalCode || "",
                                phone: fullPhone || phoneNumber,
                              }
                            : {
                                ...chosenAddr,
                                countryIso: selectedCountryIso,
                                phone: fullPhone || phoneNumber,
                              };
                        const deliverySelection =
                          isPickupMode && activePickupPoint
                            ? {
                                provider: activePickupPoint.delivery_provider,
                                deliveryType: activePickupPoint.delivery_type,
                                officeId: activePickupPoint.delivery_office_id,
                                officeCode: activePickupPoint.delivery_office_code,
                              }
                            : isBgCourierSelector
                              ? { provider: deliveryProvider, deliveryType: "courier" }
                              : null;
                        return {
                          items: items.map((i) => ({
                            id: i.perfume_id || i.id,
                            perfume_id: i.perfume_id || "",
                            link: i.link || i.url || "",
                            title: i.title || i.name || "",
                            quantity: Number(i.quantity) || 1,
                          })),
                          address: resolvedOrderAddr,
                          deliveryMethodId: activeQuote?.methodId || deliveryMethodId || "",
                          deliverySelection,
                          couponCode: couponResult.applied[0]?.code || null,
                          couponCodes: couponResult.applied.map((a) => a.code),
                          idempotencyKey: attemptKey,
                          testMode: isAdminTestMode,
                          locale: language,
                          consents: {
                            terms: { accepted: true, version: "1.1", acceptedAt: new Date().toISOString() },
                            marketing: { accepted: Boolean(marketingConsent), updatedAt: new Date().toISOString() },
                          },
                        };
                      }}
                      onPaymentCaptured={async (capturedOrder) => {
                        await clearCart(user?.id);
                        refreshCoupons();
                        try {
                          window.sessionStorage.removeItem(DELIVERY_STORAGE_KEY);
                        } catch {}
                        submittedKeyRef.current = null;
                        const serverSnapshot = capturedOrder?.priceSnapshot || {};
                        setOrderComplete({
                          orderNumber: capturedOrder.orderNumber,
                          isTest: Boolean(capturedOrder.isTest || isAdminTestMode),
                          paymentMethod: "paypal",
                          paymentStatus: capturedOrder.paymentStatus || "payment_received",
                          aromadealCartUrl:
                            capturedOrder.aromadealCartUrl ||
                            buildAromadealAddToCartUrl(capturedOrder.items || items),
                          paypal: capturedOrder.paypal || null,
                          consents: capturedOrder.consents || null,
                          items: [...items],
                          address: capturedOrder.address || addressForm,
                          itemsSubtotal: Number(serverSnapshot.itemsSubtotal ?? itemsSubtotal),
                          shippingCost: Number(serverSnapshot.shippingCost ?? effectiveShipping),
                          finalTotal: Number(serverSnapshot.finalTotal ?? finalTotal),
                          coupon: capturedOrder.coupon
                            ? {
                                code: capturedOrder.coupon.code,
                                deduction: capturedOrder.coupon.deductionEur ?? 0,
                                isFreeShipping: Boolean(capturedOrder.coupon.isFreeShipping),
                              }
                            : null,
                          date: new Date(),
                        });
                        setItems([]);
                      }}
                      onPaymentCancelled={() => {
                        submittedKeyRef.current = null;
                      }}
                      onPaymentError={(msg) => {
                        submittedKeyRef.current = null;
                        setError(msg || "PayPal payment failed. Please try again.");
                      }}
                    />
                  ) : null;
                })()}
                {isPrivileged(user) && isTestOrder && (
                  <button
                    type="button"
                    className="button checkout__pay-btn"
                    style={{ marginTop: "0.75rem" }}
                    disabled={isSubmitting}
                    onClick={handlePay}
                  >
                    <i className="ri-flask-line" />
                    {isSubmitting
                      ? t("checkout.paying")
                      : language === "ru"
                        ? "Оформить тестовый заказ без оплаты"
                        : language === "bg"
                          ? "Направи тестова поръчка без плащане"
                          : language === "ro"
                            ? "Plasează comandă de test fără plată"
                            : language === "el"
                              ? "Υποβολή δοκιμαστικής παραγγελίας χωρίς πληρωμή"
                              : language === "hu"
                                ? "Teszt rendelés leadása fizetés nélkül"
                                : "Place test order without payment"}
                  </button>
                )}
                {!(isPrivileged(user) && isTestOrder) && !(paymentMethod === "paypal" && Boolean(paypalConfig.enabled)) && (
                  <button
                    type="button"
                    className="button checkout__pay-btn"
                    disabled={!hasValidAddress || !activeQuote?.supported || !termsAccepted || isSubmitting}
                    onClick={handlePay}
                  >
                    <i className="ri-shield-check-line" />
                    {isSubmitting ? t("checkout.paying") : "Order with obligation to pay"}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <DeliveryPointModal
        isOpen={isDeliveryModalOpen}
        provider={deliveryProvider}
        deliveryType={deliveryReceiveType === "locker" ? "locker" : "office"}
        countryCode={activeQuote?.countryCode || selectedCountryIso || "BG"}
        initialCity={currentAddress?.city || ""}
        language={language}
        currentSelection={activePickupPoint}
        onClose={() => setIsDeliveryModalOpen(false)}
        onConfirm={handleConfirmDeliveryPoint}
      />
    </section>
  );
}
