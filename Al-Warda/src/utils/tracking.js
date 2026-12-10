/**
 * Consent-Gated Analytics & Marketing Tracker (Google Tag Manager + Meta Pixel)
 *
 * Strictly enforces ePrivacy Directive Art. 5(3) and GDPR Art. 6(1)(a):
 * - NEVER loads Meta Pixel unless `marketing` consent is explicitly granted AND VITE_META_PIXEL_ID is configured.
 * - NEVER loads Google Tag Manager unless analytics or marketing consent is explicitly granted.
 * - NEVER invents a Pixel ID or Measurement ID.
 * - NEVER transmits PII (emails, names, phone numbers, addresses) in analytics/marketing events.
 * - Deduplicates rapid identical events and halts tracking immediately upon consent withdrawal.
 */

import { COOKIE_CONSENT_UPDATED_EVENT, hasConsentFor } from "./cookieConsent.js";

const GTM_CONTAINER_ID = "GTM-ML72ZPTN";
const PII_KEY_RE =
  /email|mail|phone|tel|mobile|first_?name|last_?name|full_?name|customer_?name|^name$|address|street|city|postal|zip|password|token|session|user_?id|ip/i;
const EMAIL_VALUE_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_VALUE_RE = /(?:\+?\d[\d\s\-()]{6,}\d)/;

const state = {
  metaLoaded: false,
  metaInitializedId: null,
  gtmLoaded: false,
  gtmInitialized: false,
  listenerBound: false,
  recentEvents: new Map(),
};

function getEnvValue(key, overrideConfig) {
  if (overrideConfig && key in overrideConfig) {
    return String(overrideConfig[key] || "").trim();
  }
  try {
    return String(import.meta.env?.[key] || "").trim();
  } catch {
    return "";
  }
}

/**
 * Strips any PII fields or values resembling email/phone from event payloads.
 */
export function sanitizeTrackingPayload(payload = {}) {
  if (!payload || typeof payload !== "object") return {};
  const clean = {};
  for (const [k, v] of Object.entries(payload)) {
    if (PII_KEY_RE.test(k)) continue;
    if (v === undefined || v === null) continue;
    if (typeof v === "string") {
      if (EMAIL_VALUE_RE.test(v) || PHONE_VALUE_RE.test(v)) continue;
      clean[k] = v.slice(0, 120);
    } else if (typeof v === "number" || typeof v === "boolean") {
      clean[k] = v;
    }
  }
  return clean;
}

function isDuplicateEvent(key, windowMs = 2000) {
  const now = Date.now();
  const prev = state.recentEvents.get(key);
  if (prev && now - prev < windowMs) {
    return true;
  }
  state.recentEvents.set(key, now);
  if (state.recentEvents.size > 100) {
    for (const [k, ts] of state.recentEvents.entries()) {
      if (now - ts >= windowMs) state.recentEvents.delete(k);
    }
  }
  return false;
}

function injectExternalScript(src, id) {
  if (typeof document === "undefined") return false;
  if (document.getElementById(id)) return false;
  const s = document.createElement("script");
  s.id = id;
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
  return true;
}

function ensureMetaPixelLoaded(pixelId) {
  if (!pixelId || typeof window === "undefined") return false;
  if (!hasConsentFor("marketing")) return false;

  if (!window.fbq) {
    const fbq = function (...args) {
      fbq.callMethod ? fbq.callMethod.apply(fbq, args) : fbq.queue.push(args);
    };
    fbq.queue = [];
    fbq.loaded = true;
    fbq.version = "2.0";
    window.fbq = fbq;
    window._fbq = fbq;
  }

  if (!state.metaLoaded) {
    injectExternalScript(
      "https://connect.facebook.net/en_US/fbevents.js",
      "warda-meta-pixel-script",
    );
    state.metaLoaded = true;
  }

  if (state.metaInitializedId !== pixelId) {
    window.fbq("consent", "grant");
    window.fbq("init", pixelId);
    state.metaInitializedId = pixelId;
  } else {
    window.fbq("consent", "grant");
  }
  return true;
}

function syncGoogleConsent() {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag("consent", "update", {
    analytics_storage: hasConsentFor("analytics") ? "granted" : "denied",
    ad_storage: hasConsentFor("marketing") ? "granted" : "denied",
    ad_user_data: hasConsentFor("marketing") ? "granted" : "denied",
    ad_personalization: hasConsentFor("marketing") ? "granted" : "denied",
  });
}

function ensureGoogleTagManagerLoaded(containerId) {
  if (!containerId || typeof window === "undefined") return false;
  if (!hasConsentFor("analytics")) return false;

  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function (...args) {
      window.dataLayer.push(args);
    };
  }

  if (!state.gtmInitialized) {
    window.gtag("consent", "default", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    window.gtag("js", new Date());
    state.gtmInitialized = true;
  }
  syncGoogleConsent();

  if (!state.gtmLoaded) {
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    injectExternalScript(
      `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(containerId)}`,
      "warda-gtm-script",
    );
    state.gtmLoaded = true;
  }
  return true;
}

export function syncTrackingWithConsent(config) {
  const pixelId = getEnvValue("VITE_META_PIXEL_ID", config);

  const marketingAllowed = hasConsentFor("marketing");
  const analyticsAllowed = hasConsentFor("analytics");
  if (analyticsAllowed) {
    ensureGoogleTagManagerLoaded(GTM_CONTAINER_ID);
  } else {
    syncGoogleConsent();
  }

  if (pixelId) {
    if (marketingAllowed) {
      ensureMetaPixelLoaded(pixelId);
    } else if (typeof window !== "undefined" && typeof window.fbq === "function") {
      window.fbq("consent", "revoke");
    }
  }

  return {
    marketingActive: Boolean(pixelId && marketingAllowed),
    analyticsActive: Boolean(GTM_CONTAINER_ID && analyticsAllowed),
  };
}

export function initConsentAwareTracking(config) {
  syncTrackingWithConsent(config);
  if (typeof window !== "undefined" && !state.listenerBound) {
    state.listenerBound = true;
    window.addEventListener(COOKIE_CONSENT_UPDATED_EVENT, () => {
      syncTrackingWithConsent(config);
    });
  }
}

export function trackPageView(pathname, config) {
  const cleanPath = String(pathname || "/").slice(0, 200);
  if (isDuplicateEvent(`PageView:${cleanPath}`, 1500)) return false;

  const { marketingActive, analyticsActive } = syncTrackingWithConsent(config);
  let fired = false;

  if (marketingActive && typeof window !== "undefined" && typeof window.fbq === "function") {
    window.fbq("track", "PageView");
    fired = true;
  }
  if (analyticsActive && typeof window !== "undefined" && typeof window.gtag === "function") {
    window.gtag("event", "page_view", { page_path: cleanPath });
    fired = true;
  }
  return fired;
}

export function trackViewContent(details = {}, config) {
  const safe = sanitizeTrackingPayload({
    content_ids: details.contentId ? String(details.contentId) : undefined,
    content_name: details.contentName,
    content_category: details.contentCategory,
    content_type: "product",
    value: typeof details.value === "number" ? details.value : undefined,
    currency: details.currency || "EUR",
  });
  const key = `ViewContent:${safe.content_ids || safe.content_name || ""}`;
  if (isDuplicateEvent(key, 2000)) return false;

  const { marketingActive, analyticsActive } = syncTrackingWithConsent(config);
  let fired = false;

  if (marketingActive && typeof window !== "undefined" && typeof window.fbq === "function") {
    window.fbq("track", "ViewContent", safe);
    fired = true;
  }
  if (analyticsActive && typeof window !== "undefined" && typeof window.gtag === "function") {
    window.gtag("event", "view_item", safe);
    fired = true;
  }
  return fired;
}

export function trackSearch(searchQuery, config) {
  const safe = sanitizeTrackingPayload({ search_string: String(searchQuery || "").trim() });
  if (!safe.search_string) return false;
  if (isDuplicateEvent(`Search:${safe.search_string}`, 2000)) return false;

  const { marketingActive, analyticsActive } = syncTrackingWithConsent(config);
  let fired = false;

  if (marketingActive && typeof window !== "undefined" && typeof window.fbq === "function") {
    window.fbq("track", "Search", safe);
    fired = true;
  }
  if (analyticsActive && typeof window !== "undefined" && typeof window.gtag === "function") {
    window.gtag("event", "search", { search_term: safe.search_string });
    fired = true;
  }
  return fired;
}

export function trackLead(meta = {}, config) {
  const safe = sanitizeTrackingPayload({
    content_name: meta.source || "prelaunch_launch_notification",
  });
  if (isDuplicateEvent(`Lead:${safe.content_name}`, 3000)) return false;

  const { marketingActive, analyticsActive } = syncTrackingWithConsent(config);
  let fired = false;

  if (marketingActive && typeof window !== "undefined" && typeof window.fbq === "function") {
    window.fbq("track", "Lead", safe);
    fired = true;
  }
  if (analyticsActive && typeof window !== "undefined" && typeof window.gtag === "function") {
    window.gtag("event", "generate_lead", safe);
    fired = true;
  }
  return fired;
}

export function _resetTrackingStateForTests() {
  state.metaLoaded = false;
  state.metaInitializedId = null;
  state.gtmLoaded = false;
  state.gtmInitialized = false;
  state.listenerBound = false;
  state.recentEvents.clear();
}
