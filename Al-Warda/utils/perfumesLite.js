// Lightweight sync helpers extracted from utils/perfumes.js so the homepage
// critical path does NOT pull in the heavy catalogue
// (SPECIFIC_PERFUME_PROFILES (~1000 lines of hardcoded scent pyramids),
// Supabase fetch logic, Qogita products map, etc.).
//
// Asynchronous catalogue loading stays in utils/perfumes.js and is imported
// on demand by the components that need it (search, product pages, etc.).
import { PERFUME_CATEGORIES } from "../src/data/perfumesData.js";

export { PERFUME_CATEGORIES };

export function preventLeadingDash(text) {
  if (typeof text !== "string" || !text) return text || "";
  return text.replace(/(\S)[ \t]+([—–])/g, "$1\u00A0$2");
}

export function getCategories() {
  return PERFUME_CATEGORIES;
}

// Simple slug generator (mirrors utils/perfumes.js slugifyPerfumeName without
// importing the heavy module).
export function slugifyPerfumeName(name) {
  if (!name) return "perfume";
  return String(name)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getPerfumeUrl(perfume) {
  if (!perfume) return "/featured";
  const slug = slugifyPerfumeName(perfume.name || perfume.title);
  const id = perfume.id || "1";
  return `/perfume/${slug}-${id}`;
}

// Minimal volume parsing used by getDefaultPerfumeVolumeOption.
function parseSimpleVolumeMl(val) {
  if (val == null) return null;
  if (typeof val === "number" && Number.isFinite(val) && val > 0) return val;
  const str = String(val);
  const ml = str.match(/^(\d+(?:[.,]\d+)?)\s*(?:ml|мл)\b/i);
  if (ml) return parseFloat(ml[1].replace(",", "."));
  const oz = str.match(/^(\d+(?:[.,]\d+)?)\s*(?:fl\.?\s*oz|oz)\b/i);
  if (oz) return Math.round(parseFloat(oz[1].replace(",", ".")) * 29.5735);
  const plain = str.match(/^\s*(\d+(?:[.,]\d+)?)\s*$/);
  if (plain) return parseFloat(plain[1].replace(",", "."));
  return null;
}

export function getDefaultPerfumeVolumeOption(perfume) {
  if (!perfume) {
    return {
      price: 0,
      ml: 100,
      key: "full",
      labelRu: "100 мл",
      labelEn: "100 ml",
      isSample: false,
      isSecondLargest: false,
      canChangeVolume: false,
    };
  }
  if (Array.isArray(perfume.availableSizes) && perfume.availableSizes.length > 1) {
    const sorted = perfume.availableSizes
      .map((sz) => ({
        ml: Number(sz?.ml || parseSimpleVolumeMl(sz?.volume || sz?.label) || 0),
        price: Number(sz?.price ?? perfume.price ?? 0),
        key: sz?.key || "full",
        labelRu: sz?.labelRu || (sz?.ml ? `${sz.ml} мл` : ""),
        labelEn: sz?.labelEn || (sz?.ml ? `${sz.ml} ml` : ""),
        isSample: Boolean(sz?.isSample) || (Number(sz?.ml) > 0 && Number(sz?.ml) < 30),
      }))
      .filter((s) => s.ml > 0)
      .sort((a, b) => a.ml - b.ml);
    if (sorted.length > 0) {
      const smallest = sorted[0];
      return {
        price: smallest.price,
        ml: smallest.ml,
        key: smallest.key,
        labelRu: smallest.labelRu || `${smallest.ml} мл`,
        labelEn: smallest.labelEn || `${smallest.ml} ml`,
        isSample: smallest.isSample,
        isSecondLargest: false,
        canChangeVolume: true,
      };
    }
  }
  const knownBottleMl =
    parseSimpleVolumeMl(perfume.volume) ||
    parseSimpleVolumeMl(perfume.name) ||
    100;
  const bottleMl = knownBottleMl || 100;
  const rawBottleLabel = perfume.volume
    ? perfume.volume.split("/")[0].trim()
    : `${bottleMl} мл`;
  return {
    price: Number(perfume.price || 0),
    ml: bottleMl,
    key: "full",
    labelRu: rawBottleLabel.replace(/ml/gi, "мл"),
    labelEn: rawBottleLabel.replace(/мл/gi, "ml"),
    isSample: bottleMl < 30,
    isSecondLargest: false,
    canChangeVolume: false,
  };
}

// Placeholder bestsellers shown while the real catalogue loads asynchronously.
// Mirrors utils/perfumes.js INITIAL_BEST_SELLERS but without
// ensurePerfumeEnrichment (which lives in the heavy module).
export const INITIAL_BEST_SELLERS = [
  {
    id: "3846",
    slug: "dropship-6290362346548",
    name: "Lattafa Asad Elixir Eau De Parfum",
    brand: "Lattafa",
    price: 17.7,
    volume: "100 мл",
    image: "/assets/img/generated-products/7e026f00054c26774c820dd15e2cce62b5297f1784d8b7095819d651c87d1848.png",
    fullCardImage: "/assets/img/generated-products/7e026f00054c26774c820dd15e2cce62b5297f1784d8b7095819d651c87d1848.png",
    rating: 4.9,
    reviewsCount: 38,
    isBestSeller: true,
    inStock: true,
    info: {
      imageGeneration: {
        status: "completed",
        imageUrl: "/assets/img/generated-products/7e026f00054c26774c820dd15e2cce62b5297f1784d8b7095819d651c87d1848.png",
      },
    },
  },
  {
    id: "5371",
    slug: "dropship-4346c96bd16a",
    name: "Al Haramain Amber Oud Collection X 4",
    brand: "Al Haramain",
    price: 32.1,
    volume: "4×15 мл",
    image: "/assets/img/generated-products/3765231cfcbdcbe1facc94159b338ce36b42c6b0e58df0a823f45b72fb0574b1.png",
    fullCardImage: "/assets/img/generated-products/3765231cfcbdcbe1facc94159b338ce36b42c6b0e58df0a823f45b72fb0574b1.png",
    rating: 4.9,
    reviewsCount: 42,
    isBestSeller: true,
    inStock: true,
    info: {
      imageGeneration: {
        status: "completed",
        imageUrl: "/assets/img/generated-products/3765231cfcbdcbe1facc94159b338ce36b42c6b0e58df0a823f45b72fb0574b1.png",
      },
    },
  },
  {
    id: "3841",
    slug: "dropship-6291108737194",
    name: "Lattafa Khamrah EDP",
    brand: "Lattafa",
    price: 22.6,
    volume: "100 мл",
    image: "/assets/img/generated-products/5c56c53b7b3cf3a2a41e9752a4d5ae82e1cd82541f335dd997f34cf934bc8bae.png",
    fullCardImage: "/assets/img/generated-products/5c56c53b7b3cf3a2a41e9752a4d5ae82e1cd82541f335dd997f34cf934bc8bae.png",
    rating: 4.9,
    reviewsCount: 36,
    isBestSeller: true,
    inStock: true,
    info: {
      imageGeneration: {
        status: "completed",
        imageUrl: "/assets/img/generated-products/5c56c53b7b3cf3a2a41e9752a4d5ae82e1cd82541f335dd997f34cf934bc8bae.png",
      },
    },
  },
];

export function bustProductImageCache(url, version = "cutout-clean-v12") {
  if (!url || typeof url !== "string") return url;
  if (!url.startsWith("/assets/img/")) return url;
  const clean = url.split("?")[0];
  return `${clean}?v=${version}`;
}

let publicMarketPricesCache = {};
let publicMarketPricesPromise = null;

export function getMarketCountryForLanguage(language) {
  const code = String(language || "").trim().toLowerCase();
  if (code === "bg") return "BG";
  if (code === "el" || code === "gr") return "GR";
  if (code === "hu") return "HU";
  if (code === "ro") return "RO";
  return "";
}

export async function loadPublicMarketPrices() {
  if (typeof window === "undefined") return publicMarketPricesCache;
  if (publicMarketPricesPromise) return publicMarketPricesPromise;
  publicMarketPricesPromise = fetch("/api/pricing/public-market-prices")
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data && data.prices && typeof data.prices === "object") {
        publicMarketPricesCache = data.prices;
      }
      return publicMarketPricesCache;
    })
    .catch(() => publicMarketPricesCache);
  return publicMarketPricesPromise;
}

export function getPublishedMarketPrice(perfume, countryOrLang = "") {
  if (!perfume) return null;
  const sid = String(perfume.id ?? "");
  const entry = publicMarketPricesCache?.[sid];
  if (!entry || typeof entry !== "object") return null;
  const upper = String(countryOrLang || "").trim().toUpperCase();
  const country = ["BG", "GR", "HU", "RO"].includes(upper)
    ? upper
    : getMarketCountryForLanguage(countryOrLang);
  const raw = country
    ? entry[country]
    : entry.BG ?? entry.RO ?? entry.HU ?? entry.GR;
  const val = Number(raw);
  return Number.isFinite(val) && val > 0 ? val : null;
}

export function calculateDefaultRetailPriceEur(costEur) {
  const c = Number(costEur);
  if (!Number.isFinite(c) || c <= 0) return 0;
  // Matches server/pricingEngine.js defaults: €5 net profit, 10% tax, 2.9% payment fee, psych_99 rounding
  const minPrice = (c + 5 / 0.9) / (1 - 0.029);
  let candidate = Math.round(minPrice - 0.99) + 0.99;
  if (candidate < 0.99) candidate = 0.99;
  if (candidate + 1e-9 < minPrice) {
    candidate = Math.ceil(minPrice - 0.99 - 1e-9) + 0.99;
    if (candidate < 0.99) candidate = 0.99;
  }
  return Math.round((candidate + Number.EPSILON) * 100) / 100;
}

export function getDefaultCatalogPrice(perfume, countryOrLang = "") {
  const published = getPublishedMarketPrice(perfume, countryOrLang);
  if (published !== null) return published;
  const basePrice = getDefaultPerfumeVolumeOption(perfume).price;
  if (typeof window === "undefined") return basePrice;
  return calculateDefaultRetailPriceEur(basePrice) || basePrice;
}
