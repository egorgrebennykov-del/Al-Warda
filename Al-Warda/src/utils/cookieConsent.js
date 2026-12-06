export const COOKIE_CONSENT_KEY = "alwarda_cookie_consent";
export const COOKIE_CONSENT_VERSION = "1.1";
export const PRIVACY_POLICY_VERSION = "1.4";
export const COOKIE_SETTINGS_EVENT = "alwarda-open-cookie-settings";
export const COOKIE_CONSENT_UPDATED_EVENT = "alwarda-cookie-consent-updated";

function isSecureContextLocation() {
  return (
    typeof window !== "undefined" &&
    window.location &&
    window.location.protocol === "https:"
  );
}

function readConsentCookie() {
  if (typeof document === "undefined") return null;
  const target = `${encodeURIComponent(COOKIE_CONSENT_KEY)}=`;
  const parts = document.cookie ? document.cookie.split("; ") : [];
  for (const part of parts) {
    if (part.startsWith(target)) {
      try {
        return JSON.parse(decodeURIComponent(part.slice(target.length)));
      } catch {
        return null;
      }
    }
  }
  return null;
}

function writeConsentCookie(record) {
  if (typeof document === "undefined") return;
  const maxAge = 180 * 24 * 60 * 60;
  const secureAttr = isSecureContextLocation() ? "; Secure" : "";
  document.cookie = `${encodeURIComponent(COOKIE_CONSENT_KEY)}=${encodeURIComponent(
    JSON.stringify(record),
  )}; max-age=${maxAge}; path=/; SameSite=Lax${secureAttr}`;
}

function normalizeConsent(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.timestamp !== "string" || !raw.timestamp) return null;
  // Invalidate stored consent if the consent policy version has changed
  if (String(raw.version || "") !== COOKIE_CONSENT_VERSION) return null;
  return {
    version: COOKIE_CONSENT_VERSION,
    privacyPolicyVersion: String(raw.privacyPolicyVersion || PRIVACY_POLICY_VERSION),
    privacyPolicyAcknowledged: raw.privacyPolicyAcknowledged !== false,
    cookiesConsentSaved: true,
    timestamp: raw.timestamp,
    necessary: true,
    analytics: Boolean(raw.analytics),
    marketing: Boolean(raw.marketing),
    decision:
      raw.decision === "accept_all" ||
      raw.decision === "reject_optional" ||
      raw.decision === "custom"
        ? raw.decision
        : "custom",
  };
}

export function getCookieConsent() {
  try {
    if (typeof localStorage !== "undefined") {
      const stored = localStorage.getItem(COOKIE_CONSENT_KEY);
      if (stored) {
        const parsed = normalizeConsent(JSON.parse(stored));
        if (parsed) return parsed;
      }
    }
  } catch {
    // Fallback to cookie
  }
  return normalizeConsent(readConsentCookie());
}

export function saveCookieConsent({
  analytics = false,
  marketing = false,
  decision = "custom",
  privacyPolicyAcknowledged = true,
} = {}) {
  const record = {
    version: COOKIE_CONSENT_VERSION,
    privacyPolicyVersion: PRIVACY_POLICY_VERSION,
    privacyPolicyAcknowledged: Boolean(privacyPolicyAcknowledged),
    cookiesConsentSaved: true,
    timestamp: new Date().toISOString(),
    necessary: true,
    analytics: Boolean(analytics),
    marketing: Boolean(marketing),
    decision,
  };
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(record));
    }
  } catch {
    // Ignore storage quota errors
  }
  writeConsentCookie(record);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(COOKIE_CONSENT_UPDATED_EVENT, { detail: record }),
    );
  }
  return record;
}

export function acceptAllCookies() {
  return saveCookieConsent({
    analytics: true,
    marketing: true,
    decision: "accept_all",
  });
}

export function rejectOptionalCookies() {
  return saveCookieConsent({
    analytics: false,
    marketing: false,
    decision: "reject_optional",
  });
}

export function hasConsentFor(category) {
  if (category === "necessary") return true;
  const consent = getCookieConsent();
  if (!consent) return false;
  if (category === "analytics") return Boolean(consent.analytics);
  if (category === "marketing") return Boolean(consent.marketing);
  return false;
}

/**
 * Gate for any optional script/callback: executes only if the user has granted
 * explicit consent for the given category ("analytics" | "marketing").
 */
export function runIfConsented(category, callback) {
  if (typeof callback !== "function") return false;
  if (!hasConsentFor(category)) return false;
  callback();
  return true;
}

export function openCookieSettings() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(COOKIE_SETTINGS_EVENT));
  }
}
