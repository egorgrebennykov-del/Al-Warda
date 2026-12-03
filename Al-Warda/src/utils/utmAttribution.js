/**
 * In-memory UTM campaign attribution helper (zero cookies, zero localStorage,
 * zero sessionStorage, zero PII).
 *
 * Captures standard Instagram/ad UTM parameters from landing URLs into a
 * module-scoped JavaScript variable so attribution survives React Router SPA
 * navigation (Home -> Catalog -> Product -> PreLaunchNotify) without touching
 * browser terminal storage (ePrivacy Directive Art. 5(3) compliant).
 * Resets automatically on full page reload or tab close.
 */

const ALLOWED_UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
];
const SAFE_UTM_VALUE_RE = /^[a-zA-Z0-9._-]+$/;

let inMemoryUtm = {};

export function sanitizeUtmObject(raw = {}) {
  if (!raw || typeof raw !== "object") return {};
  const clean = {};
  for (const key of ALLOWED_UTM_KEYS) {
    const val = String(raw[key] || "").trim().slice(0, 64);
    if (val && SAFE_UTM_VALUE_RE.test(val)) {
      clean[key] = val;
    }
  }
  return clean;
}

export function captureUtmFromSearch(search = "") {
  const params = new URLSearchParams(String(search || ""));
  const found = {};
  for (const key of ALLOWED_UTM_KEYS) {
    const val = (params.get(key) || "").trim().slice(0, 64);
    if (val && SAFE_UTM_VALUE_RE.test(val)) {
      found[key] = val;
    }
  }
  if (Object.keys(found).length > 0) {
    inMemoryUtm = { ...found };
    return { ...inMemoryUtm };
  }
  return getStoredSessionUtm();
}

export function getStoredSessionUtm() {
  return { ...inMemoryUtm };
}

export function _resetUtmStateForTests() {
  inMemoryUtm = {};
}
