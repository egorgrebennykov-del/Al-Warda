import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { formatRoleName } from "../../../utils/auth";
import { useLanguage } from "../../context/languageContext";
import { useCurrency } from "../../context/currencyContext";
import { useAuth } from "../../context/AuthContext";
import { useUserCoupons } from "../../context/UserCouponsContext";
import { useFavorites } from "../../context/FavoritesContext";
import { useConfirm } from "../../context/ConfirmContext";
import {
  fetchUserInquiry,
  fetchAdminUnreadCount,
} from "../../../utils/inquiries";
import { getCartItemCount } from "../../../utils/cart";
import CriticalIcon from "../common/CriticalIcon";
import { ensureRemixIcons } from "../../utils/loadRemixIcons";
import "./Header.css";

const MessengerModal = lazy(() => import("../messenger/MessengerModal"));

const navClass = ({ isActive }) =>
  isActive ? "nav__link active-link" : "nav__link";

export const LANGUAGES = [
  { code: "bg", label: "Български", short: "BG" },
  { code: "el", label: "Ελληνικά", short: "EL" },
  { code: "en", label: "English", short: "EN" },
  { code: "hu", label: "Magyar", short: "HU" },
  { code: "ro", label: "Română", short: "RO" },
  { code: "ru", label: "Русский", short: "RU" },
];

export const CURRENCY_LIST = [
  { code: "EUR", symbol: "€", nameKey: "currency.eur" },
  { code: "HUF", symbol: "Fr", nameKey: "currency.huf" },
  { code: "RON", symbol: "lei", nameKey: "currency.ron" },
];

export default function Header({ theme, isLight, onSearch }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { language, setLanguage, toggleLanguage, t } = useLanguage();
  const confirm = useConfirm();
  const { currency, setCurrency, toggleCurrency } = useCurrency();
  const { count: favoritesCount } = useFavorites();

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isLangDropdownOpen, setIsLangDropdownOpen] = useState(false);
  const [isCurrencyDropdownOpen, setIsCurrencyDropdownOpen] = useState(false);
  const [isHeaderHidden, setIsHeaderHidden] = useState(false);
  const lastScrollYRef = useRef(0);
  const downAnchorYRef = useRef(0);
  const lastScrollTimeRef = useRef(0);

  const sortedCurrencies = useMemo(() => {
    return [...CURRENCY_LIST].sort((a, b) => {
      const nameA = t(a.nameKey) || a.code;
      const nameB = t(b.nameKey) || b.code;
      return nameA.localeCompare(nameB, language, { sensitivity: "base" });
    });
  }, [t, language]);

  const sortedLanguages = useMemo(() => {
    return [...LANGUAGES].sort((a, b) => a.short.localeCompare(b.short));
  }, []);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const profileMenuRef = useRef(null);
  const langMenuRef = useRef(null);
  const currencyMenuRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const menuToggleRef = useRef(null);

  const {
    user,
    isLoggedIn: loggedIn,
    isPrivileged: isPrivilegedUser,
    roles: userRoles,
    logout: authLogout,
  } = useAuth();
  const { activeCoupons } = useUserCoupons();
  const [isMessengerOpen, setIsMessengerOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [adminUnreadCount, setAdminUnreadCount] = useState(0);
  const [adminAttention, setAdminAttention] = useState(false);

  useEffect(() => {
    const updateCount = async () => {
      try {
        const count = await getCartItemCount(user?.id);
        setCartCount(count);
      } catch {
        // ignore
      }
    };
    updateCount();
    window.addEventListener("alwarda-cart-updated", updateCount);
    return () =>
      window.removeEventListener("alwarda-cart-updated", updateCount);
  }, [user?.id]);

  useEffect(() => {
    const onRefer = () => setAdminAttention(true);
    const onOpen = () => {
      setIsMessengerOpen(true);
      setAdminAttention(false);
    };

    window.addEventListener("warda-refer-to-admin", onRefer);
    window.addEventListener("warda-open-messenger", onOpen);

    return () => {
      window.removeEventListener("warda-refer-to-admin", onRefer);
      window.removeEventListener("warda-open-messenger", onOpen);
    };
  }, []);

  useEffect(() => {
    if (isMessengerOpen) {
      setAdminAttention(false);
      ensureRemixIcons();
    }
  }, [isMessengerOpen]);

  const isAdminOrDev =
    userRoles.includes("admin") || userRoles.includes("developer");

  useEffect(() => {
    if (isAdminOrDev) return;
    const checkUnread = async () => {
      try {
        const guestEmail = sessionStorage.getItem("warda_guest_inquiry_email");
        try { localStorage.removeItem("warda_guest_inquiry_email"); } catch {}
        const activeUserId = loggedIn ? user?.id : null;
        if (!activeUserId && !guestEmail) return;
        const inq = await fetchUserInquiry({
          userId: activeUserId,
          userEmail: loggedIn ? null : guestEmail,
        });
        if (inq?.notifications_user) {
          setUnreadCount(Number(inq.notifications_user));
        } else {
          setUnreadCount(0);
        }
      } catch {
        // ignore
      }
    };
    const initTimer = setTimeout(checkUnread, 2000);
    const onUpdated = () => checkUnread();
    const onVisible = () => {
      if (document.visibilityState === "visible") checkUnread();
    };
    window.addEventListener("warda-inquiries-updated", onUpdated);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearTimeout(initTimer);
      window.removeEventListener("warda-inquiries-updated", onUpdated);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [loggedIn, user?.id, isAdminOrDev]);

  useEffect(() => {
    if (!isPrivilegedUser && !isAdminOrDev) return;
    const checkAdminUnread = async () => {
      try {
        const currentUserId = user?.id;
        const cnt = await fetchAdminUnreadCount(currentUserId);
        setAdminUnreadCount(cnt);
      } catch {
        // ignore
      }
    };
    const initTimer = setTimeout(checkAdminUnread, 2000);
    const onUpdated = () => checkAdminUnread();
    const onVisible = () => {
      if (document.visibilityState === "visible") checkAdminUnread();
    };
    window.addEventListener("warda-inquiries-updated", onUpdated);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearTimeout(initTimer);
      window.removeEventListener("warda-inquiries-updated", onUpdated);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [isPrivilegedUser, isAdminOrDev, user?.id]);

  const handleSelectLanguage = (code) => {
    setLanguage(code);
    setIsLangDropdownOpen(false);
  };

  const handleSelectCurrency = (code) => {
    setCurrency(code);
    setIsCurrencyDropdownOpen(false);
  };

  useEffect(() => {
    const handleOutside = (e) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target)
      ) {
        setIsDropdownOpen(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target)) {
        setIsLangDropdownOpen(false);
      }
      if (
        currencyMenuRef.current &&
        !currencyMenuRef.current.contains(e.target)
      ) {
        setIsCurrencyDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
        setIsDropdownOpen(false);
        setIsLangDropdownOpen(false);
        setIsCurrencyDropdownOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleLogout = async () => {
    setIsDropdownOpen(false);
    const avatarText = String(
      user?.firstName || user?.firstname || user?.lastName || user?.lastname || user?.email || "",
    )
      .trim()
      .charAt(0)
      .toUpperCase();
    const confirmed = await confirm({
      title: t("auth.logoutConfirmTitle"),
      message: t("auth.logoutConfirmMessage"),
      confirmText: t("auth.logoutConfirmBtn"),
      cancelText: t("auth.logoutCancelBtn"),
      type: "warning",
      icon: "ri-logout-box-r-line",
      avatarUrl: user?.avatarUrl || "",
      avatarText,
    });
    if (!confirmed) return;
    authLogout();
    navigate("/");
  };

  useEffect(() => {
    setIsHeaderHidden(false);
    const y = window.scrollY || 0;
    lastScrollYRef.current = y;
    downAnchorYRef.current = y;
    lastScrollTimeRef.current = performance.now();
  }, [pathname]);

  useEffect(() => {
    const anyMenuOpen =
      isMenuOpen ||
      isDropdownOpen ||
      isLangDropdownOpen ||
      isCurrencyDropdownOpen;

    if (anyMenuOpen) {
      setIsHeaderHidden(false);
    }

    const handleScroll = () => {
      const currentY = Math.max(0, window.scrollY || 0);
      const now = performance.now();
      const dt = Math.max(1, now - (lastScrollTimeRef.current || now));
      const stepDelta = currentY - lastScrollYRef.current;

      if (anyMenuOpen || currentY <= 220) {
        setIsHeaderHidden(false);
        lastScrollYRef.current = currentY;
        downAnchorYRef.current = currentY;
        lastScrollTimeRef.current = now;
        return;
      }

      if (stepDelta > 0) {
        const downDist = currentY - downAnchorYRef.current;
        const speedPxPerMs = stepDelta / dt;
        const isFastScroll = stepDelta >= 28 && speedPxPerMs >= 1.1;
        const isNormalDistance = downDist >= 120;
        if (isFastScroll || isNormalDistance) {
          setIsHeaderHidden(true);
        }
      } else if (stepDelta < -18) {
        setIsHeaderHidden(false);
        downAnchorYRef.current = currentY;
      } else if (stepDelta < 0) {
        downAnchorYRef.current = Math.min(downAnchorYRef.current, currentY);
      }

      lastScrollYRef.current = currentY;
      lastScrollTimeRef.current = now;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [isMenuOpen, isDropdownOpen, isLangDropdownOpen, isCurrencyDropdownOpen]);

  // Close mobile menu when tapping/clicking anywhere outside the menu and toggle button
  useEffect(() => {
    if (!isMenuOpen) return undefined;
    const handleOutsidePress = (event) => {
      const target = event.target;
      if (
        mobileMenuRef.current?.contains(target) ||
        menuToggleRef.current?.contains(target)
      ) {
        return;
      }
      setIsMenuOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsMenuOpen(false);
    };
    document.addEventListener("pointerdown", handleOutsidePress, true);
    document.addEventListener("touchstart", handleOutsidePress, { passive: true, capture: true });
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePress, true);
      document.removeEventListener("touchstart", handleOutsidePress, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen]);

  return (
    <>
      <header
        className={`header warda-header${isHeaderHidden ? " warda-header--hidden" : ""}`}
        id="header"
      >
        <nav className="nav container warda-nav">
          <button
            ref={menuToggleRef}
            type="button"
            className="warda-nav__menu-toggle"
            onClick={() => setIsMenuOpen((open) => !open)}
            aria-expanded={isMenuOpen}
            aria-controls="warda-main-navigation"
            aria-label={isMenuOpen ? t("nav.closeMenu") : t("nav.openMenu")}
          >
            <CriticalIcon name={isMenuOpen ? "close-line" : "menu-line"} />
          </button>
          {isMenuOpen && (
            <div
              className="warda-nav__backdrop"
              onPointerDown={() => setIsMenuOpen(false)}
              onClick={() => setIsMenuOpen(false)}
              aria-hidden="true"
            />
          )}
          {/* LEFT NAVIGATION LINKS */}
          <div
            ref={mobileMenuRef}
            id="warda-main-navigation"
            className={`warda-nav__left ${isMenuOpen ? "warda-nav__left--open" : ""}`}
            onClick={(event) => {
              if (event.target.closest("a")) setIsMenuOpen(false);
            }}
          >
            <ul className="warda-nav__links">
              <li className="warda-nav__item">
                <NavLink to="/" end className={navClass}>
                  <span>{t("nav.home").toUpperCase()}</span>
                </NavLink>
              </li>
              <li className="warda-nav__item">
                <NavLink
                  to="/featured"
                  className={navClass}
                  onClick={() => {
                    setIsMenuOpen(false);
                    if (pathname === "/featured" && typeof window !== "undefined") {
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }
                  }}
                >
                  <span>{t("nav.catalog").toUpperCase()}</span>
                </NavLink>
              </li>
              <li className="warda-nav__item">
                <NavLink
                  to="/sets"
                  className={navClass}
                  title={t("nav.setsTitle")}
                >
                  <span>{t("nav.sets").toUpperCase()}</span>
                </NavLink>
              </li>
              <li className="warda-nav__item">
                <NavLink to="/about" className={navClass}>
                  <span>{t("nav.about").toUpperCase()}</span>
                </NavLink>
              </li>
              <li className="warda-nav__item">
                <NavLink to="/contacts" className={navClass}>
                  <span>{t("nav.contacts").toUpperCase()}</span>
                </NavLink>
              </li>
              {(isPrivilegedUser || isAdminOrDev) && (
                <li className="warda-nav__item warda-nav__item--privileged">
                  <NavLink
                    to="/privileged"
                    className={({ isActive }) =>
                      `warda-nav__privileged-pill ${isActive ? "active" : ""}`
                    }
                    title={t("nav.privileged")}
                  >
                    <CriticalIcon name="vip-crown-fill" />
                    <span>{t("nav.privileged").toUpperCase()}</span>
                    {adminUnreadCount > 0 && (
                      <span className="warda-nav__badge">
                        {adminUnreadCount}
                      </span>
                    )}
                  </NavLink>
                </li>
              )}
            </ul>

            {/* Mobile-only clean Language & Currency quick selectors */}
            <div className="warda-mobile-prefs">
              <div className="warda-mobile-prefs__group">
                <span className="warda-mobile-prefs__label">
                  {t("nav.selectLanguage")}
                </span>
                <div className="warda-mobile-prefs__pills">
                  {sortedLanguages.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      className={`warda-mobile-prefs__pill ${language === item.code ? "is-active" : ""}`}
                      onClick={() => handleSelectLanguage(item.code)}
                    >
                      {item.short}
                    </button>
                  ))}
                </div>
              </div>
              <div className="warda-mobile-prefs__group">
                <span className="warda-mobile-prefs__label">
                  {t("nav.selectCurrency")}
                </span>
                <div className="warda-mobile-prefs__pills">
                  {sortedCurrencies.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      className={`warda-mobile-prefs__pill ${currency === item.code ? "is-active" : ""}`}
                      onClick={() => handleSelectCurrency(item.code)}
                    >
                      {item.symbol ? `${item.symbol} ${item.code}` : item.code}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* CENTER PROMINENT LOGO - PURE EMBLEM WITHOUT ANY CIRCLES OR FRAMES */}
          <div className="warda-nav__center">
            <Link
              to="/"
              className="warda-nav__crest-logo"
              aria-label="Al-Warda Parfumes Home"
            >
              <img
                src="/assets/img/al-warda-header-logo-mobile.webp"
                alt="Al-Warda Parfumes"
                className="warda-nav__crest-img"
                width="73"
                height="80"
                loading="eager"
                decoding="async"
              />
            </Link>
          </div>

          {/* RIGHT ACTIONS: SEARCH, CART, CONCIERGE, PROFILE, LANG */}
          <div className="warda-nav__right">
            <button
              type="button"
              className="warda-nav__action-btn"
              onClick={onSearch}
              title={t("nav.search") || "Search fragrances"}
              aria-label="Search"
            >
              <CriticalIcon name="search-line" />
            </button>

            <Link
              to="/favorites"
              className="warda-nav__action-btn warda-nav__cart-btn"
              aria-label={
                language === "bg"
                  ? "Любими"
                  : language === "ru"
                    ? "Избранное"
                    : language === "ro"
                      ? "Favorite"
                      : language === "el"
                        ? "Αγαπημένα"
                        : language === "hu"
                          ? "Kedvencek"
                          : "Favorites"
              }
              title={
                language === "bg"
                  ? "Любими"
                  : language === "ru"
                    ? "Избранное"
                    : "Favorites"
              }
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
              {favoritesCount > 0 && (
                <span className="warda-nav__badge">{favoritesCount}</span>
              )}
            </Link>

            <Link
              to="/cart"
              className="warda-nav__action-btn warda-nav__cart-btn"
              aria-label={t("nav.cart") || "Shopping Bag"}
              title={t("nav.cart") || "Shopping Bag"}
            >
              <CriticalIcon name="shopping-bag-line" />
              {cartCount > 0 && (
                <span className="warda-nav__badge">{cartCount}</span>
              )}
            </Link>

            {!isAdminOrDev && (
              <button
                type="button"
                className={`warda-nav__action-btn ${adminAttention ? "warda-nav__action-btn--pulse" : ""}`}
                onClick={() => {
                  setIsMessengerOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      window.dispatchEvent(
                        new CustomEvent("warda-open-messenger"),
                      );
                    }
                    return next;
                  });
                  setAdminAttention(false);
                }}
                title={t("nav.concierge")}
                aria-label={t("nav.concierge")}
              >
                <CriticalIcon name="customer-service-2-line" />
                {unreadCount > 0 && (
                  <span className="warda-nav__badge">{unreadCount}</span>
                )}
              </button>
            )}

            {loggedIn ? (
              <div className="nav__profile-wrap" ref={profileMenuRef}>
                <button
                  type="button"
                  className={`warda-nav__action-btn ${isDropdownOpen ? "warda-nav__action-btn--active" : ""}`}
                  onClick={() => {
                    setIsDropdownOpen((prev) => !prev);
                    setIsLangDropdownOpen(false);
                    setIsCurrencyDropdownOpen(false);
                  }}
                  aria-expanded={isDropdownOpen}
                  aria-label={t("nav.profile")}
                  title={t("nav.profile")}
                >
                  <CriticalIcon name="user-line" />
                </button>

                {isDropdownOpen && (
                  <div className="nav__profile-dropdown" role="menu">
                    {user?.firstName && (
                      <div className="nav__profile-header">
                        <span className="nav__profile-welcome">
                          {t("nav.welcome")}
                        </span>
                        <div className="nav__profile-name-row">
                          <span className="nav__profile-name">
                            {user.firstName}
                          </span>
                        </div>
                        {userRoles[0] !== "user" && (
                          <span className="nav__profile-role">
                            {formatRoleName(userRoles[0], language)}
                          </span>
                        )}
                      </div>
                    )}
                    <ul className="nav__profile-list" role="none">
                      {(isPrivilegedUser || isAdminOrDev) && (
                        <li className="nav__profile-item" role="none">
                          <Link
                            to="/privileged"
                            role="menuitem"
                            onClick={() => setIsDropdownOpen(false)}
                            style={{
                              background:
                                "linear-gradient(135deg, rgba(212, 175, 55, 0.18), rgba(255, 215, 0, 0.08))",
                              border: "1px solid rgba(212, 175, 55, 0.4)",
                              borderRadius: "6px",
                              marginBottom: "6px",
                            }}
                          >
                            <CriticalIcon
                              name="vip-crown-fill"
                              style={{ color: "#ffd700" }}
                            />
                            <span style={{ color: "#ffd700", fontWeight: 700 }}>
                              {t("nav.privileged")}
                            </span>
                          </Link>
                        </li>
                      )}
                      <li className="nav__profile-item" role="none">
                        <Link
                          to="/profile"
                          role="menuitem"
                          onClick={() => setIsDropdownOpen(false)}
                        >
                          <CriticalIcon name="user-settings-line" />
                          <span>{t("nav.profileSettings")}</span>
                        </Link>
                      </li>
                      <li className="nav__profile-item" role="none">
                        <Link
                          to="/orders"
                          role="menuitem"
                          onClick={() => setIsDropdownOpen(false)}
                        >
                          <CriticalIcon name="time-line" />
                          <span>{t("nav.currentOrders")}</span>
                        </Link>
                      </li>
                      <li className="nav__profile-item" role="none">
                        <Link
                          to="/coupons"
                          role="menuitem"
                          onClick={() => setIsDropdownOpen(false)}
                        >
                          <CriticalIcon name="coupon-line" />
                          <span>
                            {language === "ru"
                              ? "Мои купоны"
                              : language === "bg"
                                ? "Моите купони"
                                : language === "ro"
                                  ? "Cupoanele mele"
                                  : language === "el"
                                    ? "Τα κουπόνια μου"
                                    : language === "hu"
                                      ? "Kuponjaim"
                                      : "My Coupons"}
                          </span>
                          {activeCoupons.length > 0 && (
                            <span
                              style={{
                                marginLeft: "auto",
                                padding: "0.1rem 0.45rem",
                                borderRadius: "999px",
                                fontSize: "0.72rem",
                                fontWeight: 700,
                                background: "rgba(212, 175, 55, 0.25)",
                                border: "1px solid rgba(255, 215, 0, 0.5)",
                                color: "#ffd700",
                              }}
                            >
                              {activeCoupons.length}
                            </span>
                          )}
                        </Link>
                      </li>
                      <li className="nav__profile-divider" role="separator" />
                      <li className="nav__profile-item" role="none">
                        <button
                          type="button"
                          role="menuitem"
                          className="nav__profile-logout-btn"
                          onClick={handleLogout}
                        >
                          <CriticalIcon name="logout-box-r-line" />
                          <span>{t("nav.logout")}</span>
                        </button>
                      </li>
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/login"
                className="warda-nav__action-btn"
                aria-label={t("nav.login")}
                title={t("nav.login")}
              >
                <CriticalIcon name="user-line" />
              </Link>
            )}

            {/* Language Dropdown */}
            <div className="warda-nav__dropdown-wrap warda-nav__dropdown-wrap--desktop-only" ref={langMenuRef}>
              <button
                type="button"
                className={`warda-nav__lang-btn ${isLangDropdownOpen ? "warda-nav__action-btn--active" : ""}`}
                onClick={() => {
                  setIsLangDropdownOpen((prev) => !prev);
                  setIsCurrencyDropdownOpen(false);
                  setIsDropdownOpen(false);
                }}
                title={t("nav.selectLanguage")}
                aria-label={`${language.toUpperCase()} — ${t("nav.selectLanguage")}`}
                aria-haspopup="listbox"
                aria-expanded={isLangDropdownOpen}
              >
                {language.toUpperCase()}
              </button>

              {isLangDropdownOpen && (
                <div
                  className="warda-nav__dropdown"
                  role="listbox"
                  aria-label={t("nav.selectLanguage")}
                >
                  <div className="warda-nav__dropdown-header">
                    {t("nav.selectLanguage")}
                  </div>
                  <ul className="warda-nav__dropdown-list" role="none">
                    {sortedLanguages.map((item) => {
                      const isSelected = language === item.code;
                      return (
                        <li key={item.code} role="none">
                          <button
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            className={`warda-nav__dropdown-item-btn ${isSelected ? "warda-nav__dropdown-item-btn--active" : ""}`}
                            onClick={() => handleSelectLanguage(item.code)}
                          >
                            <span className="warda-nav__dropdown-item-left">
                              <span className="warda-nav__dropdown-badge">
                                {item.short}
                              </span>
                              <span className="warda-nav__dropdown-item-name">
                                {item.label}
                              </span>
                            </span>
                            {isSelected && (
                              <CriticalIcon name="check-line" className="warda-nav__dropdown-check" />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>

            {/* Currency Dropdown */}
            <div className="warda-nav__dropdown-wrap warda-nav__dropdown-wrap--desktop-only" ref={currencyMenuRef}>
              <button
                type="button"
                className={`warda-nav__currency-btn ${isCurrencyDropdownOpen ? "warda-nav__action-btn--active" : ""}`}
                onClick={() => {
                  setIsCurrencyDropdownOpen((prev) => !prev);
                  setIsLangDropdownOpen(false);
                  setIsDropdownOpen(false);
                }}
                title={t("nav.selectCurrency")}
                aria-label={`${currency === "EUR" ? "€" : currency === "RON" ? "lei" : "Fr"} — ${t("nav.selectCurrency")}`}
                aria-haspopup="listbox"
                aria-expanded={isCurrencyDropdownOpen}
              >
                {currency === "EUR" ? "€" : currency === "RON" ? "lei" : "Fr"}
              </button>

              {isCurrencyDropdownOpen && (
                <div
                  className="warda-nav__dropdown"
                  role="listbox"
                  aria-label={t("nav.selectCurrency")}
                >
                  <div className="warda-nav__dropdown-header">
                    {t("nav.selectCurrency")}
                  </div>
                  <ul className="warda-nav__dropdown-list" role="none">
                    {sortedCurrencies.map((item) => {
                      const isSelected = currency === item.code;
                      return (
                        <li key={item.code} role="none">
                          <button
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            className={`warda-nav__dropdown-item-btn ${isSelected ? "warda-nav__dropdown-item-btn--active" : ""}`}
                            onClick={() => handleSelectCurrency(item.code)}
                          >
                            <span className="warda-nav__dropdown-item-left">
                              <span className="warda-nav__dropdown-badge">
                                {item.symbol}
                              </span>
                              <span className="warda-nav__dropdown-item-name">
                                {t(item.nameKey)} ({item.code})
                              </span>
                            </span>
                            {isSelected && (
                              <CriticalIcon name="check-line" className="warda-nav__dropdown-check" />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </nav>

        {/* HORIZONTAL LINE SEPARATING HEADER FROM BODY WITH GAP IN THE CENTER */}
        <div className="warda-header__divider-line" aria-hidden="true">
          <span className="warda-header__line-half warda-header__line-half--left"></span>
          <span className="warda-header__line-gap"></span>
          <span className="warda-header__line-half warda-header__line-half--right"></span>
        </div>
      </header>

      {isMessengerOpen && (
        <Suspense fallback={null}>
          <MessengerModal
            isOpen={isMessengerOpen}
            onClose={() => setIsMessengerOpen(false)}
            onUnreadChange={(cnt) => setUnreadCount(cnt)}
          />
        </Suspense>
      )}
    </>
  );
}
