import { Component, lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
  useNavigationType,
} from "react-router";
import Footer from "./components/footer/Footer";
import Header from "./components/header/Header";
import Home from "./components/home/Home";
import SmallAnnouncements from "./components/announcements/SmallAnnouncements";
import CookieConsent from "./components/legal/CookieConsent";
import GenderPromptModal from "./components/common/GenderPromptModal";
import FortuneWheel from "./components/wheel/FortuneWheel";
import { initConsentAwareTracking, trackPageView } from "./utils/tracking";
import { captureUtmFromSearch } from "./utils/utmAttribution";
import CriticalIcon from "./components/common/CriticalIcon";
import { ensureRemixIcons } from "./utils/loadRemixIcons";
import { isLoggedIn } from "../utils/auth";
import { useAuth } from "./context/AuthContext";
import { useLanguage } from "./context/languageContext";
import { getCookie, setCookie } from "../utils/cookies";
import { fetchActiveAnnouncements } from "../utils/announcements";

// Warm perfumes catalog and Featured route chunk only after first user interaction
// (or long idle fallback) so initial load TBT and main-thread work stay minimal.
if (typeof window !== "undefined") {
  let warmed = false;
  const warmCatalog = async () => {
    if (warmed) return;
    warmed = true;
    try {
      loadFeatured().catch(() => {});
      const mod = await import("../utils/perfumes");
      await mod.getPerfumes().catch(() => {});
    } catch {}
  };
  const scheduleWarm = () => {
    const triggerOnInteraction = () => {
      window.removeEventListener("pointerdown", triggerOnInteraction);
      window.removeEventListener("keydown", triggerOnInteraction);
      window.removeEventListener("scroll", triggerOnInteraction);
      if ("requestIdleCallback" in window) {
        window.requestIdleCallback(() => warmCatalog(), { timeout: 2500 });
      } else {
        setTimeout(warmCatalog, 400);
      }
    };
    window.addEventListener("pointerdown", triggerOnInteraction, { once: true, passive: true });
    window.addEventListener("keydown", triggerOnInteraction, { once: true, passive: true });
    window.addEventListener("scroll", triggerOnInteraction, { once: true, passive: true });
    setTimeout(() => {
      if (!warmed) triggerOnInteraction();
    }, 9000);
  };
  if (document.readyState === "complete") {
    scheduleWarm();
  } else {
    window.addEventListener("load", scheduleWarm, { once: true });
  }
}

const loadFeatured = () => import("./components/featured/Featured");
const loadSets = () => import("./components/sets/Sets");
const loadAbout = () => import("./components/about/About");
const loadDiscount = () => import("./components/discount/Discount");
const loadNewBooks = () => import("./components/newbooks/NewBooks");
const loadTestimonial = () => import("./components/testimonial/Testimonial");
const loadContacts = () => import("./components/contacts/Contacts");
const loadCart = () => import("./components/cart/Cart");
const loadFavorites = () => import("./components/favorites/Favorites");
const loadCheckout = () => import("./components/checkout/Checkout");
const loadSearchResults = () => import("./components/searchresults/SearchResults");
const loadBookDetails = () => import("./components/bookdetails/BookDetails");
const loadProfile = () => import("./components/profile/Profile");
const loadMyCoupons = () => import("./components/coupons/MyCoupons");
const loadOrders = () => import("./components/orders/Orders");
const loadReturnsCenter = () => import("./components/orders/ReturnsCenter");
const loadPrivileged = () => import("./components/privileged/Privileged");
const loadLogin = () => import("./components/login/Login");
const loadSignUp = () => import("./components/signup/SignUp");
const loadJoin = () => import("./components/join/Join");
const loadNotFound = () => import("./components/notfound/NotFound");
const loadWardaAssistant = () => import("./components/warda/WardaAssistant");
const loadLegalPage = () => import("./components/legal/LegalPage");

const CHUNK_RELOAD_KEY = "warda_chunk_reload_at";

function isChunkLoadError(err) {
  const msg = String(err?.message || err || "");
  return /dynamically imported module|importing a module script failed|loading chunk|failed to fetch/i.test(
    msg,
  );
}

function lazyWithRetry(loader) {
  return lazy(() =>
    loader().catch((err) => {
      if (typeof window !== "undefined" && isChunkLoadError(err)) {
        const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || "0");
        if (!lastReload || Date.now() - lastReload > 15_000) {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
          window.location.reload();
          return new Promise(() => {});
        }
      }
      throw err;
    }),
  );
}

class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(err) {
    if (typeof window !== "undefined" && isChunkLoadError(err)) {
      const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || "0");
      if (!lastReload || Date.now() - lastReload > 15_000) {
        sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
        window.location.reload();
      }
    }
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="container"
          style={{
            minHeight: "55vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "1rem",
            textAlign: "center",
            padding: "3rem 1rem",
          }}
        >
          <p style={{ color: "#e8dcc8", margin: 0 }}>
            {this.props.t(
              "errors.pageUpdated",
              "Something went wrong while loading this page. Please reload.",
            )}
          </p>
          <button
            type="button"
            className="button"
            onClick={() => window.location.reload()}
          >
            {this.props.t("errors.reload", "Reload page")}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const Featured = lazyWithRetry(loadFeatured);
const Sets = lazyWithRetry(loadSets);
const About = lazyWithRetry(loadAbout);
const Discount = lazyWithRetry(loadDiscount);
const NewBooks = lazyWithRetry(loadNewBooks);
const Testimonial = lazyWithRetry(loadTestimonial);
const Contacts = lazyWithRetry(loadContacts);
const Cart = lazyWithRetry(loadCart);
const Favorites = lazyWithRetry(loadFavorites);
const Checkout = lazyWithRetry(loadCheckout);
const SearchResults = lazyWithRetry(loadSearchResults);
const BookDetails = lazyWithRetry(loadBookDetails);
const Profile = lazyWithRetry(loadProfile);
const MyCoupons = lazyWithRetry(loadMyCoupons);
const Orders = lazyWithRetry(loadOrders);
const ReturnsCenter = lazyWithRetry(loadReturnsCenter);
const Privileged = lazyWithRetry(loadPrivileged);
const Login = lazyWithRetry(loadLogin);
const SignUp = lazyWithRetry(loadSignUp);
const Join = lazyWithRetry(loadJoin);
const NotFound = lazyWithRetry(loadNotFound);
const WardaAssistant = lazyWithRetry(loadWardaAssistant);
const LegalPage = lazyWithRetry(loadLegalPage);

function DeferredWardaAssistant() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let triggered = false;
    const activate = () => {
      if (triggered) return;
      triggered = true;
      window.removeEventListener("pointerdown", activate);
      window.removeEventListener("keydown", activate);
      window.removeEventListener("scroll", activate);
      setReady(true);
    };
    window.addEventListener("pointerdown", activate, { once: true, passive: true });
    window.addEventListener("keydown", activate, { once: true, passive: true });
    window.addEventListener("scroll", activate, { once: true, passive: true });
    const timer = setTimeout(activate, 7000);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", activate);
      window.removeEventListener("keydown", activate);
      window.removeEventListener("scroll", activate);
    };
  }, []);

  if (!ready) return null;

  return (
    <Suspense fallback={null}>
      <WardaAssistant />
    </Suspense>
  );
}

const THEME_COOKIE_KEY = "alwarda_theme";

function getInitialTheme() {
  if (typeof document === "undefined") return false;
  try {
    const saved = getCookie(THEME_COOKIE_KEY)  || getCookie("theme");
    if (saved === "light") return true;
    if (saved === "dark") return false;
  } catch {
    // Ignore error
  }
  // Default: dark luxury theme for Al-Warda
  return false;
}

function GuestOnly({ children }) {
  const { isLoggedIn, loading } = useAuth();
  if (loading) {
    return (
      <div className="app-route-loader" role="status" aria-live="polite">
        <div className="app-route-loader__spinner" />
      </div>
    );
  }
  return isLoggedIn ? <Navigate to="/" replace /> : children;
}

function PrivateRoute({ children, redirectTo, privilegedOnly = false }) {
  const location = useLocation();
  const { isLoggedIn, isPrivileged, loading } = useAuth();

  if (loading) {
    return (
      <div className="app-route-loader" role="status" aria-live="polite">
        <div className="app-route-loader__spinner" />
      </div>
    );
  }

  if (!isLoggedIn) {
    const target =
      redirectTo ||
      `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`;
    return <Navigate to={target} replace />;
  }

  if (privilegedOnly && !isPrivileged) {
    return <Navigate to="/" replace />;
  }

  return children;
}

function App() {
  const [lightTheme, setLightTheme] = useState(getInitialTheme);
  const [announcements, setAnnouncements] = useState(() => {
    if (
      typeof window !== "undefined" &&
      Array.isArray(window.__WARDA_INITIAL_ANNOUNCEMENTS__)
    ) {
      return window.__WARDA_INITIAL_ANNOUNCEMENTS__;
    }
    return [];
  });
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const { t } = useLanguage();
  const shouldRestoreScroll = Boolean(
    location.state?.restoreCartScroll ||
    location.state?.restoreDiscountScroll ||
    location.state?.restoreHomeScroll,
  );

  // Continuously record scroll position on browsable listing pages so Back button restores exact scroll position
  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const path = window.location.pathname;
          if (!path.startsWith("/perfume")) {
            const currentY = window.scrollY;
            if (currentY > 0) {
              const scrollKey = `warda_scroll_${window.location.pathname}${window.location.search}`;
              sessionStorage.setItem(scrollKey, String(currentY));
            }
          }
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const pathname = location.pathname || "/";
    const ROUTE_SEO = {
      "/": {
        title: "Al-Warda Parfumes | Timeless Arabian Fragrances",
        description:
          "Discover your signature scent with Al-Warda Parfumes. Timeless Arabian fragrances, rare oud, precious amber, and Taif roses.",
      },
      "/featured": {
        title: "Catalog — Arabian & Niche Perfumes | Al-Warda Parfumes",
        description:
          "Explore our curated catalog of authentic Arabian and niche perfumes at Al-Warda Parfumes.",
      },
      "/shop": {
        title: "Catalog — Arabian & Niche Perfumes | Al-Warda Parfumes",
        description:
          "Explore our curated catalog of authentic Arabian and niche perfumes at Al-Warda Parfumes.",
      },
      "/sets": {
        title: "Discovery & Gift Sets | Al-Warda Parfumes",
        description:
          "Official Arabian fragrance discovery sets and luxury gift sets at Al-Warda Parfumes.",
      },
      "/discount": {
        title: "Special Offers & Deals | Al-Warda Parfumes",
        description:
          "Special offers on authentic Arabian and niche fragrances at Al-Warda Parfumes.",
      },
      "/new": {
        title: "New Arrivals | Al-Warda Parfumes",
        description:
          "Latest Arabian and niche fragrance arrivals at Al-Warda Parfumes.",
      },
      "/about": {
        title: "About Us | Al-Warda Parfumes",
        description:
          "Learn about Al-Warda Parfumes — our passion for authentic Arabian perfumery.",
      },
      "/contacts": {
        title: "Contacts | Al-Warda Parfumes",
        description:
          "Contact Al-Warda Parfumes concierge and customer support.",
      },
      "/reviews": {
        title: "Customer Reviews | Al-Warda Parfumes",
        description:
          "Verified customer reviews of Al-Warda Parfumes fragrances and service.",
      },
    };

    const isNoIndex = /^\/(?:login|signup|join|profile|orders|cart|checkout|privileged|admin|verify-email|404)(?:\/|$)/i.test(
      pathname,
    );
    const meta = ROUTE_SEO[pathname];
    if (meta) {
      document.title = meta.title;
      const descEl = document.querySelector('meta[name="description"]');
      if (descEl) descEl.setAttribute("content", meta.description);
    }

    const canonicalUrl = `https://al-warda.egor-grebennykov.workers.dev${pathname === "/shop" ? "/featured" : pathname}`;
    let canonicalEl = document.querySelector('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement("link");
      canonicalEl.setAttribute("rel", "canonical");
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute("href", canonicalUrl);

    let robotsEl = document.querySelector('meta[name="robots"]');
    if (!robotsEl) {
      robotsEl = document.createElement("meta");
      robotsEl.setAttribute("name", "robots");
      document.head.appendChild(robotsEl);
    }
    robotsEl.setAttribute(
      "content",
      isNoIndex ? "noindex, nofollow" : "index, follow",
    );

    captureUtmFromSearch(location.search);
    initConsentAwareTracking();
    trackPageView(pathname);
  }, [location.pathname, location.search]);

  const hasSsrAnnouncementsRef = useRef(
    typeof window !== "undefined" &&
      Array.isArray(window.__WARDA_INITIAL_ANNOUNCEMENTS__),
  );

  useEffect(() => {
    if (hasSsrAnnouncementsRef.current && location.pathname === "/") {
      hasSsrAnnouncementsRef.current = false;
      return;
    }
    let cancelled = false;
    fetchActiveAnnouncements()
      .then((items) => {
        if (!cancelled && Array.isArray(items)) {
          setAnnouncements(items);
        }
      })
      .catch((err) => console.warn("Failed to load active announcements:", err));

    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname !== "/") {
      ensureRemixIcons();
    }
  }, [location.pathname]);

  useEffect(() => {
    // Defer background prefetching until user interaction or extended idle
    // so it never competes with homepage critical resources on first load
    let prefetched = false;
    const runIdlePrefetch = () => {
      if (prefetched) return;
      prefetched = true;
      window.removeEventListener("pointerdown", onInteract);
      window.removeEventListener("keydown", onInteract);
      window.removeEventListener("scroll", onInteract);
      fetch("/api/warmup", { method: "POST" }).catch(() => {});
      loadFeatured();
      loadDiscount();
      loadNewBooks();
      loadBookDetails();
      loadSearchResults();
    };
    const onInteract = () => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(runIdlePrefetch, { timeout: 3000 });
      } else {
        setTimeout(runIdlePrefetch, 500);
      }
    };
    window.addEventListener("pointerdown", onInteract, { once: true, passive: true });
    window.addEventListener("keydown", onInteract, { once: true, passive: true });
    window.addEventListener("scroll", onInteract, { once: true, passive: true });
    const timer = setTimeout(onInteract, 10000);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", onInteract);
      window.removeEventListener("keydown", onInteract);
      window.removeEventListener("scroll", onInteract);
    };
  }, []);

  const prevPathnameRef = useRef(location.pathname);

  useEffect(() => {
    const prevPathname = prevPathnameRef.current;
    prevPathnameRef.current = location.pathname;

    // When returning via Back button (POP navigation):
    if (navigationType === "POP") {
      const path = location.pathname || "";
      if (!path.startsWith("/perfume")) {
        const scrollKey = `warda_scroll_${location.pathname}${location.search}`;
        const savedY = Number(sessionStorage.getItem(scrollKey));
        if (Number.isFinite(savedY) && savedY > 0) {
          let attempts = 0;
          const tryRestore = () => {
            const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
            if (scrollableHeight >= savedY || attempts > 25) {
              window.scrollTo({ top: savedY, behavior: "instant" });
            } else {
              attempts++;
              requestAnimationFrame(tryRestore);
            }
          };
          requestAnimationFrame(tryRestore);
          return;
        }
      }
    }

    // Only query-string changed on the same page (e.g. catalog filters) -> keep scroll position
    if (prevPathname === location.pathname && navigationType !== "POP") {
      return;
    }

    if (shouldRestoreScroll) return;
    // Do not force scroll-to-top when preventScrollReset is set (e.g. catalog filters, privileged tabs)
    if (location.state?.preventScrollReset) return;
    // Do not force scroll-to-top when switching tabs inside /privileged, /priviledged, /admin, or /orders
    const path = location.pathname || "";
    if (/^\/(privileged|priviledged|admin|orders)\/[^/]+/i.test(path)) {
      return;
    }
    window.scrollTo(0, 0);
  }, [location.pathname, location.search, navigationType, shouldRestoreScroll, location.state]);

  useEffect(() => {
    document.body.classList.toggle("dark-theme", !lightTheme);
    document.documentElement.classList.toggle("dark-theme", !lightTheme);
    setCookie(THEME_COOKIE_KEY, lightTheme ? "light" : "dark");
  }, [lightTheme]);

  const theme = () => {
    setLightTheme((currentTheme) => !currentTheme);
  };

  const login = () => navigate(`/login${location.search}`);
  const signUp = () => navigate(`/sign-up${location.search}`);
  const closeAuth = () => navigate("/");

  return (
    <>
      <Header
        theme={theme}
        isLight={lightTheme}
        onSearch={() => navigate("/search")}
      />
      {announcements.some((item) => item && item.type === "small") && (
        <div className="container" style={{ paddingTop: "1rem", paddingBottom: "0.25rem" }}>
          <SmallAnnouncements items={announcements} />
        </div>
      )}
      <RouteErrorBoundary resetKey={`${location.pathname}${location.search}`} t={t}>
      <Suspense
        fallback={
          <div className="app-route-loader" role="status" aria-live="polite">
            <div className="app-route-loader__spinner" />
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<Home />} />
          <Route
            path="/login"
            element={
              <GuestOnly>
                <Login onSignUp={signUp} onClose={closeAuth} />
              </GuestOnly>
            }
          />
          <Route
            path="/sign-up"
            element={
              <GuestOnly>
                <SignUp onLogin={login} onClose={closeAuth} />
              </GuestOnly>
            }
          />
          <Route path="/join" element={<Join />} />
          <Route
            path="/profile"
            element={
              <PrivateRoute>
                <Profile />
              </PrivateRoute>
            }
          />
          <Route
            path="/coupons"
            element={
              <PrivateRoute>
                <MyCoupons />
              </PrivateRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <PrivateRoute>
                <Orders defaultTab="current" key="orders-current" />
              </PrivateRoute>
            }
          />
          <Route
            path="/orders/returns"
            element={
              <PrivateRoute>
                <ReturnsCenter />
              </PrivateRoute>
            }
          />
          <Route path="/returns/guest" element={<ReturnsCenter guest />} />
          <Route
            path="/orders/:tab"
            element={
              <PrivateRoute>
                <Orders />
              </PrivateRoute>
            }
          />
          <Route
            path="/privileged"
            element={
              <PrivateRoute privilegedOnly>
                <Privileged />
              </PrivateRoute>
            }
          />
          <Route
            path="/privileged/:tab"
            element={
              <PrivateRoute privilegedOnly>
                <Privileged />
              </PrivateRoute>
            }
          />
          <Route
            path="/privileged/:tab/:subTab"
            element={
              <PrivateRoute privilegedOnly>
                <Privileged />
              </PrivateRoute>
            }
          />
          <Route
            path="/priviledged"
            element={
              <PrivateRoute privilegedOnly>
                <Privileged />
              </PrivateRoute>
            }
          />
          <Route
            path="/priviledged/:tab"
            element={
              <PrivateRoute privilegedOnly>
                <Privileged />
              </PrivateRoute>
            }
          />
          <Route
            path="/priviledged/:tab/:subTab"
            element={
              <PrivateRoute privilegedOnly>
                <Privileged />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <PrivateRoute privilegedOnly>
                <Privileged />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/:tab"
            element={
              <PrivateRoute privilegedOnly>
                <Privileged />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/:tab/:subTab"
            element={
              <PrivateRoute privilegedOnly>
                <Privileged />
              </PrivateRoute>
            }
          />
          <Route
            path="/cart"
            element={<Cart onSearch={() => navigate("/search")} />}
          />
          <Route path="/favorites" element={<Favorites />} />
          <Route
            path="/checkout"
            element={<Checkout />}
          />
          <Route path="/search" element={<SearchResults />} />
          <Route path="/search/:query" element={<SearchResults />} />
          <Route path="/perfume" element={<BookDetails />} />
          <Route path="/perfume/:bookId" element={<BookDetails />} />
          <Route path="/book" element={<BookDetails />} />
          <Route path="/book/:bookId" element={<BookDetails />} />
          <Route path="/shop" element={<Featured />} />
          <Route path="/featured" element={<Featured />} />
          <Route path="/sets" element={<Sets />} />
          <Route path="/try-and-discover" element={<Sets />} />
          <Route path="/discovery" element={<Sets />} />
          <Route path="/discount" element={<Discount />} />
          <Route path="/new" element={<NewBooks />} />
          <Route path="/about" element={<About />} />
          <Route path="/testimonial" element={<About />} />
          <Route path="/reviews" element={<Testimonial />} />
          <Route path="/contacts" element={<Contacts />} />
          <Route path="/contact" element={<LegalPage slug="contact" />} />
          <Route path="/terms" element={<LegalPage slug="terms" />} />
          <Route path="/privacy-policy" element={<LegalPage slug="privacy-policy" />} />
          <Route path="/cookie-policy" element={<LegalPage slug="cookie-policy" />} />
          <Route path="/returns-refunds" element={<LegalPage slug="returns-refunds" />} />
          <Route path="/shipping" element={<LegalPage slug="shipping" />} />
          <Route path="/legal-information" element={<LegalPage slug="legal-information" />} />
          <Route path="/404" element={<NotFound />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      </RouteErrorBoundary>

      <main className="main"></main>
      <DeferredWardaAssistant />
      <FortuneWheel />
      <GenderPromptModal />
      <CookieConsent />
      <Footer />
      <button
        type="button"
        className="scrollup"
        id="scroll-up"
        aria-label="Scroll to top"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      >
        <CriticalIcon name="arrow-up-line" />
      </button>
    </>
  );
}

export default App;
