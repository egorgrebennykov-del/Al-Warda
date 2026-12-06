/**
 * Server-side Speedy & Econt Delivery Points Lookup, Verification & Address Validation Service
 *
 * - Runs on both Cloudflare Workers and Node 20+ (pure Fetch API, zero extra dependencies).
 * - Uses official Econt JSON API (ee.econt.com) and official Speedy REST API (api.speedy.bg)
 *   with official Speedy office details fallback (services.speedy.bg/officesmap_v2/getOfficeDetails.php).
 * - Never trusts client-submitted office names, addresses, or types: always verifies against the carrier.
 * - Never exposes API credentials or internal upstream errors to clients.
 */

import workerEnv from "./workerEnv.js";

export const ECONT_OFFICES_URL =
  "https://ee.econt.com/services/Nomenclatures/NomenclaturesService.getOffices.json";
export const ECONT_VALIDATE_ADDRESS_URL =
  "https://ee.econt.com/services/Nomenclatures/AddressService.validateAddress.json";
export const SPEEDY_OFFICES_API_URL =
  "https://api.speedy.bg/v1/location/office/";
export const SPEEDY_VALIDATE_ADDRESS_URL =
  "https://api.speedy.bg/v1/validation/address";
export const SPEEDY_PUBLIC_OFFICE_DETAILS_URL =
  "https://services.speedy.bg/officesmap_v2/getOfficeDetails.php";

const COUNTRY_MAP = {
  BG: { iso2: "BG", econtCode3: "BGR", speedyCountryId: 100 },
  RO: { iso2: "RO", econtCode3: "ROU", speedyCountryId: 642 },
  GR: { iso2: "GR", econtCode3: "GRC", speedyCountryId: 300 },
};

const VALID_PROVIDERS = new Set(["speedy", "econt"]);
const VALID_DELIVERY_TYPES = new Set(["office", "locker", "courier"]);

// 15-minute in-memory cache for office lists per provider+country
const CACHE_TTL_MS = 15 * 60 * 1000;
const officesCache = new Map();

export function clearDeliveryPointsCache() {
  officesCache.clear();
}

function getMergedEnv(env = {}) {
  return {
    ...(workerEnv || {}),
    ...(globalThis.process?.env || {}),
    ...(env || {}),
  };
}

export function normalizeProvider(provider = "") {
  const val = String(provider || "").trim().toLowerCase();
  if (val.includes("speedy")) return "speedy";
  if (val.includes("econt")) return "econt";
  return VALID_PROVIDERS.has(val) ? val : "";
}

export function normalizeDeliveryType(deliveryType = "") {
  const val = String(deliveryType || "").trim().toLowerCase();
  if (val === "apt" || val === "aps" || val === "mps" || val === "econtomat" || val === "locker" || val === "automat") {
    return "locker";
  }
  if (val === "office") return "office";
  if (val === "courier" || val === "door" || val === "address") return "courier";
  return VALID_DELIVERY_TYPES.has(val) ? val : "";
}

export function parseDeliveryMethodId(methodId = "") {
  const id = String(methodId || "").trim().toLowerCase();
  if (id === "speedy_office") return { provider: "speedy", deliveryType: "office" };
  if (id === "speedy_locker" || id === "speedy_apt" || id === "ro_locker" || id === "gr_locker") {
    return { provider: "speedy", deliveryType: "locker" };
  }
  if (id === "speedy_courier" || id === "speedy_door" || id === "ro_door" || id === "gr_door") {
    return { provider: "speedy", deliveryType: "courier" };
  }
  if (id === "econt_office") return { provider: "econt", deliveryType: "office" };
  if (id === "econt_locker" || id === "econt_aps" || id === "econt_econtomat") return { provider: "econt", deliveryType: "locker" };
  if (id === "econt_courier" || id === "econt_door") return { provider: "econt", deliveryType: "courier" };
  if (id === "bg_door") return { provider: "econt", deliveryType: "courier" };
  return { provider: "", deliveryType: "" };
}

function formatEpochTime(ms) {
  const num = Number(ms);
  if (!Number.isFinite(num) || num <= 0) return "";
  try {
    const d = new Date(num);
    const hh = String(d.getUTCHours()).padStart(2, "0");
    const mm = String(d.getUTCMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  } catch {
    return "";
  }
}

function formatEcontHours(raw = {}) {
  const from = formatEpochTime(raw.normalBusinessHoursFrom);
  const to = formatEpochTime(raw.normalBusinessHoursTo);
  const satFrom = formatEpochTime(raw.halfDayBusinessHoursFrom);
  const satTo = formatEpochTime(raw.halfDayBusinessHoursTo);
  if (raw.isAPS || raw.isMPS) {
    if (!from || !to) return "24/7";
  }
  const parts = [];
  if (from && to) parts.push(`Mon–Fri: ${from}–${to}`);
  if (satFrom && satTo) parts.push(`Sat: ${satFrom}–${satTo}`);
  return parts.join(", ");
}

function formatSpeedyHours(raw = {}) {
  const from = String(raw.workingTimeFrom || "").trim();
  const to = String(raw.workingTimeTo || "").trim();
  const satFrom = String(raw.workingTimeHalfFrom || "").trim();
  const satTo = String(raw.workingTimeHalfTo || "").trim();
  if (String(raw.type || "").toUpperCase() === "APT" && (!from || (from === "00:00" && to === "23:59"))) {
    return "24/7";
  }
  const parts = [];
  if (from && to && !(from === "00:00" && to === "00:00")) {
    parts.push(`Mon–Fri: ${from}–${to}`);
  }
  if (satFrom && satTo && !(satFrom === "00:00" && satTo === "00:00")) {
    parts.push(`Sat: ${satFrom}–${satTo}`);
  }
  return parts.join(", ");
}

function buildDeliveryServiceName(provider, deliveryType) {
  if (provider === "speedy") {
    if (deliveryType === "locker") return "Speedy — Автомат (APT)";
    if (deliveryType === "courier") return "Speedy — Курьер до адреса";
    return "Speedy — Офис";
  }
  if (provider === "econt") {
    if (deliveryType === "locker") return "Econt — Еконтомат (APS)";
    if (deliveryType === "courier") return "Econt — Курьер до адреса";
    return "Econt — Офис";
  }
  return "";
}

export function normalizeEcontOffice(raw = {}, fallbackCountryIso = "BG") {
  const isLocker = Boolean(raw.isAPS || raw.isMPS || raw.isDrive);
  const rawType = raw.isMPS ? "MPS" : raw.isAPS ? "APS" : "OFFICE";
  const deliveryType = isLocker ? "locker" : "office";
  const addr = raw.address && typeof raw.address === "object" ? raw.address : {};
  const cityObj = addr.city && typeof addr.city === "object" ? addr.city : {};
  const countryObj = cityObj.country && typeof cityObj.country === "object" ? cityObj.country : {};
  const loc = addr.location && typeof addr.location === "object" ? addr.location : {};
  const countryCode = String(countryObj.code2 || fallbackCountryIso || "BG").toUpperCase();
  const officeId = raw.id != null ? String(raw.id).trim() : "";
  const officeCode = raw.code != null ? String(raw.code).trim() : officeId;
  const officeName = String(raw.name || raw.nameEn || "").trim();
  const city = String(cityObj.name || cityObj.nameEn || "").trim();
  const fullAddress = String(addr.fullAddress || addr.fullAddressEn || "").trim().replace(/\s+/g, " ");
  const lat = Number(loc.latitude);
  const lng = Number(loc.longitude);

  return {
    provider: "econt",
    deliveryType,
    rawType,
    id: officeId,
    code: officeCode,
    name: officeName,
    nameEn: String(raw.nameEn || officeName).trim(),
    city,
    cityEn: String(cityObj.nameEn || city).trim(),
    postCode: String(cityObj.postCode || "").trim(),
    countryCode,
    fullAddress: fullAddress || [city, officeName].filter(Boolean).join(", "),
    latitude: Number.isFinite(lat) ? lat : null,
    longitude: Number.isFinite(lng) ? lng : null,
    workingHours: formatEcontHours(raw),
    pickupAllowed: true,
    isAPS: Boolean(raw.isAPS),
    isMPS: Boolean(raw.isMPS),
  };
}

export function normalizeSpeedyOffice(raw = {}, fallbackCountryIso = "BG") {
  const rawType = String(raw.type || "OFFICE").trim().toUpperCase();
  const isLocker = rawType === "APT" || rawType === "LOCKER";
  const deliveryType = isLocker ? "locker" : "office";
  const addr = raw.address && typeof raw.address === "object" ? raw.address : {};
  const countryId = Number(addr.countryId || 0);
  let countryCode = fallbackCountryIso;
  if (countryId === 100) countryCode = "BG";
  else if (countryId === 642) countryCode = "RO";
  else if (countryId === 300) countryCode = "GR";

  const officeId = raw.id != null ? String(raw.id).trim() : "";
  const officeName = String(raw.name || raw.nameEn || "").trim();
  const city = String(addr.siteName || addr.siteAddressString || "").replace(/^гр\.\s*|^с\.\s*/i, "").trim();
  const fullAddress = String(
    addr.fullAddressString ||
      [addr.siteAddressString, addr.localAddressString].filter(Boolean).join(", "),
  )
    .trim()
    .replace(/\s+/g, " ");
  const lat = Number(addr.y ?? raw.latitude);
  const lng = Number(addr.x ?? raw.longitude);

  return {
    provider: "speedy",
    deliveryType,
    rawType,
    id: officeId,
    code: officeId,
    name: officeName,
    nameEn: String(raw.nameEn || officeName).trim(),
    city,
    cityEn: city,
    siteId: raw.siteId ?? addr.siteId ?? null,
    postCode: String(addr.postCode || "").trim(),
    countryCode,
    fullAddress: fullAddress || [city, officeName].filter(Boolean).join(", "),
    latitude: Number.isFinite(lat) ? lat : null,
    longitude: Number.isFinite(lng) ? lng : null,
    workingHours: formatSpeedyHours(raw),
    pickupAllowed: raw.pickUpAllowed !== false,
    dropOffAllowed: raw.dropOffAllowed !== false,
  };
}

export function buildCanonicalDeliverySnapshot(point, { validationStatus = "verified", verifiedAt = new Date().toISOString() } = {}) {
  const serviceName = buildDeliveryServiceName(point.provider, point.deliveryType);
  return {
    delivery_provider: point.provider,
    delivery_type: point.deliveryType,
    delivery_office_id: String(point.id || ""),
    delivery_office_code: String(point.code || point.id || ""),
    delivery_office_name: String(point.name || ""),
    delivery_city: String(point.city || ""),
    delivery_full_address: String(point.fullAddress || ""),
    delivery_latitude: point.latitude ?? null,
    delivery_longitude: point.longitude ?? null,
    delivery_service_name: serviceName,
    delivery_validation_status: validationStatus,
    workingHours: point.workingHours || "",
    postCode: point.postCode || "",
    countryCode: point.countryCode || "BG",
    rawType: point.rawType || "",
    siteId: point.siteId ?? null,
    verifiedAt,
    // Ready-to-use courier waybill payload guaranteed to match the verified delivery point
    waybillPayload:
      point.provider === "speedy"
        ? {
            carrier: "speedy",
            pickupOfficeId: Number(point.id) || point.id,
            officeType: point.rawType || (point.deliveryType === "locker" ? "APT" : "OFFICE"),
            siteId: point.siteId ?? null,
            city: point.city,
            fullAddress: point.fullAddress,
            verifiedAt,
          }
        : {
            carrier: "econt",
            officeCode: String(point.code || point.id || ""),
            officeId: Number(point.id) || point.id,
            officeType: point.rawType || (point.deliveryType === "locker" ? "APS" : "OFFICE"),
            city: point.city,
            postCode: point.postCode || "",
            fullAddress: point.fullAddress,
            verifiedAt,
          },
  };
}

async function fetchWithTimeout(fetchImpl, url, options = {}, timeoutMs = 9000) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetchImpl(url, {
      ...options,
      ...(controller ? { signal: controller.signal } : {}),
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fetchEcontOffices({
  countryCode = "BG",
  env = {},
  fetchImpl = globalThis.fetch,
} = {}) {
  const country = COUNTRY_MAP[String(countryCode || "BG").toUpperCase()] || COUNTRY_MAP.BG;
  const cacheKey = `econt:${country.iso2}`;
  const cached = officesCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.items;
  }

  const merged = getMergedEnv(env);
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (merged.ECONT_API_USERNAME && merged.ECONT_API_PASSWORD) {
    const token = btoa(`${merged.ECONT_API_USERNAME}:${merged.ECONT_API_PASSWORD}`);
    headers.Authorization = `Basic ${token}`;
  }

  const res = await fetchWithTimeout(fetchImpl, ECONT_OFFICES_URL, {
    method: "POST",
    headers,
    body: JSON.stringify({ countryCode: country.econtCode3 }),
  });

  if (!res.ok) {
    throw new Error(`Econt API HTTP ${res.status}`);
  }
  const data = await res.json();
  const rawOffices = Array.isArray(data?.offices) ? data.offices : [];
  const normalized = rawOffices
    .filter((o) => o && (o.id != null || o.code))
    .map((o) => normalizeEcontOffice(o, country.iso2));

  officesCache.set(cacheKey, { fetchedAt: Date.now(), items: normalized });
  return normalized;
}

export async function fetchSpeedyOffices({
  countryCode = "BG",
  language = "bg",
  env = {},
  fetchImpl = globalThis.fetch,
} = {}) {
  const merged = getMergedEnv(env);
  const userName = String(merged.SPEEDY_API_USERNAME || "").trim();
  const password = String(merged.SPEEDY_API_PASSWORD || "").trim();
  if (!userName || !password) {
    return { configured: false, items: [] };
  }

  const country = COUNTRY_MAP[String(countryCode || "BG").toUpperCase()] || COUNTRY_MAP.BG;
  const cacheKey = `speedy:${country.iso2}`;
  const cached = officesCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { configured: true, items: cached.items };
  }

  const res = await fetchWithTimeout(fetchImpl, SPEEDY_OFFICES_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      userName,
      password,
      language: String(language || "bg").toUpperCase() === "EN" ? "EN" : "BG",
      countryId: country.speedyCountryId,
    }),
  });

  if (!res.ok) {
    throw new Error(`Speedy API HTTP ${res.status}`);
  }
  const data = await res.json();
  if (data?.error) {
    throw new Error(`Speedy API error: ${data.error.message || data.error.code || "unknown"}`);
  }
  const rawOffices = Array.isArray(data?.offices) ? data.offices : [];
  const normalized = rawOffices
    .filter((o) => o && o.id != null)
    .map((o) => normalizeSpeedyOffice(o, country.iso2));

  officesCache.set(cacheKey, { fetchedAt: Date.now(), items: normalized });
  return { configured: true, items: normalized };
}

export async function fetchSpeedyOfficeById({
  officeId,
  countryCode = "BG",
  env = {},
  fetchImpl = globalThis.fetch,
} = {}) {
  const numericId = Number(String(officeId || "").trim());
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return null;
  }

  // Prefer authenticated Speedy REST API when configured
  const merged = getMergedEnv(env);
  if (merged.SPEEDY_API_USERNAME && merged.SPEEDY_API_PASSWORD) {
    try {
      const { items } = await fetchSpeedyOffices({ countryCode, env, fetchImpl });
      const found = items.find((o) => String(o.id) === String(numericId));
      if (found) return found;
      if (items.length > 0) return null;
    } catch {
      // Fall through to official Speedy widget details endpoint
    }
  }

  // Official Speedy office details endpoint (used by Speedy Office Locator Widget v3)
  const res = await fetchWithTimeout(fetchImpl, SPEEDY_PUBLIC_OFFICE_DETAILS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ officeId: numericId }),
  });

  if (!res.ok) {
    throw new Error(`Speedy office lookup HTTP ${res.status}`);
  }
  const data = await res.json();
  if (!data?.office || data.office.id == null) {
    return null;
  }
  return normalizeSpeedyOffice(data.office, countryCode);
}

/**
 * List/search live pickup points for Speedy or Econt.
 */
export async function listDeliveryPoints({
  provider = "",
  deliveryType = "",
  countryCode = "BG",
  city = "",
  query = "",
  limit = 60,
  env = {},
  fetchImpl = globalThis.fetch,
} = {}) {
  const normProvider = normalizeProvider(provider);
  const normType = normalizeDeliveryType(deliveryType);
  const normCountry = String(countryCode || "BG").trim().toUpperCase();

  if (!normProvider) {
    return { ok: false, status: 400, code: "INVALID_PROVIDER", error: "Unsupported delivery provider" };
  }
  if (!COUNTRY_MAP[normCountry]) {
    return { ok: false, status: 400, code: "UNSUPPORTED_COUNTRY", error: "Delivery points are available only for BG, RO, and GR" };
  }

  try {
    let items = [];
    let apiMode = "official_api";
    if (normProvider === "econt") {
      items = await fetchEcontOffices({ countryCode: normCountry, env, fetchImpl });
    } else {
      const speedyRes = await fetchSpeedyOffices({ countryCode: normCountry, env, fetchImpl });
      items = speedyRes.items;
      if (!speedyRes.configured) {
        apiMode = "official_widget_only";
      }
    }

    const q = String(query || "").trim().toLowerCase();
    const c = String(city || "").trim().toLowerCase();
    const maxItems = Math.min(Math.max(1, Number(limit) || 60), 200);

    const filtered = items.filter((p) => {
      if (normType && normType !== "courier" && p.deliveryType !== normType) return false;
      if (c) {
        const hayCity = `${p.city} ${p.cityEn || ""}`.toLowerCase();
        if (!hayCity.includes(c)) return false;
      }
      if (q) {
        const hay = `${p.name} ${p.nameEn || ""} ${p.city} ${p.cityEn || ""} ${p.fullAddress} ${p.code} ${p.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return {
      ok: true,
      provider: normProvider,
      deliveryType: normType || "all",
      countryCode: normCountry,
      apiMode,
      total: filtered.length,
      points: filtered.slice(0, maxItems),
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: "CARRIER_API_UNAVAILABLE",
      error: "Courier office service is temporarily unavailable. Please try again shortly.",
    };
  }
}

/**
 * Strictly verify a customer-selected pickup point (office or locker) against the official carrier API.
 * NEVER trusts frontend-supplied office name, address, or type.
 */
export async function verifyDeliveryPoint({
  provider = "",
  deliveryType = "",
  officeId = "",
  officeCode = "",
  countryCode = "BG",
  env = {},
  fetchImpl = globalThis.fetch,
} = {}) {
  const normProvider = normalizeProvider(provider);
  const normType = normalizeDeliveryType(deliveryType);
  const normCountry = String(countryCode || "BG").trim().toUpperCase();
  const cleanId = String(officeId ?? "").trim();
  const cleanCode = String(officeCode ?? "").trim();

  if (!normProvider) {
    return { ok: false, status: 400, code: "INVALID_PROVIDER", error: "Invalid delivery provider." };
  }
  if (normType !== "office" && normType !== "locker") {
    return {
      ok: false,
      status: 400,
      code: "INVALID_DELIVERY_TYPE",
      error: "Pickup point verification requires office or locker delivery type.",
    };
  }
  if (!COUNTRY_MAP[normCountry]) {
    return {
      ok: false,
      status: 400,
      code: "UNSUPPORTED_DESTINATION_COUNTRY",
      error: "Pickup points are supported only in Bulgaria, Romania, and Greece.",
    };
  }
  if (!cleanId && !cleanCode) {
    return {
      ok: false,
      status: 400,
      code: "MISSING_OFFICE_ID",
      error: "Please select a pickup office or locker before continuing.",
    };
  }

  try {
    let verifiedPoint = null;

    if (normProvider === "econt") {
      if (normCountry !== "BG") {
        return {
          ok: false,
          status: 400,
          code: "OFFICE_NOT_AVAILABLE_IN_COUNTRY",
          error: "Econt pickup offices and lockers are available only in Bulgaria. Please choose Speedy pickup or courier delivery.",
        };
      }
      const offices = await fetchEcontOffices({ countryCode: normCountry, env, fetchImpl });
      verifiedPoint =
        offices.find(
          (o) =>
            (cleanId && String(o.id) === cleanId) ||
            (cleanCode && String(o.code) === cleanCode) ||
            (cleanId && String(o.code) === cleanId),
        ) || null;
    } else if (normProvider === "speedy") {
      verifiedPoint = await fetchSpeedyOfficeById({
        officeId: cleanId || cleanCode,
        countryCode: normCountry,
        env,
        fetchImpl,
      });
    }

    if (!verifiedPoint) {
      return {
        ok: false,
        status: 400,
        code: "OFFICE_NOT_FOUND",
        error: "The selected pickup point does not exist or is no longer active.",
      };
    }

    if (verifiedPoint.countryCode && verifiedPoint.countryCode !== normCountry) {
      return {
        ok: false,
        status: 400,
        code: "OFFICE_COUNTRY_MISMATCH",
        error: "The selected pickup point belongs to a different country than your order.",
      };
    }

    if (verifiedPoint.deliveryType !== normType) {
      return {
        ok: false,
        status: 400,
        code: "OFFICE_TYPE_MISMATCH",
        error:
          normType === "locker"
            ? "The selected point is a regular office, not an automated locker."
            : "The selected point is an automated locker, not a standard office.",
      };
    }

    if (verifiedPoint.pickupAllowed === false) {
      return {
        ok: false,
        status: 400,
        code: "OFFICE_PICKUP_UNAVAILABLE",
        error: "This pickup point does not support parcel pickup.",
      };
    }

    const delivery = buildCanonicalDeliverySnapshot(verifiedPoint, {
      validationStatus: "verified",
    });

    return {
      ok: true,
      status: 200,
      point: verifiedPoint,
      delivery,
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: "CARRIER_API_UNAVAILABLE",
      error: "Could not verify the selected pickup point with the courier right now. Please try again.",
    };
  }
}

/**
 * Separate validation for home/courier delivery addresses (distinct from pickup point & identity verification).
 */
export async function validateCourierAddress({
  provider = "econt",
  countryCode = "BG",
  city = "",
  street = "",
  streetNum = "",
  postalCode = "",
  env = {},
  fetchImpl = globalThis.fetch,
} = {}) {
  const normProvider = normalizeProvider(provider) || "econt";
  const normCountry = String(countryCode || "BG").trim().toUpperCase();
  const cleanCity = String(city || "").trim();
  const cleanStreet = String(street || "").trim();
  const cleanPostal = String(postalCode || "").trim();

  if (!COUNTRY_MAP[normCountry]) {
    return {
      ok: false,
      status: 400,
      code: "UNSUPPORTED_DESTINATION_COUNTRY",
      error: "Courier delivery is supported only in Bulgaria, Romania, and Greece.",
    };
  }
  if (!cleanCity || !cleanStreet) {
    return {
      ok: false,
      status: 400,
      code: "INCOMPLETE_COURIER_ADDRESS",
      error: "City and street address are required for courier delivery.",
    };
  }

  const country = COUNTRY_MAP[normCountry];
  const merged = getMergedEnv(env);

  // Extract optional street number from end of street string if not separately provided
  let parsedStreet = cleanStreet;
  let parsedNum = String(streetNum || "").trim();
  if (!parsedNum) {
    const m = cleanStreet.match(/^(.*?)\s+(?:№|No\.?|#)?\s*(\d+[A-Za-zА-Яа-я]?)$/u);
    if (m) {
      parsedStreet = m[1].trim();
      parsedNum = m[2].trim();
    }
  }

  try {
    if (normProvider === "econt") {
      const headers = { "Content-Type": "application/json", Accept: "application/json" };
      if (merged.ECONT_API_USERNAME && merged.ECONT_API_PASSWORD) {
        headers.Authorization = `Basic ${btoa(`${merged.ECONT_API_USERNAME}:${merged.ECONT_API_PASSWORD}`)}`;
      }
      const res = await fetchWithTimeout(fetchImpl, ECONT_VALIDATE_ADDRESS_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({
          address: {
            city: {
              country: { code3: country.econtCode3 },
              name: cleanCity,
              ...(cleanPostal ? { postCode: cleanPostal } : {}),
            },
            street: parsedStreet,
            ...(parsedNum ? { num: parsedNum } : {}),
          },
        }),
      });

      if (!res.ok) {
        // Econt returns HTTP 517 for ExInvalidCity / ExInvalidParam validation responses (not an API outage)
        if (res.status === 517 || res.status === 400) {
          return {
            ok: true,
            status: 200,
            validationScope: "courier_address_only",
            delivery_provider: "econt",
            delivery_type: "courier",
            delivery_service_name: buildDeliveryServiceName("econt", "courier"),
            delivery_city: cleanCity,
            delivery_full_address: [cleanCity, cleanStreet, cleanPostal].filter(Boolean).join(", "),
            delivery_latitude: null,
            delivery_longitude: null,
            delivery_validation_status: "needs_review",
          };
        }
        throw new Error(`Econt address validation HTTP ${res.status}`);
      }
      const data = await res.json();
      const validated = data?.address || null;
      const status = String(data?.validationStatus || "").toLowerCase();
      const isValid = status === "normal" || status === "processed" || Boolean(validated?.city?.id);
      return {
        ok: true,
        status: 200,
        validationScope: "courier_address_only",
        delivery_provider: "econt",
        delivery_type: "courier",
        delivery_service_name: buildDeliveryServiceName("econt", "courier"),
        delivery_city: validated?.city?.name || cleanCity,
        delivery_full_address:
          validated?.fullAddress || [cleanCity, cleanStreet, cleanPostal].filter(Boolean).join(", "),
        delivery_latitude: validated?.location?.latitude ?? null,
        delivery_longitude: validated?.location?.longitude ?? null,
        delivery_validation_status: isValid ? "verified" : "needs_review",
      };
    }

    if (normProvider === "speedy" && merged.SPEEDY_API_USERNAME && merged.SPEEDY_API_PASSWORD) {
      const res = await fetchWithTimeout(fetchImpl, SPEEDY_VALIDATE_ADDRESS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          userName: merged.SPEEDY_API_USERNAME,
          password: merged.SPEEDY_API_PASSWORD,
          address: {
            countryId: country.speedyCountryId,
            siteName: cleanCity,
            postCode: cleanPostal || undefined,
            addressNote: cleanStreet,
          },
        }),
      });
      if (!res.ok) {
        throw new Error(`Speedy address validation HTTP ${res.status}`);
      }
      const data = await res.json();
      return {
        ok: true,
        status: 200,
        validationScope: "courier_address_only",
        delivery_provider: "speedy",
        delivery_type: "courier",
        delivery_service_name: buildDeliveryServiceName("speedy", "courier"),
        delivery_city: cleanCity,
        delivery_full_address: [cleanCity, cleanStreet, cleanPostal].filter(Boolean).join(", "),
        delivery_latitude: null,
        delivery_longitude: null,
        delivery_validation_status: data?.valid ? "verified" : "needs_review",
      };
    }

    // Fallback for Speedy courier when Speedy REST credentials are not yet configured
    return {
      ok: true,
      status: 200,
      validationScope: "courier_address_only",
      delivery_provider: normProvider,
      delivery_type: "courier",
      delivery_service_name: buildDeliveryServiceName(normProvider, "courier"),
      delivery_city: cleanCity,
      delivery_full_address: [cleanCity, cleanStreet, cleanPostal].filter(Boolean).join(", "),
      delivery_latitude: null,
      delivery_longitude: null,
      delivery_validation_status: "format_validated",
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: "CARRIER_API_UNAVAILABLE",
      error: "Courier address validation is temporarily unavailable. Please try again.",
    };
  }
}

/**
 * Helper used during order creation (/api/orders & /api/payments/paypal/create-order)
 * to enforce server-side verification for any Speedy/Econt office or locker method.
 */
export async function resolveAndValidateOrderDelivery({
  deliveryMethodId = "",
  deliverySelection = null,
  address = {},
  countryCode = "BG",
  env = {},
  fetchImpl = globalThis.fetch,
} = {}) {
  const fromMethod = parseDeliveryMethodId(deliveryMethodId);
  const provider = normalizeProvider(deliverySelection?.provider || deliverySelection?.delivery_provider || fromMethod.provider);
  const deliveryType = normalizeDeliveryType(deliverySelection?.deliveryType || deliverySelection?.delivery_type || fromMethod.deliveryType);

  // If this is a Speedy or Econt office/locker delivery, STRICT server verification is mandatory!
  if ((provider === "speedy" || provider === "econt") && (deliveryType === "office" || deliveryType === "locker")) {
    const officeId = deliverySelection?.officeId ?? deliverySelection?.delivery_office_id ?? deliverySelection?.id ?? "";
    const officeCode = deliverySelection?.officeCode ?? deliverySelection?.delivery_office_code ?? deliverySelection?.code ?? "";
    const result = await verifyDeliveryPoint({
      provider,
      deliveryType,
      officeId,
      officeCode,
      countryCode,
      env,
      fetchImpl,
    });
    if (!result.ok) {
      return result;
    }
    return {
      ok: true,
      delivery: result.delivery,
    };
  }

  // Courier to address (Speedy / Econt / other)
  if ((provider === "speedy" || provider === "econt") && deliveryType === "courier") {
    const cleanCity = String(address?.city || "").trim();
    const cleanStreet = String(address?.street || "").trim();
    if (!cleanCity || !cleanStreet) {
      return {
        ok: false,
        status: 400,
        code: "INCOMPLETE_COURIER_ADDRESS",
        error: "City and street address are required for courier delivery.",
      };
    }
    const validation = await validateCourierAddress({
      provider,
      countryCode,
      city: cleanCity,
      street: cleanStreet,
      postalCode: address?.postalCode || "",
      env,
      fetchImpl,
    });
    const statusValue = validation.ok ? validation.delivery_validation_status : "unverified_carrier_unavailable";
    return {
      ok: true,
      delivery: {
        delivery_provider: provider,
        delivery_type: "courier",
        delivery_office_id: null,
        delivery_office_code: null,
        delivery_office_name: null,
        delivery_city: validation.ok ? validation.delivery_city : cleanCity,
        delivery_full_address: validation.ok
          ? validation.delivery_full_address
          : [cleanCity, cleanStreet, address?.postalCode].filter(Boolean).join(", "),
        delivery_latitude: validation.ok ? validation.delivery_latitude : null,
        delivery_longitude: validation.ok ? validation.delivery_longitude : null,
        delivery_service_name: buildDeliveryServiceName(provider, "courier"),
        delivery_validation_status: statusValue,
        waybillPayload: {
          carrier: provider,
          deliveryType: "courier",
          city: cleanCity,
          street: cleanStreet,
          postalCode: String(address?.postalCode || "").trim(),
          countryCode,
        },
      },
    };
  }

  // Other countries (RO/GR non-Speedy/Econt methods via Blazo)
  return {
    ok: true,
    delivery: {
      delivery_provider: provider || "blazo",
      delivery_type: deliveryType || "courier",
      delivery_office_id: null,
      delivery_office_code: null,
      delivery_office_name: null,
      delivery_city: String(address?.city || "").trim(),
      delivery_full_address: [address?.street, address?.city, address?.postalCode].filter(Boolean).join(", "),
      delivery_latitude: null,
      delivery_longitude: null,
      delivery_service_name: deliveryMethodId || "blazo_standard",
      delivery_validation_status: "not_applicable",
      waybillPayload: null,
    },
  };
}
