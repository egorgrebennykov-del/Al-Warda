import {
  OPERATOR_CONFIG,
  isDestinationCountryAllowed,
} from "../src/data/operatorConfig.js";

export const BLAZO_STORE_ID = "01a2226b-a993-7380-b564-3e7457b581a6";
export const BLAZO_API_URL = "https://api.blazo.bg/v1";
export const BLAZO_CHECKOUT_URL = "https://yey2ss.blazo.bg/checkout";
export const BLAZO_TRACK_URL = "https://yey2ss.blazo.bg/track";

export function isShippingCountrySupported(countryCode = "") {
  return isDestinationCountryAllowed(countryCode, OPERATOR_CONFIG);
}

const EU_COUNTRY_CODES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR",
  "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL",
  "PL", "PT", "RO", "SK", "SI", "ES", "SE",
]);

const COUNTRY_NAME_MAP = [
  [/(?:^|[^\p{L}])(bulgaria|bg|българия|болгария|bulgarien)(?:$|[^\p{L}])/iu, "BG"],
  [/(?:^|[^\p{L}])(romania|ro|românia|румыния|румъния)(?:$|[^\p{L}])/iu, "RO"],
  [/(?:^|[^\p{L}])(greece|gr|hellas|ελλάδα|греция|гърция)(?:$|[^\p{L}])/iu, "GR"],
  [/(?:^|[^\p{L}])(hungary|hu|magyarország|венгрия|унгария)(?:$|[^\p{L}])/iu, "HU"],
  [/(?:^|[^\p{L}])(germany|deutschland|de|германия)(?:$|[^\p{L}])/iu, "DE"],
  [/(?:^|[^\p{L}])(italy|italia|it|италия)(?:$|[^\p{L}])/iu, "IT"],
  [/(?:^|[^\p{L}])(france|fr|франция)(?:$|[^\p{L}])/iu, "FR"],
  [/(?:^|[^\p{L}])(spain|espana|españa|es|испания)(?:$|[^\p{L}])/iu, "ES"],
  [/(?:^|[^\p{L}])(poland|polska|pl|польша)(?:$|[^\p{L}])/iu, "PL"],
  [/(?:^|[^\p{L}])(austria|österreich|at|австрия)(?:$|[^\p{L}])/iu, "AT"],
  [/(?:^|[^\p{L}])(netherlands|holland|nl|нидерланды|голландия)(?:$|[^\p{L}])/iu, "NL"],
];

export function normalizeDeliveryCountryCode(countryInput = "", fallbackIso = "") {
  const raw = String(countryInput || "").trim();
  if (raw) {
    const upper = raw.toUpperCase();
    if (upper === "BG" || upper === "RO" || upper === "GR" || upper === "HU") {
      return upper;
    }
    if (EU_COUNTRY_CODES.has(upper)) {
      return upper;
    }
    for (const [pattern, code] of COUNTRY_NAME_MAP) {
      if (pattern.test(raw)) return code;
    }
  }

  const fb = String(fallbackIso || "").trim().toUpperCase();
  if (fb === "BG" || fb === "RO" || fb === "GR" || fb === "HU") return fb;
  if (EU_COUNTRY_CODES.has(fb)) return fb;
  return "EU";
}

export function getLocalizedCarrierLabel(provider = "speedy", countryCode = "BG", language = "en") {
  const prov = String(provider || "speedy").toLowerCase();
  const country = String(countryCode || "BG").toUpperCase();
  const lang = String(language || "en").toLowerCase().slice(0, 2);

  if (prov === "econt") {
    if (country === "BG") {
      return lang === "bg" || lang === "ru" ? "Еконт (Econt)" : "Econt";
    }
    const intlByLang = {
      bg: "Еконт Международна",
      ru: "Econt Международная",
      ro: "Econt Internațional",
      el: "Econt Διεθνής",
      hu: "Econt Nemzetközi",
      en: "Econt International",
    };
    return intlByLang[lang] || intlByLang.en;
  }

  // Speedy / DPD group network by destination country
  if (country === "RO") {
    const roByLang = {
      bg: "DPD Румъния (Speedy)",
      ru: "DPD Румыния (Speedy)",
      ro: "DPD România",
      el: "DPD Ρουμανίας",
      hu: "DPD Románia",
      en: "DPD Romania",
    };
    return roByLang[lang] || roByLang.en;
  }

  if (country === "GR") {
    const grByLang = {
      bg: "DPD Гърция (Speedy)",
      ru: "DPD Греция (Speedy)",
      ro: "DPD Grecia",
      el: "DPD Ελλάδας",
      hu: "DPD Görögország",
      en: "DPD Greece",
    };
    return grByLang[lang] || grByLang.en;
  }

  return lang === "bg" || lang === "ru" ? "Спиди (Speedy)" : "Speedy";
}

export function getAvailableDeliveryMethods(countryCode = "EU") {
  const code = String(countryCode || "EU").toUpperCase();
  if (code === "BG") {
    return [
      {
        id: "speedy_office",
        provider: "speedy",
        deliveryType: "office",
        carrier: "Speedy",
        labelRu: "Speedy — Офис",
        labelEn: "Speedy — Office",
        labelBg: "Speedy — Офис",
        etaRu: "1–2 рабочих дня",
        etaEn: "1–2 business days",
        priceEur: 3.9,
      },
      {
        id: "speedy_locker",
        provider: "speedy",
        deliveryType: "locker",
        carrier: "Speedy",
        labelRu: "Speedy — Автомат (APT)",
        labelEn: "Speedy — Locker (APT)",
        labelBg: "Speedy — Автомат (APT)",
        etaRu: "1–2 рабочих дня",
        etaEn: "1–2 business days",
        priceEur: 3.9,
      },
      {
        id: "speedy_courier",
        provider: "speedy",
        deliveryType: "courier",
        carrier: "Speedy",
        labelRu: "Speedy — Курьер до адреса",
        labelEn: "Speedy — Courier to address",
        labelBg: "Speedy — Куриер до адрес",
        etaRu: "1–2 рабочих дня",
        etaEn: "1–2 business days",
        priceEur: 4.9,
      },
      {
        id: "econt_office",
        provider: "econt",
        deliveryType: "office",
        carrier: "Econt",
        labelRu: "Econt — Офис",
        labelEn: "Econt — Office",
        labelBg: "Econt — Офис",
        etaRu: "1–2 рабочих дня",
        etaEn: "1–2 business days",
        priceEur: 3.9,
      },
      {
        id: "econt_locker",
        provider: "econt",
        deliveryType: "locker",
        carrier: "Econt",
        labelRu: "Econt — Еконтомат (APS)",
        labelEn: "Econt — Econtomat (Locker)",
        labelBg: "Econt — Еконтомат (Автомат)",
        etaRu: "1–2 рабочих дня",
        etaEn: "1–2 business days",
        priceEur: 3.9,
      },
      {
        id: "econt_courier",
        provider: "econt",
        deliveryType: "courier",
        carrier: "Econt",
        labelRu: "Econt — Курьер до адреса",
        labelEn: "Econt — Courier to address",
        labelBg: "Econt — Куриер до адрес",
        etaRu: "1–2 рабочих дня",
        etaEn: "1–2 business days",
        priceEur: 4.9,
      },
    ];
  }

  if (code === "RO") {
    return [
      {
        id: "speedy_office",
        provider: "speedy",
        deliveryType: "office",
        carrier: "Speedy / DPD Romania",
        labelRu: "Speedy / DPD — Офис (Румыния)",
        labelEn: "Speedy / DPD — Office (Romania)",
        labelRo: "Speedy / DPD — Oficiu (România)",
        etaRu: "2–3 рабочих дня",
        etaEn: "2–3 business days",
        priceEur: 4.9,
      },
      {
        id: "speedy_locker",
        provider: "speedy",
        deliveryType: "locker",
        carrier: "Speedy / DPD Romania",
        labelRu: "Speedy / DPD — Автомат (Румыния)",
        labelEn: "Speedy / DPD — Locker (Romania)",
        labelRo: "Speedy / DPD — Locker (România)",
        etaRu: "2–3 рабочих дня",
        etaEn: "2–3 business days",
        priceEur: 4.9,
      },
      {
        id: "speedy_courier",
        provider: "speedy",
        deliveryType: "courier",
        carrier: "Speedy / DPD Romania",
        labelRu: "Speedy / DPD — Курьер до адреса (Румыния)",
        labelEn: "Speedy / DPD — Courier to address (Romania)",
        labelRo: "Speedy / DPD — Curier la adresă (România)",
        etaRu: "2–3 рабочих дня",
        etaEn: "2–3 business days",
        priceEur: 5.9,
      },
      {
        id: "econt_courier",
        provider: "econt",
        deliveryType: "courier",
        carrier: "Econt International",
        labelRu: "Econt — Курьер до адреса (Румыния)",
        labelEn: "Econt — Courier to address (Romania)",
        labelRo: "Econt — Curier la adresă (România)",
        etaRu: "2–3 рабочих дня",
        etaEn: "2–3 business days",
        priceEur: 5.9,
      },
    ];
  }

  if (code === "GR") {
    return [
      {
        id: "speedy_office",
        provider: "speedy",
        deliveryType: "office",
        carrier: "Speedy / DPD Greece",
        labelRu: "Speedy / DPD — Офис (Греция)",
        labelEn: "Speedy / DPD — Office (Greece)",
        labelEl: "Speedy / DPD — Κατάστημα (Ελλάδα)",
        etaRu: "2–3 рабочих дня",
        etaEn: "2–3 business days",
        priceEur: 4.9,
      },
      {
        id: "speedy_locker",
        provider: "speedy",
        deliveryType: "locker",
        carrier: "Speedy / DPD Greece",
        labelRu: "Speedy / DPD — Автомат (Греция)",
        labelEn: "Speedy / DPD — Locker (Greece)",
        labelEl: "Speedy / DPD — Locker (Ελλάδα)",
        etaRu: "2–3 рабочих дня",
        etaEn: "2–3 business days",
        priceEur: 4.9,
      },
      {
        id: "speedy_courier",
        provider: "speedy",
        deliveryType: "courier",
        carrier: "Speedy / DPD Greece",
        labelRu: "Speedy / DPD — Курьер до адреса (Греция)",
        labelEn: "Speedy / DPD — Courier to address (Greece)",
        labelEl: "Speedy / DPD — Courier στη διεύθυνση (Ελλάδα)",
        etaRu: "2–3 рабочих дня",
        etaEn: "2–3 business days",
        priceEur: 5.9,
      },
      {
        id: "econt_courier",
        provider: "econt",
        deliveryType: "courier",
        carrier: "Econt International",
        labelRu: "Econt — Курьер до адреса (Греция)",
        labelEn: "Econt — Courier to address (Greece)",
        labelEl: "Econt — Courier στη διεύθυνση (Ελλάδα)",
        etaRu: "2–3 рабочих дня",
        etaEn: "2–3 business days",
        priceEur: 5.9,
      },
    ];
  }

  if (EU_COUNTRY_CODES.has(code)) {
    return [
      {
        id: "eu_courier",
        carrier: "DPD / GLS / DHL",
        labelRu: "Международный курьер по ЕС (DPD / GLS)",
        labelEn: "EU Tracked Courier (DPD / GLS)",
        etaRu: "3–5 рабочих дней",
        etaEn: "3–5 business days",
        priceEur: 5.0,
      },
    ];
  }

  return [
    {
      id: "intl_courier",
      carrier: "DHL Express",
      labelRu: "Международная доставка (DHL Express)",
      labelEn: "International Express (DHL)",
      etaRu: "5–8 рабочих дней",
      etaEn: "5–8 business days",
      priceEur: 9.9,
    },
  ];
}

export function calculateBlazoShippingQuote({
  country = "",
  countryIso = "",
  city = "",
  street = "",
  methodId = "",
  subtotalEur = 0,
  hasPickupPoint = false,
  blazoConfig = null,
} = {}) {
  const countryCode = normalizeDeliveryCountryCode(country, countryIso);
  const methods = getAvailableDeliveryMethods(countryCode);
  const legacyMap = {
    bg_door: "econt_courier",
    ro_locker: "speedy_locker",
    ro_door: "speedy_courier",
    gr_locker: "speedy_locker",
    gr_door: "speedy_courier",
  };
  const normalizedMethodId = legacyMap[methodId] || methodId;
  const selectedMethod = methods.find((m) => m.id === normalizedMethodId) || methods[0];

  const hasAddress = Boolean(
    hasPickupPoint ||
      String(city || "").trim().length > 0 ||
      String(street || "").trim().length > 0,
  );

  let shippingCostEur = hasAddress ? Number(selectedMethod.priceEur || 0) : 0;
  let source = blazoConfig?.fromApi ? "blazo_api" : "blazo_tariffs";

  // Apply Blazo store-level override or free shipping threshold when returned by Blazo API
  const freeAbove = Number(blazoConfig?.freeShippingAboveEur);
  if (
    hasAddress &&
    Number.isFinite(freeAbove) &&
    freeAbove > 0 &&
    Number(subtotalEur) >= freeAbove
  ) {
    shippingCostEur = 0;
  } else if (hasAddress && blazoConfig?.flatRateByCountry?.[countryCode] !== undefined) {
    const apiRate = Number(blazoConfig.flatRateByCountry[countryCode]);
    if (Number.isFinite(apiRate) && apiRate >= 0) {
      shippingCostEur = apiRate;
    }
  }

  const supported = isShippingCountrySupported(countryCode);
  const unsupportedReason = supported
    ? null
    : countryCode === "HU"
      ? "Delivery to Hungary is currently disabled pending shipping, tax, and legal verification."
      : "Delivery is currently available only in Bulgaria, Romania, and Greece.";

  return {
    shippingCostEur: Math.round(shippingCostEur * 100) / 100,
    countryCode,
    supported,
    unsupportedReason,
    courierContractConfirmed: Boolean(OPERATOR_CONFIG.courierContractConfirmed),
    methodId: selectedMethod.id,
    carrier: selectedMethod.carrier,
    etaRu: "",
    etaEn: "",
    methods,
    hasAddress,
    source,
    storeId: BLAZO_STORE_ID,
    trackUrl: BLAZO_TRACK_URL,
    checkoutUrl: BLAZO_CHECKOUT_URL,
  };
}

let cachedBlazoConfig = null;
let cachedBlazoConfigAt = 0;
const BLAZO_CONFIG_TTL_MS = 5 * 60 * 1000;

export async function fetchBlazoStoreShippingConfig({
  apiUrl = BLAZO_API_URL,
  storeId = BLAZO_STORE_ID,
  appSecret = "",
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!appSecret || typeof fetchImpl !== "function") {
    return null;
  }
  if (cachedBlazoConfig && Date.now() - cachedBlazoConfigAt < BLAZO_CONFIG_TTL_MS) {
    return cachedBlazoConfig;
  }
  try {
    const base = String(apiUrl || BLAZO_API_URL).replace(/\/+$/, "");
    const res = await fetchImpl(`${base}/stores/${encodeURIComponent(storeId)}/config`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${appSecret}`,
        "X-Blazo-Store-Id": storeId,
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const parsed = {
      fromApi: true,
      freeShippingAboveEur: data?.free_shipping_above ?? data?.freeShippingAbove ?? null,
      flatRateByCountry: data?.shipping_rates ?? data?.shippingRates ?? null,
      raw: data,
    };
    cachedBlazoConfig = parsed;
    cachedBlazoConfigAt = Date.now();
    return parsed;
  } catch {
    return null;
  }
}
