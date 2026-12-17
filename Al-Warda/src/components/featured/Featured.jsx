import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router";
import CouponPrice from "../common/CouponPrice";
import {
  getPerfumes,
  getCachedPerfumes,
  getCategories,
  getPerfumeUrl,
  isPerfumeSet,
  isAirFreshener,
  getDefaultPerfumeVolumeOption,
  getDefaultCatalogPrice,
  loadPublicMarketPrices,
  parseVolumeMl,
  hasCompletedGeneratedImage,
  getPerfumeDetailsById,
} from "../../../utils/perfumes";
import {
  classifyPerfumePalette,
  normalizePaletteCategoryId,
  PALETTE_CATEGORY_IDS,
} from "../../../utils/fragrancePaletteClassifier";
import PerfumeCardMedia from "../common/PerfumeCardMedia";
import FavoriteButton from "../common/FavoriteButton";
import QogitaPriceBadge from "../common/QogitaPriceBadge";
import { addToCart } from "../../../utils/cart";
import { useCartState } from "../../hooks/useCartState";
import { useLanguage } from "../../context/languageContext";
import { useCurrency } from "../../context/currencyContext";
import { useAuth } from "../../context/AuthContext";
import { isPrivileged as checkIsPrivileged } from "../../../utils/auth";
import {
  getLocalizedCategory,
  getLocalizedGender,
  getLocalizedLongevity,
  getLocalizedNote,
  getLocalizedFormat,
  getLocalizedVolumeOption,
  formatVolume,
} from "../../utils/localization";
import { OrnateCard } from "../common/OrnateCard";
import "./Featured.css";
import "../common/ProductCardImages.css";

const POPULAR_ARABIAN_BRANDS = [
  "Lattafa",
  "Armaf",
  "Afnan",
  "Ajmal",
  "Al Fares",
  "Al Haramain",
  "Al Majed for Oud",
  "Al Rehab",
  "Al Wataniah",
  "Amouage",
  "Anfas",
  "Arabian Oud",
  "Ard Al Zaafaran",
  "Asdaaf",
  "Atyab Al Marshoud",
  "Ayat Perfumes",
  "Azha",
  "Azhaara",
  "Clive Dorris",
  "Emper",
  "Flavia",
  "Fragrance World",
  "French Avenue",
  "Grandeur",
  "Gulf Orchid",
  "Hamidi",
  "Hayaati",
  "Hekayat Attar",
  "Jenny Glow",
  "Just Jack",
  "Khadlaj",
  "Khalis",
  "La Fede",
  "Le Falcone",
  "Maison Alhambra",
  "Mamlakt Al Oud",
  "Ministry of Oud",
  "Myperfumes",
  "Nabeel",
  "Ojar",
  "Orientica",
  "Paris Corner",
  "Prime Collection",
  "Privezarah",
  "Rasasi",
  "Rayhaan",
  "Riiffs",
  "Risala",
  "Shaikh Mohd Saeed",
  "Sterling Parfums",
  "Swiss Arabian",
  "Tayyib",
  "Vurv",
  "Zimaya",
];

const GENDER_OPTIONS = [
  { id: "Women", nameRu: "Женский", nameEn: "Women" },
  { id: "Men", nameRu: "Мужской", nameEn: "Men" },
  { id: "Unisex", nameRu: "Унисекс", nameEn: "Unisex" },
];

const POPULAR_NOTES = [
  {
    id: "oud",
    nameRu: "Уд",
    nameEn: "Oud",
    keywords: ["уд", "агар", "oud", "agarwood"],
  },
  {
    id: "rose",
    nameRu: "Дамасская и таифская роза",
    nameEn: "Damask & Taif Rose",
    keywords: ["роза", "розы", "розе", "розу", "розой", "rose", "ward", "taif"],
  },
  {
    id: "vanilla",
    nameRu: "Мадагаскарская ваниль",
    nameEn: "Vanilla",
    keywords: ["ванил", "vanil"],
  },
  {
    id: "amber",
    nameRu: "Золотая и серая амбра",
    nameEn: "Golden & Grey Amber",
    keywords: ["амбр", "amber", "ambrox"],
  },
  {
    id: "musk",
    nameRu: "Белый мускус",
    nameEn: "White Musk",
    keywords: ["мускус", "musk"],
  },
  {
    id: "saffron",
    nameRu: "Королевский шафран",
    nameEn: "Saffron",
    keywords: ["шафран", "saffron"],
  },
  {
    id: "bergamot",
    nameRu: "Сицилийский бергамот",
    nameEn: "Sicilian Bergamot",
    keywords: ["бергамот", "bergamot"],
  },
  {
    id: "sandalwood",
    nameRu: "Сандал",
    nameEn: "Sandalwood",
    keywords: ["сандал", "sandal"],
  },
  {
    id: "patchouli",
    nameRu: "Пачули",
    nameEn: "Patchouli",
    keywords: ["пачул", "patchouli"],
  },
  {
    id: "leather",
    nameRu: "Кожаный аккорд",
    nameEn: "Leather",
    keywords: ["кожа", "кожан", "leather"],
  },
  {
    id: "incense",
    nameRu: "Дымный ладан",
    nameEn: "Frankincense & Incense",
    keywords: [
      "ладан",
      "дым",
      "incense",
      "frankincense",
      "opoponax",
      "опопонакс",
    ],
  },
  {
    id: "tonka",
    nameRu: "Бобы тонка",
    nameEn: "Tonka Bean",
    keywords: ["тонка", "tonka", "кумарин"],
  },
  {
    id: "caramel",
    nameRu: "Карамель",
    nameEn: "Caramel",
    keywords: ["карамел", "caramel"],
  },
  {
    id: "cardamom",
    nameRu: "Кардамон",
    nameEn: "Cardamom",
    keywords: ["кардамон", "cardamom"],
  },
  {
    id: "cinnamon",
    nameRu: "Корица",
    nameEn: "Cinnamon",
    keywords: ["кориц", "cinnamon"],
  },
  {
    id: "lavender",
    nameRu: "Французская лаванда",
    nameEn: "French Lavender",
    keywords: ["лаванд", "lavender", "khuzama"],
  },
  {
    id: "cedar",
    nameRu: "Благородный кедр",
    nameEn: "Cedarwood",
    keywords: ["кедр", "кипарис", "сосн", "елов", "cedar", "cypress", "pine"],
  },
  {
    id: "vetiver",
    nameRu: "Ветивер",
    nameEn: "Vetiver",
    keywords: ["ветивер", "vetiver"],
  },
  {
    id: "jasmine",
    nameRu: "Жасмин самбак",
    nameEn: "Jasmine Sambac",
    keywords: ["жасмин", "jasmine"],
  },
  {
    id: "iris",
    nameRu: "Ирис и пудра",
    nameEn: "Iris & Powder",
    keywords: ["ирис", "пудр", "iris", "powder"],
  },
  {
    id: "violet",
    nameRu: "Фиалка и пион",
    nameEn: "Violet & Peony",
    keywords: ["фиалк", "пион", "violet", "peony"],
  },
  {
    id: "orange-blossom",
    nameRu: "Флердоранж и нероли",
    nameEn: "Orange Blossom & Neroli",
    keywords: ["флердоранж", "нероли", "orange blossom", "neroli"],
  },
  {
    id: "ylang",
    nameRu: "Иланг-иланг",
    nameEn: "Ylang-Ylang",
    keywords: ["иланг", "ylang"],
  },
  {
    id: "peach",
    nameRu: "Сладкий персик",
    nameEn: "Sweet Peach",
    keywords: ["персик", "peach"],
  },
  {
    id: "cherry",
    nameRu: "Спелая вишня",
    nameEn: "Ripe Cherry",
    keywords: ["вишн", "cherry"],
  },
  {
    id: "pear",
    nameRu: "Сочная груша",
    nameEn: "Juicy Pear",
    keywords: ["груш", "pear"],
  },
  {
    id: "apple",
    nameRu: "Зеленое яблоко",
    nameEn: "Green Apple",
    keywords: ["яблок", "apple"],
  },
  {
    id: "berries",
    nameRu: "Черная смородина и малина",
    nameEn: "Blackcurrant & Raspberry",
    keywords: ["смородин", "малин", "ягод", "blackcurrant", "raspberry"],
  },
  {
    id: "mandarin",
    nameRu: "Мандарин и апельсин",
    nameEn: "Mandarin & Orange",
    keywords: ["мандарин", "апельсин", "mandarin", "orange"],
  },
  {
    id: "grapefruit",
    nameRu: "Грейпфрут и лимон",
    nameEn: "Grapefruit & Lemon",
    keywords: ["грейпфрут", "лимон", "лайм", "grapefruit", "lemon", "lime"],
  },
  {
    id: "pepper",
    nameRu: "Розовый и черный перец",
    nameEn: "Pink & Black Pepper",
    keywords: ["перец", "pepper"],
  },
  {
    id: "ginger",
    nameRu: "Имбирь и мускатный орех",
    nameEn: "Ginger & Nutmeg",
    keywords: ["имбир", "мускат", "гвоздик", "ginger", "nutmeg", "clove"],
  },
  {
    id: "tobacco",
    nameRu: "Табачный лист",
    nameEn: "Tobacco Leaf",
    keywords: ["табак", "табач", "tobacco"],
  },
  {
    id: "coffee",
    nameRu: "Кофе",
    nameEn: "Coffee",
    keywords: ["кофе", "coffee"],
  },
  {
    id: "almond",
    nameRu: "Миндаль и пралине",
    nameEn: "Almond & Praline",
    keywords: ["миндал", "пралине", "кокос", "almond", "praline", "coconut"],
  },
  {
    id: "sea-breeze",
    nameRu: "Морской бриз",
    nameEn: "Sea Breeze",
    keywords: ["морск", "бриз", "акват", "sea breeze", "marine"],
  },
  {
    id: "mint",
    nameRu: "Свежая мята и шалфей",
    nameEn: "Fresh Mint & Sage",
    keywords: ["мят", "шалфей", "геран", "mint", "sage", "geranium"],
  },
  {
    id: "oakmoss",
    nameRu: "Дубовый мох",
    nameEn: "Oakmoss",
    keywords: ["мох", "oakmoss", "берез", "birch"],
  },
];

/**
 * High-precision note matchers with word-boundary awareness and negative exclusions.
 * Prevents false positives like "розовый перец" (pink pepper) matching "роза" (rose),
 * or "пудра" matching "уд", or "pineapple" matching "apple".
 */
const NOTE_MATCHERS = {
  rose: (text) => {
    const clean = text
      .replace(/\b(?:pink\s+pepper(?:corn)?|baies?\s+roses?)\b/gi, " ")
      .replace(/розов\w*\s+перец\w*/gi, " ")
      .replace(/розмарин\w*|rosemary/gi, " ")
      .replace(/розов\w*\s+дерев\w*|rosewood/gi, " ")
      .replace(/тубероз\w*|tuberose/gi, " ");
    return /(?:^|[^\p{L}\p{N}])(?:дамасск\w*\s+роз\w*|таифск\w*\s+роз\w*|болгарск\w*\s+роз\w*|столепестков\w*\s+роз\w*|роз[аеуой]|розы|роз(?:\s|$|[,\.!\?;:])|розов\w*\s+(?:масл|вод|абсолют|лепестк)|rose|roses|damask\s+rose|taif\s+rose|ward|taif)(?:$|[^\p{L}\p{N}])/iu.test(
      clean,
    );
  },
  oud: (text) => {
    return /(?:^|[^\p{L}\p{N}])(?:уд|уда|удом|уде|удов\w*|агар\w*|oud|agarwood|aoud|oudh)(?:$|[^\p{L}\p{N}])/iu.test(
      text,
    );
  },
  mint: (text) => {
    return /(?:^|[^\p{L}\p{N}])(?:мят\w*|шалфей\w*|геран\w*|mint|spearmint|peppermint|sage|clary\s+sage|geranium)(?:$|[^\p{L}\p{N}])/iu.test(
      text,
    );
  },
  pepper: (text) => {
    return /(?:^|[^\p{L}\p{N}])(?:перец|перц\w*|розов\w*\s+перец\w*|черн\w*\s+перец\w*|сычуаньск\w*\s+перец\w*|pepper|peppercorn|pink\s+pepper|black\s+pepper)(?:$|[^\p{L}\p{N}])/iu.test(
      text,
    );
  },
  leather: (text) => {
    return /(?:^|[^\p{L}\p{N}])(?:кож[аеуой]|кожи|кожан\w*|замш\w*|leather|suede)(?:$|[^\p{L}\p{N}])/iu.test(
      text,
    );
  },
  pear: (text) => {
    return /(?:^|[^\p{L}\p{N}])(?:груш\w*|\bpear\b|\bpears\b)(?:$|[^\p{L}\p{N}])/iu.test(
      text,
    );
  },
  apple: (text) => {
    return /(?:^|[^\p{L}\p{N}])(?:яблок\w*|\bapple\b|\bapples\b)(?:$|[^\p{L}\p{N}])/iu.test(
      text,
    );
  },
  oakmoss: (text) => {
    return /(?:^|[^\p{L}\p{N}])(?:мох|мха|мхом|дубов\w*\s+мох\w*|берез\w*|oakmoss|moss|birch)(?:$|[^\p{L}\p{N}])/iu.test(
      text,
    );
  },
};

const EXTRA_FILTER_CATEGORIES = [
  {
    id: "oriental",
    slug: "oriental",
    nameRu: "ВОСТОЧНЫЕ И АМБРОВЫЕ",
    nameEn: "ORIENTAL & AMBER",
  },
  { id: "woody", slug: "woody", nameRu: "ДРЕВЕСНЫЕ", nameEn: "WOODY" },
  {
    id: "fruity",
    slug: "fruity",
    nameRu: "ФРУКТОВЫЕ И ЯГОДНЫЕ",
    nameEn: "FRUITY & BERRY",
  },
  { id: "leather", slug: "leather", nameRu: "КОЖАНЫЕ", nameEn: "LEATHER" },
  {
    id: "musky",
    slug: "musky",
    nameRu: "МУСКУСНЫЕ И ПУДРОВЫЕ",
    nameEn: "MUSKY & POWDERY",
  },
];

const FORMAT_OPTIONS = [
  { id: "all", nameRu: "Все ароматы", nameEn: "All Items" },
  { id: "sets", nameRu: "Только сеты и наборы", nameEn: "Sets & Gifts Only" },
  { id: "bottles", nameRu: "Только флаконы", nameEn: "Bottles Only" },
];

const LONGEVITY_OPTIONS = [
  {
    id: "eternal",
    nameRu: "Максимальная (12–16+ ч)",
    nameEn: "Maximum (12–16+ hrs)",
    matcher: (p) => {
      const long =
        `${p.longevityRu || ""} ${p.longevity || ""} ${p.longevityEn || ""}`.toLowerCase();
      const conc =
        `${p.concentration || ""} ${p.categoryRu || ""}`.toLowerCase();
      return (
        long.includes("12–16") ||
        long.includes("12-16") ||
        long.includes("максимальная") ||
        conc.includes("extrait") ||
        conc.includes("cpo") ||
        conc.includes("масло") ||
        conc.includes("маслян")
      );
    },
  },
  {
    id: "very-long",
    nameRu: "Очень высокая (10–14 ч)",
    nameEn: "Very Long-Lasting (10–14 hrs)",
    matcher: (p) => {
      const long =
        `${p.longevityRu || ""} ${p.longevity || ""} ${p.longevityEn || ""}`.toLowerCase();
      return (
        long.includes("10–14") ||
        long.includes("10-14") ||
        long.includes("очень высокая") ||
        long.includes("very long")
      );
    },
  },
  {
    id: "long",
    nameRu: "Высокая (8–12 ч)",
    nameEn: "Long-Lasting (8–12 hrs)",
    matcher: (p) => {
      const long =
        `${p.longevityRu || ""} ${p.longevity || ""} ${p.longevityEn || ""}`.toLowerCase();
      return (
        long.includes("8–12") ||
        long.includes("8-12") ||
        long.includes("8–11") ||
        long.includes("8-11") ||
        long.includes("высокая") ||
        long.includes("стойкая свежесть")
      );
    },
  },
  {
    id: "moderate",
    nameRu: "Умеренная (до 8-10 ч)",
    nameEn: "Moderate (up to 8-10 hrs)",
    matcher: (p) => {
      const long =
        `${p.longevityRu || ""} ${p.longevity || ""} ${p.longevityEn || ""}`.toLowerCase();
      return (
        long.includes("умерен") ||
        long.includes("до 8") ||
        long.includes("4–6") ||
        long.includes("6–8") ||
        long.includes("7–10")
      );
    },
  },
];

const VOLUME_OPTIONS = [
  {
    id: "mini",
    nameRu: "До 30 мл (аттары, мини)",
    nameEn: "Up to 30 ml (attars, mini)",
    matcher: (ml) => ml <= 30,
  },
  {
    id: "50ml",
    nameRu: "50 мл (50–65 мл)",
    nameEn: "50 ml (50–65 ml)",
    matcher: (ml) => ml > 30 && ml <= 65,
  },
  {
    id: "75-90ml",
    nameRu: "75–90 мл",
    nameEn: "75–90 ml",
    matcher: (ml) => ml >= 70 && ml <= 90,
  },
  {
    id: "100ml",
    nameRu: "100 мл (Классический)",
    nameEn: "100 ml (Classic Flacon)",
    matcher: (ml) => ml === 100,
  },
  {
    id: "large",
    nameRu: "Более 100 мл (120–250 мл)",
    nameEn: "100+ ml (120–250 ml)",
    matcher: (ml) => ml > 100,
  },
];

function getPerfumeMl(p) {
  if (!p) return 100;
  return (
    parseVolumeMl(p.name) ||
    parseVolumeMl(p.volume) ||
    parseVolumeMl(p.info?.volume) ||
    100
  );
}

function buildPerfumePaletteText(p) {
  return [
    ...(p.topNotes || []),
    ...(p.heartNotes || []),
    ...(p.baseNotes || []),
    ...(p.topNotesRu || []),
    ...(p.heartNotesRu || []),
    ...(p.baseNotesRu || []),
    ...(p.topNotesEn || []),
    ...(p.heartNotesEn || []),
    ...(p.baseNotesEn || []),
    p.notesSummary || "",
    p.notesSummaryRu || "",
    p.notesSummaryEn || "",
  ]
    .join(" ")
    .toLowerCase();
}

function buildPerfumeNotesText(p) {
  return [
    ...(p.topNotes || []),
    ...(p.heartNotes || []),
    ...(p.baseNotes || []),
    ...(p.topNotesEn || []),
    ...(p.heartNotesEn || []),
    ...(p.baseNotesEn || []),
    p.notesSummary || "",
    p.notesSummaryEn || "",
    p.description || "",
    p.descriptionEn || "",
    p.categoryRu || "",
    p.categoryEn || "",
    p.name || "",
  ]
    .join(" ")
    .toLowerCase();
}

function matchesCategoryKey(p, catKey, allNotesText, paletteMap = null) {
  const normalizedPaletteId = normalizePaletteCategoryId(catKey);
  if (PALETTE_CATEGORY_IDS.includes(normalizedPaletteId)) {
    const classification =
      (paletteMap && paletteMap.get(String(p?.id))) ||
      classifyPerfumePalette(p);
    return classification.categories.includes(normalizedPaletteId);
  }

  const pCat = (p.category || "").toLowerCase();
  const pInfoCat =
    `${p.info?.category || ""} ${p.categoryName || ""} ${p.categoryRu || ""} ${p.categoryEn || ""}`.toLowerCase();
  if (catKey === "oriental") {
    return (
      pCat === "spicy" ||
      pCat === "oud" ||
      pCat === "gourmand" ||
      pInfoCat.includes("восточ") ||
      pInfoCat.includes("амбр") ||
      allNotesText.includes("амбр")
    );
  }
  if (catKey === "woody") {
    return (
      pCat === "oud" ||
      pCat === "fougere" ||
      pInfoCat.includes("древ") ||
      allNotesText.includes("сандал") ||
      allNotesText.includes("кедр") ||
      allNotesText.includes("ветивер") ||
      allNotesText.includes("пачул")
    );
  }
  if (catKey === "fruity") {
    return (
      pInfoCat.includes("фрукт") ||
      pInfoCat.includes("ягод") ||
      pInfoCat.includes("вишн") ||
      allNotesText.includes("персик") ||
      allNotesText.includes("груш") ||
      allNotesText.includes("вишн") ||
      allNotesText.includes("малин") ||
      allNotesText.includes("смородин") ||
      allNotesText.includes("яблок")
    );
  }
  if (catKey === "leather") {
    return (
      pInfoCat.includes("кож") ||
      allNotesText.includes("кожа") ||
      allNotesText.includes("leather")
    );
  }
  if (catKey === "musky") {
    return (
      pInfoCat.includes("мускус") ||
      pInfoCat.includes("пудр") ||
      allNotesText.includes("белый мускус") ||
      allNotesText.includes("ирис")
    );
  }
  return (
    pCat === catKey ||
    pCat.replace(/[^a-z0-9]/g, "") === catKey.replace(/[^a-z0-9]/g, "")
  );
}

function matchesNoteKey(noteKey, allNotesText) {
  const cleanKey = noteKey.toLowerCase();
  const noteObj = POPULAR_NOTES.find(
    (n) =>
      n.id === cleanKey ||
      n.nameRu.toLowerCase() === cleanKey ||
      n.nameEn.toLowerCase() === cleanKey,
  );
  if (!noteObj) {
    return allNotesText.includes(cleanKey);
  }
  if (typeof NOTE_MATCHERS[noteObj.id] === "function") {
    return NOTE_MATCHERS[noteObj.id](allNotesText);
  }
  if (Array.isArray(noteObj.keywords)) {
    return noteObj.keywords.some((kw) => {
      const kwLower = kw.toLowerCase();
      if (kwLower.length <= 4) {
        const escaped = kwLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(
          `(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`,
          "iu",
        ).test(allNotesText);
      }
      return allNotesText.includes(kwLower);
    });
  }
  return (
    allNotesText.includes(noteObj.nameRu.toLowerCase()) ||
    allNotesText.includes(noteObj.nameEn.toLowerCase())
  );
}

// Always 4 items per row -> page size multiple of 4 (e.g. 24 = 6 full rows)
const PAGE_SIZE = 24;

export default function Featured() {
  const { language, t } = useLanguage();
  const { user, isPrivileged: isPrivContext } = useAuth();
  const isPriv = Boolean(isPrivContext || checkIsPrivileged(user));
  const { formatPrice } = useCurrency();
  const [, setMarketPricesTick] = useState(0);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isInCart, toggleCart } = useCartState();
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop((window.scrollY || 0) > 420);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollToCatalogTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Multi-select state synced with URL searchParams
  const [selectedCategories, setSelectedCategories] = useState(() => {
    const raw = searchParams.get("category");
    return raw && raw !== "all"
      ? raw
          .split(",")
          .map((c) => c.trim().toLowerCase())
          .filter(Boolean)
      : [];
  });
  const [selectedBrands, setSelectedBrands] = useState(() => {
    const raw = searchParams.get("brand");
    return raw
      ? raw
          .split(",")
          .map((b) => b.trim())
          .filter(Boolean)
      : [];
  });
  const [selectedSeries, setSelectedSeries] = useState(() => {
    const raw = searchParams.get("series");
    return raw
      ? raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  });
  const [selectedGenders, setSelectedGenders] = useState(() => {
    const raw = searchParams.get("gender");
    return raw
      ? raw
          .split(",")
          .map((g) => g.trim())
          .filter(Boolean)
      : [];
  });
  const [selectedNotes, setSelectedNotes] = useState(() => {
    const raw = searchParams.get("notes") || searchParams.get("note");
    return raw
      ? raw
          .split(",")
          .map((n) => n.trim().toLowerCase())
          .filter(Boolean)
      : [];
  });
  const [selectedVolumes, setSelectedVolumes] = useState(() => {
    const raw = searchParams.get("volume") || searchParams.get("volumes");
    return raw
      ? raw
          .split(",")
          .map((v) => v.trim().toLowerCase())
          .filter(Boolean)
      : [];
  });
  const [selectedLongevities, setSelectedLongevities] = useState(() => {
    const raw = searchParams.get("longevity") || searchParams.get("duration");
    return raw
      ? raw
          .split(",")
          .map((l) => l.trim().toLowerCase())
          .filter(Boolean)
      : [];
  });
  const [selectedFormat, setSelectedFormat] = useState(() => {
    const raw = searchParams.get("format");
    if (raw === "sets" || raw === "bottles") return raw;
    if (
      searchParams.get("sets") === "1" ||
      searchParams.get("sets") === "only" ||
      searchParams.get("onlySets") === "1"
    )
      return "sets";
    return "all";
  });
  const [sortBy, setSortBy] = useState(() => {
    const raw = searchParams.get("sort");
    return raw &&
      (raw === "price-asc" || raw === "price-desc" || raw === "popular")
      ? raw
      : "popular";
  });
  const [priceMin, setPriceMin] = useState(() => {
    const raw = searchParams.get("minPrice");
    if (raw === null || raw === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : null;
  });
  const [priceMax, setPriceMax] = useState(() => {
    const raw = searchParams.get("maxPrice");
    if (raw === null || raw === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : null;
  });

  // Sync state back to URL query parameters without resetting scroll position
  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedCategories.length > 0)
      params.set("category", selectedCategories.join(","));
    if (selectedBrands.length > 0)
      params.set("brand", selectedBrands.join(","));
    if (selectedSeries.length > 0)
      params.set("series", selectedSeries.join(","));
    if (selectedGenders.length > 0)
      params.set("gender", selectedGenders.join(","));
    if (selectedNotes.length > 0) params.set("notes", selectedNotes.join(","));
    if (selectedVolumes.length > 0)
      params.set("volume", selectedVolumes.join(","));
    if (selectedLongevities.length > 0)
      params.set("longevity", selectedLongevities.join(","));
    if (selectedFormat && selectedFormat !== "all")
      params.set("format", selectedFormat);
    if (sortBy && sortBy !== "popular") params.set("sort", sortBy);
    if (priceMin !== null && Number.isFinite(priceMin))
      params.set("minPrice", String(priceMin));
    if (priceMax !== null && Number.isFinite(priceMax))
      params.set("maxPrice", String(priceMax));
    setSearchParams(params, { replace: true, preventScrollReset: true });
  }, [
    selectedCategories,
    selectedBrands,
    selectedSeries,
    selectedGenders,
    selectedNotes,
    selectedVolumes,
    selectedLongevities,
    selectedFormat,
    sortBy,
    priceMin,
    priceMax,
    setSearchParams,
  ]);

  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);

  const [perfumes, setPerfumes] = useState(() => getCachedPerfumes() || []);
  const [loading, setLoading] = useState(
    () => (getCachedPerfumes() || []).length === 0,
  );
  const [categories] = useState(() => [
    ...getCategories(),
    ...EXTRA_FILTER_CATEGORIES,
  ]);
  const [addedIds, setAddedIds] = useState({});

  const [visibleLimit, setVisibleLimit] = useState(() => {
    const saved = Number(sessionStorage.getItem("warda_visible_featured"));
    return Number.isFinite(saved) && saved >= PAGE_SIZE ? saved : PAGE_SIZE;
  });

  useEffect(() => {
    sessionStorage.setItem("warda_visible_featured", String(visibleLimit));
  }, [visibleLimit]);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const sentinelRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadPublicMarketPrices().then(() => {
      if (!cancelled) setMarketPricesTick((v) => v + 1);
    });
    getPerfumes()
      .then((items) => {
        if (!cancelled) {
          const valid = (items || []).filter(
            (p) => hasCompletedGeneratedImage(p) && !isPerfumeSet(p),
          );
          setPerfumes(valid);
          setLoading(false);
        }
      })
      .catch((error) => {
        console.warn("Could not load catalog:", error);
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const setsCount = useMemo(() => {
    return perfumes.filter(isPerfumeSet).length;
  }, [perfumes]);

  // Multi-toggle helpers
  const toggleCategory = (catId) => {
    setVisibleLimit(PAGE_SIZE);
    setSelectedCategories((prev) => {
      const lower = catId.toLowerCase();
      if (prev.includes(lower)) {
        return prev.filter((c) => c !== lower);
      }
      return [...prev, lower];
    });
  };

  const toggleBrand = (brand) => {
    setVisibleLimit(PAGE_SIZE);
    setSelectedBrands((prev) => {
      if (prev.includes(brand)) {
        return prev.filter((b) => b !== brand);
      }
      return [...prev, brand];
    });
  };

  const toggleGender = (genderId) => {
    setVisibleLimit(PAGE_SIZE);
    setSelectedGenders((prev) => {
      if (prev.includes(genderId)) {
        return prev.filter((g) => g !== genderId);
      }
      return [...prev, genderId];
    });
  };

  const toggleNote = (noteId) => {
    setVisibleLimit(PAGE_SIZE);
    setSelectedNotes((prev) => {
      if (prev.includes(noteId)) {
        return prev.filter((n) => n !== noteId);
      }
      return [...prev, noteId];
    });
  };

  const toggleVolume = (volId) => {
    setVisibleLimit(PAGE_SIZE);
    setSelectedVolumes((prev) => {
      if (prev.includes(volId)) {
        return prev.filter((v) => v !== volId);
      }
      return [...prev, volId];
    });
  };

  const toggleLongevity = (longId) => {
    setVisibleLimit(PAGE_SIZE);
    setSelectedLongevities((prev) => {
      if (prev.includes(longId)) {
        return prev.filter((l) => l !== longId);
      }
      return [...prev, longId];
    });
  };

  const toggleFormat = (formatId) => {
    setVisibleLimit(PAGE_SIZE);
    setSelectedFormat(formatId);
  };

  const toggleSeries = (series) => {
    setVisibleLimit(PAGE_SIZE);
    setSelectedSeries((prev) =>
      prev.includes(series)
        ? prev.filter((item) => item !== series)
        : [...prev, series],
    );
  };

  const toggleOnlySets = () => {
    setVisibleLimit(PAGE_SIZE);
    setSelectedFormat((prev) => (prev === "sets" ? "all" : "sets"));
  };

  const priceBounds = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const p of perfumes || []) {
      const val = Number(getDefaultCatalogPrice(p, language) || 0);
      if (Number.isFinite(val) && val > 0) {
        if (val < min) min = val;
        if (val > max) max = val;
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
      return { min: 0, max: 200 };
    }
    const flooredMin = Math.max(0, Math.floor(min));
    const ceiledMax = Math.max(flooredMin + 1, Math.ceil(max));
    return { min: flooredMin, max: ceiledMax };
  }, [perfumes, language]);

  const effectiveMinPrice =
    priceMin !== null
      ? Math.max(priceBounds.min, Math.min(priceMin, priceBounds.max))
      : priceBounds.min;
  const effectiveMaxPrice =
    priceMax !== null
      ? Math.min(priceBounds.max, Math.max(priceMax, effectiveMinPrice))
      : priceBounds.max;
  const isPriceFilterActive =
    (priceMin !== null && effectiveMinPrice > priceBounds.min) ||
    (priceMax !== null && effectiveMaxPrice < priceBounds.max);

  const resetAllFilters = () => {
    setSelectedCategories([]);
    setSelectedBrands([]);
    setSelectedSeries([]);
    setSelectedGenders([]);
    setSelectedNotes([]);
    setSelectedVolumes([]);
    setSelectedLongevities([]);
    setSelectedFormat("all");
    setPriceMin(null);
    setPriceMax(null);
    setSortBy("popular");
    setVisibleLimit(PAGE_SIZE);
    setSearchParams({}, { replace: true, preventScrollReset: true });
  };

  // Active filter count
  const totalActiveFilters =
    selectedCategories.length +
    selectedBrands.length +
    selectedSeries.length +
    selectedGenders.length +
    selectedNotes.length +
    selectedVolumes.length +
    selectedLongevities.length +
    (selectedFormat !== "all" ? 1 : 0) +
    (isPriceFilterActive ? 1 : 0);

  const perfumeNotesTexts = useMemo(
    () => (perfumes || []).map((p) => buildPerfumeNotesText(p)),
    [perfumes],
  );

  const perfumePaletteTexts = useMemo(
    () => (perfumes || []).map((p) => buildPerfumePaletteText(p)),
    [perfumes],
  );

  // Synced filter options: only show brands, scent categories, and notes actually present on the site
  const availableBrands = useMemo(() => {
    if (!perfumes || perfumes.length === 0) return [];
    const matched = [];
    const seenLower = new Set();
    for (const brand of POPULAR_ARABIAN_BRANDS) {
      const bLower = brand.toLowerCase();
      const exists = perfumes.some((p) => {
        const pb = (p.brand || "").toLowerCase();
        const pn = (p.name || "").toLowerCase();
        return pb.includes(bLower) || pn.includes(bLower);
      });
      if (exists && !seenLower.has(bLower)) {
        seenLower.add(bLower);
        matched.push(brand);
      }
    }
    const extras = [];
    for (const p of perfumes) {
      const rawBrand = String(p.brand || "").trim();
      if (!rawBrand) continue;
      const bLower = rawBrand.toLowerCase();
      const alreadyCovered = [...seenLower].some(
        (known) => bLower.includes(known) || known.includes(bLower),
      );
      if (!alreadyCovered) {
        seenLower.add(bLower);
        extras.push(rawBrand);
      }
    }
    extras.sort((a, b) => a.localeCompare(b));
    return [...matched, ...extras];
  }, [perfumes]);

  const availableSeries = useMemo(() => {
    if (!perfumes || perfumes.length === 0) return [];
    const counts = new Map();
    for (const p of perfumes) {
      const s = String(p?.series || "").trim();
      if (s) counts.set(s, (counts.get(s) || 0) + 1);
    }
    return Array.from(counts.entries())
      .filter(([, count]) => count >= 2)
      .map(([name]) => name)
      .sort((a, b) => a.localeCompare(b));
  }, [perfumes]);

  const perfumePaletteMap = useMemo(() => {
    const map = new Map();
    for (const p of perfumes || []) {
      if (p && p.id != null) {
        map.set(String(p.id), classifyPerfumePalette(p));
      }
    }
    return map;
  }, [perfumes]);

  const availableCategories = useMemo(() => {
    if (!perfumes || perfumes.length === 0) return categories;
    return categories.filter((cat) => {
      const catKey = (cat.slug || cat.id || "").toLowerCase();
      return perfumes.some((p, idx) =>
        matchesCategoryKey(
          p,
          catKey,
          perfumeNotesTexts[idx] || "",
          perfumePaletteMap,
        ),
      );
    });
  }, [categories, perfumes, perfumeNotesTexts, perfumePaletteMap]);

  const availableNotes = useMemo(() => {
    if (!perfumes || perfumes.length === 0) return [];
    const matchedPopular = POPULAR_NOTES.map((note) => {
      let count = 0;
      for (const txt of perfumePaletteTexts) {
        if (txt && matchesNoteKey(note.id, txt)) count++;
      }
      return { note, count };
    })
      .filter((entry) => entry.count > 0)
      .sort((a, b) => b.count - a.count)
      .map((entry) => entry.note);

    // Also include frequent real palette notes from verified DB pyramids not in POPULAR_NOTES
    const extraCounts = new Map();
    for (const p of perfumes) {
      if (!p.notesVerified) continue;
      const seenInPerfume = new Set();
      const rawList = [
        ...(Array.isArray(p.topNotesEn) ? p.topNotesEn : []),
        ...(Array.isArray(p.heartNotesEn) ? p.heartNotesEn : []),
        ...(Array.isArray(p.baseNotesEn) ? p.baseNotesEn : []),
      ];
      for (const raw of rawList) {
        const clean = String(raw || "").trim();
        const key = clean.toLowerCase();
        if (!key || key.length < 3 || seenInPerfume.has(key)) continue;
        seenInPerfume.add(key);
        if (matchedPopular.some((pn) => matchesNoteKey(pn.id, key))) continue;
        const prev = extraCounts.get(key);
        if (prev) prev.count++;
        else extraCounts.set(key, { id: key, label: clean, count: 1 });
      }
    }

    const extras = Array.from(extraCounts.values())
      .filter((e) => e.count >= 4)
      .sort((a, b) => b.count - a.count)
      .slice(0, Math.max(0, 28 - matchedPopular.length))
      .map((e) => ({ id: e.id, nameRu: e.label, nameEn: e.label }));

    return [...matchedPopular, ...extras];
  }, [perfumes, perfumePaletteTexts]);

  // Deterministic shuffled collection for default assortment (вразброс)
  const shuffledPerfumes = useMemo(() => {
    if (!perfumes || perfumes.length === 0) return [];
    const arr = [...perfumes];
    let seed = 42;
    for (let i = arr.length - 1; i > 0; i--) {
      seed = (seed * 9301 + 49297) % 233280;
      const j = Math.floor((seed / 233280) * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    const regular = [];
    const fresheners = [];
    for (const item of arr) {
      if (isAirFreshener(item)) fresheners.push(item);
      else regular.push(item);
    }
    return [...regular, ...fresheners];
  }, [perfumes]);

  // Filtered perfumes calculation
  const filteredPerfumes = useMemo(() => {
    const matchedNoteCountById = new Map();
    let result = [];
    if (totalActiveFilters === 0) {
      result = [...perfumes];
    } else {
      result = perfumes.filter((p) => {
        // Format / Sets filter
        if (selectedFormat === "sets") {
          if (!isPerfumeSet(p)) return false;
        } else if (selectedFormat === "bottles") {
          if (isPerfumeSet(p)) return false;
        }

        // Bottle volume filter
        if (selectedVolumes.length > 0) {
          const ml = getPerfumeMl(p);
          const matchesVolume = selectedVolumes.some((volId) => {
            const opt = VOLUME_OPTIONS.find((v) => v.id === volId);
            return opt ? opt.matcher(ml) : false;
          });
          if (!matchesVolume) return false;
        }

        // Longevity filter
        if (selectedLongevities.length > 0) {
          const matchesLongevity = selectedLongevities.some((longId) => {
            const opt = LONGEVITY_OPTIONS.find((l) => l.id === longId);
            return opt ? opt.matcher(p) : false;
          });
          if (!matchesLongevity) return false;
        }

        const allNotesText = buildPerfumeNotesText(p);

        // 1. Categories filter (OR within categories)
        if (selectedCategories.length > 0) {
          const matchesAnyCat = selectedCategories.some((catKey) =>
            matchesCategoryKey(p, catKey, allNotesText, perfumePaletteMap),
          );
          if (!matchesAnyCat) return false;
        }

        // 2. Brands filter (OR within brands)
        if (selectedBrands.length > 0) {
          const pBrand = (p.brand || "").toLowerCase();
          const pName = (p.name || "").toLowerCase();
          const matchesBrand = selectedBrands.some((b) => {
            const bLower = b.toLowerCase();
            return pBrand.includes(bLower) || pName.includes(bLower);
          });
          if (!matchesBrand) return false;
        }

        // 2.5 Series / Collection filter (OR within series)
        if (selectedSeries.length > 0) {
          const pSeries = (p.series || "").toLowerCase();
          const pName = (p.name || p.title || "").toLowerCase();
          const matchesSeries = selectedSeries.some((s) => {
            const sLower = s.toLowerCase();
            if (pSeries === sLower) return true;
            const escaped = sLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            return new RegExp(`\\b${escaped}\\b`, "i").test(pName);
          });
          if (!matchesSeries) return false;
        }

        // 3. Gender filter (OR within gender)
        if (selectedGenders.length > 0) {
          const pGender = (p.gender || p.info?.gender || "").toLowerCase();
          const matchesGender = selectedGenders.some((g) => {
            if (g === "Women")
              return pGender.includes("жен") || pGender.includes("women");
            if (g === "Men")
              return (
                (pGender.includes("муж") || pGender.includes("men")) &&
                !pGender.includes("women")
              );
            return pGender.includes("уни") || pGender.includes("uni");
          });
          if (!matchesGender) return false;
        }

        // 4. Notes filter (OR logic against real olfactory palette; ranked by matched note count)
        if (selectedNotes.length > 0) {
          const paletteText = buildPerfumePaletteText(p);
          let matchedCount = 0;
          for (const noteKey of selectedNotes) {
            if (paletteText && matchesNoteKey(noteKey, paletteText)) {
              matchedCount++;
            }
          }
          if (matchedCount === 0) return false;
          matchedNoteCountById.set(p.id, matchedCount);
        }

        // 5. Price range filter
        if (isPriceFilterActive) {
          const pPrice = Number(getDefaultCatalogPrice(p, language) || 0);
          if (pPrice < effectiveMinPrice || pPrice > effectiveMaxPrice) {
            return false;
          }
        }

        return true;
      });
    }

    if (selectedNotes.length > 1) {
      result.sort((a, b) => {
        const countDiff =
          (matchedNoteCountById.get(b.id) || 0) -
          (matchedNoteCountById.get(a.id) || 0);
        if (countDiff !== 0) return countDiff;
        if (sortBy === "price-asc") {
          return (
            (getDefaultCatalogPrice(a, language) || 0) -
            (getDefaultCatalogPrice(b, language) || 0)
          );
        }
        if (sortBy === "price-desc") {
          return (
            (getDefaultCatalogPrice(b, language) || 0) -
            (getDefaultCatalogPrice(a, language) || 0)
          );
        }
        const gtA = Number.isFinite(a.googleTrendsAverage)
          ? a.googleTrendsAverage
          : -1;
        const gtB = Number.isFinite(b.googleTrendsAverage)
          ? b.googleTrendsAverage
          : -1;
        if (gtB !== gtA) return gtB - gtA;
        const scoreA =
          (a.isBestSeller ? 50 : 0) +
          (a.isFeatured ? 25 : 0) +
          (Number(a.rating) || 4.5) * 10 +
          (Number(a.reviewsCount) || 0);
        const scoreB =
          (b.isBestSeller ? 50 : 0) +
          (b.isFeatured ? 25 : 0) +
          (Number(b.rating) || 4.5) * 10 +
          (Number(b.reviewsCount) || 0);
        return scoreB - scoreA;
      });
    } else if (sortBy === "price-asc") {
      result.sort(
        (a, b) =>
          (getDefaultCatalogPrice(a, language) || 0) -
          (getDefaultCatalogPrice(b, language) || 0),
      );
    } else if (sortBy === "price-desc") {
      result.sort(
        (a, b) =>
          (getDefaultCatalogPrice(b, language) || 0) -
          (getDefaultCatalogPrice(a, language) || 0),
      );
    } else if (sortBy === "popular") {
      result.sort((a, b) => {
        const gtA = Number.isFinite(a.googleTrendsAverage)
          ? a.googleTrendsAverage
          : -1;
        const gtB = Number.isFinite(b.googleTrendsAverage)
          ? b.googleTrendsAverage
          : -1;
        if (gtB !== gtA) return gtB - gtA;
        const scoreA =
          (a.isBestSeller ? 50 : 0) +
          (a.isFeatured ? 25 : 0) +
          (Number(a.rating) || 4.5) * 10 +
          (Number(a.reviewsCount) || 0);
        const scoreB =
          (b.isBestSeller ? 50 : 0) +
          (b.isFeatured ? 25 : 0) +
          (Number(b.rating) || 4.5) * 10 +
          (Number(b.reviewsCount) || 0);
        return scoreB - scoreA;
      });
    }

    const regular = [];
    const fresheners = [];
    for (const item of result) {
      if (isAirFreshener(item)) fresheners.push(item);
      else regular.push(item);
    }
    return [...regular, ...fresheners];
  }, [
    perfumes,
    shuffledPerfumes,
    totalActiveFilters,
    selectedCategories,
    selectedBrands,
    selectedSeries,
    selectedGenders,
    selectedNotes,
    selectedVolumes,
    selectedLongevities,
    selectedFormat,
    isPriceFilterActive,
    effectiveMinPrice,
    effectiveMaxPrice,
    language,
    sortBy,
  ]);

  const visiblePerfumes = filteredPerfumes.slice(0, visibleLimit);
  const remainingCount = Math.max(0, filteredPerfumes.length - visibleLimit);
  const progressPercent =
    filteredPerfumes.length > 0
      ? Math.min(
          100,
          Math.round((visiblePerfumes.length / filteredPerfumes.length) * 100),
        )
      : 0;

  const loadMoreItems = useCallback(() => {
    if (isLoadingMore || visibleLimit >= filteredPerfumes.length) return;
    setVisibleLimit((prev) =>
      Math.min(prev + PAGE_SIZE, filteredPerfumes.length),
    );
  }, [isLoadingMore, visibleLimit, filteredPerfumes.length]);

  useEffect(() => {
    if (!sentinelRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0].isIntersecting &&
          !isLoadingMore &&
          visibleLimit < filteredPerfumes.length
        ) {
          loadMoreItems();
        }
      },
      { rootMargin: "1200px 0px" },
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [isLoadingMore, visibleLimit, filteredPerfumes.length, loadMoreItems]);

  const handleAddToCart = async (perfume, e) => {
    e.stopPropagation();
    const defaultOpt = getDefaultPerfumeVolumeOption(perfume);
    const isSample = defaultOpt.isSecondLargest && defaultOpt.isSample;
    const volKey = isSample ? defaultOpt.key : null;
    const currentlyInCart = isInCart(
      perfume,
      isSample ? defaultOpt.key : "full",
    );
    try {
      await toggleCart(perfume, {
        volKey,
        isSample,
        quantity: 1,
        language,
      });
      if (!currentlyInCart) {
        setAddedIds((prev) => ({ ...prev, [perfume.id]: true }));
        setTimeout(() => {
          setAddedIds((prev) => ({ ...prev, [perfume.id]: false }));
        }, 1800);
      }
    } catch (err) {
      console.warn("Cart toggle error:", err);
    }
  };

  return (
    <div className="container warda-shop-page">
      <div className="warda-shop-header">
        {(() => {
          const activeCatLabels = selectedCategories
            .map((c) => getLocalizedCategory(c, language))
            .filter(Boolean);
          const subheadingText =
            activeCatLabels.length > 0
              ? `${activeCatLabels.join(", ")} — ${filteredPerfumes.length} ${t("featured.fragrancesCount")}`
              : totalActiveFilters > 0
                ? `${t("featured.subheading")} (${filteredPerfumes.length} ${t("featured.fragrancesCount")})`
                : t("featured.subheading");
          return (
            <>
              <h1 className="warda-shop-title">
                {t("featured.heading")}
                {activeCatLabels.length > 0 && (
                  <span
                    style={{
                      display: "block",
                      marginTop: "0.35rem",
                      color: "var(--first-color, #d4af37)",
                      fontSize: "0.8em",
                    }}
                  >
                    {activeCatLabels.join(", ")}
                  </span>
                )}
              </h1>
              <p className="warda-shop-subtitle">{subheadingText}</p>
            </>
          );
        })()}

        {/* MULTI-FILTER TOOLBAR */}
        <div className="warda-filter-toolbar">
          <div className="warda-filter-bar-top">
            <div className="warda-filter-bar-left">
              <button
                type="button"
                className="warda-toggle-filters-btn"
                onClick={() => setIsFilterPanelOpen((prev) => !prev)}
                aria-expanded={isFilterPanelOpen}
              >
                <span>⚙ {t("featured.filters")}</span>
                {totalActiveFilters > 0 && (
                  <span className="warda-filter-count-badge">
                    {totalActiveFilters}
                  </span>
                )}
                <span>{isFilterPanelOpen ? "▲" : "▼"}</span>
              </button>

              {totalActiveFilters > 0 && (
                <button
                  type="button"
                  className="warda-reset-filters-btn"
                  onClick={resetAllFilters}
                  title={t("featured.clearFilters")}
                >
                  ✕ {t("featured.clearFilters")}
                  <span
                    className="warda-filter-count-badge"
                    style={{ marginLeft: "4px" }}
                  >
                    {totalActiveFilters}
                  </span>
                </button>
              )}
            </div>

            <div className="warda-filter-bar-right">
              <div className="warda-sort-container">
                <select
                  className="warda-sort-select"
                  value={sortBy}
                  onChange={(e) => {
                    setVisibleLimit(PAGE_SIZE);
                    setSortBy(e.target.value);
                  }}
                  aria-label={t("featured.sort")}
                >
                  <option value="popular">{t("featured.sortPopular")}</option>
                  <option value="price-asc">
                    {t("featured.sortPriceAsc")}
                  </option>
                  <option value="price-desc">
                    {t("featured.sortPriceDesc")}
                  </option>
                </select>
              </div>
            </div>
          </div>

          {isPriv && !loading && perfumes.length > 0 && (
            <div className="warda-catalog-progress-bar" style={{ marginTop: "0.85rem", marginBottom: "0.85rem" }}>
              <div className="warda-progress-meta">
                <span className="warda-catalog-count-text">
                  {`${t("featured.showing")} ${filteredPerfumes.length} / ${perfumes.length} ${t("featured.fragrancesCount")}`}
                </span>
              </div>
            </div>
          )}

          {/* ACTIVE FILTER CHIPS ROW */}
          {totalActiveFilters > 0 && (
            <div className="warda-active-chips">
              {selectedFormat !== "all" && (
                <span className="warda-chip">
                  {selectedFormat === "sets"
                    ? `🎁 ${t("featured.activePillSets")}`
                    : `🧴 ${t("featured.activePillBottles")}`}
                  <button
                    type="button"
                    className="warda-chip-remove"
                    onClick={() => setSelectedFormat("all")}
                  >
                    ×
                  </button>
                </span>
              )}

              {selectedLongevities.map((l) => {
                const name = getLocalizedLongevity(l, language);
                return (
                  <span key={`chip-long-${l}`} className="warda-chip">
                    ⏳ {name}
                    <button
                      type="button"
                      className="warda-chip-remove"
                      onClick={() => toggleLongevity(l)}
                    >
                      ×
                    </button>
                  </span>
                );
              })}

              {selectedVolumes.map((v) => {
                const name = getLocalizedVolumeOption(v, language);
                return (
                  <span key={`chip-vol-${v}`} className="warda-chip">
                    🧴 {name}
                    <button
                      type="button"
                      className="warda-chip-remove"
                      onClick={() => toggleVolume(v)}
                    >
                      ×
                    </button>
                  </span>
                );
              })}

              {selectedCategories.map((c) => {
                const name = getLocalizedCategory(c, language);
                return (
                  <span key={`chip-cat-${c}`} className="warda-chip">
                    {name}
                    <button
                      type="button"
                      className="warda-chip-remove"
                      onClick={() => toggleCategory(c)}
                    >
                      ×
                    </button>
                  </span>
                );
              })}

              {selectedBrands.map((b) => (
                <span key={`chip-b-${b}`} className="warda-chip">
                  {b}
                  <button
                    type="button"
                    className="warda-chip-remove"
                    onClick={() => toggleBrand(b)}
                  >
                    ×
                  </button>
                </span>
              ))}

              {selectedSeries.map((s) => (
                <span key={`chip-s-${s}`} className="warda-chip">
                  {s}
                  <button
                    type="button"
                    className="warda-chip-remove"
                    onClick={() => toggleSeries(s)}
                  >
                    ×
                  </button>
                </span>
              ))}

              {selectedGenders.map((g) => {
                const gName = getLocalizedGender(g, language);
                return (
                  <span key={`chip-g-${g}`} className="warda-chip">
                    {gName}
                    <button
                      type="button"
                      className="warda-chip-remove"
                      onClick={() => toggleGender(g)}
                    >
                      ×
                    </button>
                  </span>
                );
              })}

              {selectedNotes.map((n) => {
                const nName = getLocalizedNote(n, language);
                return (
                  <span key={`chip-n-${n}`} className="warda-chip">
                    {nName}
                    <button
                      type="button"
                      className="warda-chip-remove"
                      onClick={() => toggleNote(n)}
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          {/* EXPANDABLE MULTI-SELECT PANEL */}
          {isFilterPanelOpen && (
            <div className="warda-filters-expanded">
              {/* Release Format (Sets / Bottles) section */}
              <div>
                <div className="warda-filter-section-header">
                  <div className="warda-filter-section-title">
                    🎁 {t("featured.format")}
                  </div>
                  {selectedFormat !== "all" && (
                    <button
                      type="button"
                      className="warda-filter-section-clear-btn"
                      onClick={() => {
                        setVisibleLimit(PAGE_SIZE);
                        setSelectedFormat("all");
                      }}
                      title={t("featured.clear")}
                    >
                      ✕ {t("featured.clear")}
                    </button>
                  )}
                </div>
                <div className="warda-pills-wrap">
                  {FORMAT_OPTIONS.map((fmt) => {
                    const isActive = selectedFormat === fmt.id;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        className={`warda-filter-pill ${isActive ? "active" : ""}`}
                        onClick={() => toggleFormat(fmt.id)}
                      >
                        {isActive && "✓ "}
                        {getLocalizedFormat(fmt.id, language)}
                        {fmt.id === "sets" &&
                          setsCount > 0 &&
                          ` (${setsCount})`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Fragrance Longevity section */}
              <div>
                <div className="warda-filter-section-header">
                  <div className="warda-filter-section-title">
                    ⏳ {t("featured.longevity")}
                  </div>
                  {selectedLongevities.length > 0 && (
                    <button
                      type="button"
                      className="warda-filter-section-clear-btn"
                      onClick={() => {
                        setVisibleLimit(PAGE_SIZE);
                        setSelectedLongevities([]);
                      }}
                      title={t("featured.clear")}
                    >
                      ✕ {t("featured.clear")}
                    </button>
                  )}
                </div>
                <div className="warda-pills-wrap">
                  {LONGEVITY_OPTIONS.map((opt) => {
                    const isActive = selectedLongevities.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`warda-filter-pill ${isActive ? "active" : ""}`}
                        onClick={() => toggleLongevity(opt.id)}
                      >
                        {isActive && "✓ "}
                        {getLocalizedLongevity(opt.id, language)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bottle Volume section */}
              <div>
                <div className="warda-filter-section-header">
                  <div className="warda-filter-section-title">
                    🧴 {t("featured.volume")}
                  </div>
                  {selectedVolumes.length > 0 && (
                    <button
                      type="button"
                      className="warda-filter-section-clear-btn"
                      onClick={() => {
                        setVisibleLimit(PAGE_SIZE);
                        setSelectedVolumes([]);
                      }}
                      title={t("featured.clear")}
                    >
                      ✕ {t("featured.clear")}
                    </button>
                  )}
                </div>
                <div className="warda-pills-wrap">
                  {VOLUME_OPTIONS.map((opt) => {
                    const isActive = selectedVolumes.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`warda-filter-pill ${isActive ? "active" : ""}`}
                        onClick={() => toggleVolume(opt.id)}
                      >
                        {isActive && "✓ "}
                        {getLocalizedVolumeOption(opt.id, language)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Category section */}
              <div>
                <div className="warda-filter-section-header">
                  <div className="warda-filter-section-title">
                    🏷️ {t("featured.category")}
                  </div>
                  {selectedCategories.length > 0 && (
                    <button
                      type="button"
                      className="warda-filter-section-clear-btn"
                      onClick={() => {
                        setVisibleLimit(PAGE_SIZE);
                        setSelectedCategories([]);
                      }}
                      title={t("featured.clear")}
                    >
                      ✕ {t("featured.clear")}
                    </button>
                  )}
                </div>
                <div className="warda-pills-wrap">
                  {availableCategories.map((cat) => {
                    const isActive =
                      selectedCategories.includes(cat.id.toLowerCase()) ||
                      selectedCategories.includes(
                        (cat.slug || "").toLowerCase(),
                      );
                    const catName = getLocalizedCategory(cat, language);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        className={`warda-filter-pill ${isActive ? "active" : ""}`}
                        onClick={() => toggleCategory(cat.slug || cat.id)}
                      >
                        {isActive && "✓ "}
                        {catName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Gender section */}
              <div>
                <div className="warda-filter-section-header">
                  <div className="warda-filter-section-title">
                    👥 {t("featured.gender")}
                  </div>
                  {selectedGenders.length > 0 && (
                    <button
                      type="button"
                      className="warda-filter-section-clear-btn"
                      onClick={() => {
                        setVisibleLimit(PAGE_SIZE);
                        setSelectedGenders([]);
                      }}
                      title={t("featured.clear")}
                    >
                      ✕ {t("featured.clear")}
                    </button>
                  )}
                </div>
                <div className="warda-pills-wrap">
                  {GENDER_OPTIONS.map((g) => {
                    const isActive = selectedGenders.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        className={`warda-filter-pill ${isActive ? "active" : ""}`}
                        onClick={() => toggleGender(g.id)}
                      >
                        {isActive && "✓ "}
                        {getLocalizedGender(g.id, language)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Brands section */}
              <div>
                <div className="warda-filter-section-header">
                  <div className="warda-filter-section-title">
                    💎 {t("featured.brand")}
                  </div>
                  {selectedBrands.length > 0 && (
                    <button
                      type="button"
                      className="warda-filter-section-clear-btn"
                      onClick={() => {
                        setVisibleLimit(PAGE_SIZE);
                        setSelectedBrands([]);
                      }}
                      title={t("featured.clear")}
                    >
                      ✕ {t("featured.clear")}
                    </button>
                  )}
                </div>
                <div className="warda-pills-wrap">
                  {availableBrands.map((brand) => {
                    const isActive = selectedBrands.includes(brand);
                    return (
                      <button
                        key={brand}
                        type="button"
                        className={`warda-filter-pill ${isActive ? "active" : ""}`}
                        onClick={() => toggleBrand(brand)}
                      >
                        {isActive && "✓ "}
                        {brand}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Series / Collections section */}
              {availableSeries.length > 0 && (
                <div className="warda-filter-section">
                  <div className="warda-filter-section-header">
                    <div className="warda-filter-section-title">
                      ✨ {language === "ru" ? "Серия / Коллекция" : "Series / Collection"}
                    </div>
                    {selectedSeries.length > 0 && (
                      <button
                        type="button"
                        className="warda-filter-section-clear-btn"
                        onClick={() => {
                          setVisibleLimit(PAGE_SIZE);
                          setSelectedSeries([]);
                        }}
                        title={t("featured.clear")}
                      >
                        ✕ {t("featured.clear")}
                      </button>
                    )}
                  </div>
                  <div className="warda-pills-wrap">
                    {availableSeries.map((series) => {
                      const isActive = selectedSeries.includes(series);
                      return (
                        <button
                          key={series}
                          type="button"
                          className={`warda-filter-pill ${isActive ? "active" : ""}`}
                          onClick={() => toggleSeries(series)}
                        >
                          {isActive && "✓ "}
                          {series}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Notes section */}
              <div className="warda-filter-notes-section">
                <div className="warda-filter-section-header">
                  <div className="warda-filter-section-title">
                    🌿 {t("featured.notes")}
                  </div>
                  {selectedNotes.length > 0 && (
                    <button
                      type="button"
                      className="warda-filter-section-clear-btn"
                      onClick={() => {
                        setVisibleLimit(PAGE_SIZE);
                        setSelectedNotes([]);
                      }}
                      title={t("featured.clear")}
                    >
                      ✕ {t("featured.clear")}
                    </button>
                  )}
                </div>

                <div className="warda-pills-wrap">
                  {availableNotes.map((note) => {
                    const isActive = selectedNotes.includes(note.id);
                    return (
                      <button
                        key={note.id}
                        type="button"
                        className={`warda-filter-pill ${isActive ? "active" : ""}`}
                        onClick={() => toggleNote(note.id)}
                      >
                        {isActive && "✓ "}
                        {getLocalizedNote(note.id, language) !== note.id
                          ? getLocalizedNote(note.id, language)
                          : (language === "ru" ? note.nameRu : note.nameEn) || note.id}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* PRICE RANGE SLIDER SECTION */}
              <div className="warda-filter-price-section">
                <div className="warda-filter-section-header">
                  <div className="warda-filter-section-title">
                    💎 {t("featured.priceRange")}
                  </div>
                  {isPriceFilterActive && (
                    <button
                      type="button"
                      className="warda-filter-section-clear-btn"
                      onClick={() => {
                        setPriceMin(null);
                        setPriceMax(null);
                      }}
                    >
                      ✕ {t("featured.resetSection")}
                    </button>
                  )}
                </div>

                <div className="warda-price-range-values">
                  <span className="warda-price-range-badge">
                    {formatPrice(effectiveMinPrice)}
                  </span>
                  <span className="warda-price-range-sep">—</span>
                  <span className="warda-price-range-badge">
                    {formatPrice(effectiveMaxPrice)}
                  </span>
                </div>

                {(() => {
                  const span = Math.max(1, priceBounds.max - priceBounds.min);
                  const minPct = ((effectiveMinPrice - priceBounds.min) / span) * 100;
                  const maxPct = ((effectiveMaxPrice - priceBounds.min) / span) * 100;
                  return (
                    <div
                      className="warda-price-slider"
                      style={{
                        "--min-pct": `${minPct}%`,
                        "--max-pct": `${maxPct}%`,
                      }}
                    >
                      <div className="warda-price-slider__track">
                        <div className="warda-price-slider__range" />
                      </div>
                      <input
                        type="range"
                        min={priceBounds.min}
                        max={priceBounds.max}
                        step={1}
                        value={effectiveMinPrice}
                        aria-label={`${t("featured.priceRange")} (min)`}
                        className="warda-price-slider__input warda-price-slider__input--min"
                        onChange={(e) => {
                          const next = Math.min(Number(e.target.value), effectiveMaxPrice);
                          setVisibleLimit(PAGE_SIZE);
                          setPriceMin(next <= priceBounds.min ? null : next);
                        }}
                      />
                      <input
                        type="range"
                        min={priceBounds.min}
                        max={priceBounds.max}
                        step={1}
                        value={effectiveMaxPrice}
                        aria-label={`${t("featured.priceRange")} (max)`}
                        className="warda-price-slider__input warda-price-slider__input--max"
                        onChange={(e) => {
                          const next = Math.max(Number(e.target.value), effectiveMinPrice);
                          setVisibleLimit(PAGE_SIZE);
                          setPriceMax(next >= priceBounds.max ? null : next);
                        }}
                      />
                    </div>
                  );
                })()}
              </div>

              {/* CLEAR ALL EXPANDED FOOTER */}
              <div className="warda-filters-expanded-footer">
                <button
                  type="button"
                  className="warda-clear-all-expanded-btn"
                  onClick={resetAllFilters}
                  disabled={totalActiveFilters === 0}
                  title={t("featured.clearFilters")}
                >
                  ✕ {t("featured.clearFilters")}
                  {totalActiveFilters > 0 && ` (${totalActiveFilters})`}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="warda-shop-loader">
          <div className="app-route-loader__spinner" />
          <p>{t("featured.loading")}</p>
        </div>
      ) : filteredPerfumes.length === 0 ? (
        <div className="warda-shop-empty">
          <p>{t("featured.noMatch")}</p>
          <button
            type="button"
            className="warda-load-more-btn"
            onClick={resetAllFilters}
            style={{ marginTop: "1.5rem" }}
          >
            {t("featured.resetFilters")}
          </button>
        </div>
      ) : (
        <>
          {/* PERFUME GRID - ALWAYS 4 ITEMS PER ROW ON DESKTOP */}
          <div className="warda-shop-grid">
            {visiblePerfumes.map((perfume, idx) => {
              const isAdded = Boolean(addedIds[perfume.id]);
              const defaultOpt = getDefaultPerfumeVolumeOption(perfume);
              const isSample =
                defaultOpt.isSecondLargest && defaultOpt.isSample;
              const productUrl = defaultOpt.isSecondLargest
                ? isSample
                  ? `${getPerfumeUrl(perfume)}?sample=${defaultOpt.key}`
                  : `${getPerfumeUrl(perfume)}?size=${defaultOpt.key}`
                : getPerfumeUrl(perfume);
              const displayPrice = getDefaultCatalogPrice(perfume, language);
              const displayVolume = defaultOpt.isSecondLargest
                ? formatVolume(defaultOpt.ml || defaultOpt.labelEn, language)
                : formatVolume(
                    perfume.volume ? perfume.volume.split("/")[0].trim() : "",
                    language,
                  );
              return (
                <OrnateCard
                  key={perfume.id}
                  className="warda-perfume-card"
                  onMouseEnter={() => {
                    if (perfume?.isLight) getPerfumeDetailsById(perfume.id).catch(() => {});
                  }}
                  onPointerDown={() => {
                    if (perfume?.isLight) getPerfumeDetailsById(perfume.id).catch(() => {});
                  }}
                  onClick={() => {
                    const scrollKey = `warda_scroll_${window.location.pathname}${window.location.search}`;
                    sessionStorage.setItem(scrollKey, String(window.scrollY));
                    navigate(productUrl);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const scrollKey = `warda_scroll_${window.location.pathname}${window.location.search}`;
                      sessionStorage.setItem(scrollKey, String(window.scrollY));
                      navigate(productUrl);
                    }
                  }}
                >
                  <FavoriteButton
                    perfume={{ ...perfume, price: displayPrice, link: productUrl }}
                    className="warda-fav-btn--card"
                  />
                  <PerfumeCardMedia
                    src={perfume.image}
                    alt={perfume.name}
                    loading={idx < 8 ? "eager" : "lazy"}
                    onMissingImage={() =>
                      setPerfumes((prev) =>
                        prev.filter(
                          (item) => String(item.id) !== String(perfume.id),
                        ),
                      )
                    }
                  >
                    <span className="warda-perfume-card__aura" />
                    <span className="warda-perfume-card__sheen" />
                  </PerfumeCardMedia>

                  <div className="warda-perfume-card__info">
                    <h3
                      className="warda-perfume-card__title"
                      title={perfume.name}
                    >
                      {perfume.name}
                    </h3>
                    <p className="warda-perfume-card__notes">
                      {perfume.brand || "Al-Warda"}
                      {displayVolume && (
                        <span
                          style={{
                            marginLeft: "0.4rem",
                            opacity: 0.75,
                            fontSize: "0.8rem",
                          }}
                        >
                          · {displayVolume}
                        </span>
                      )}
                    </p>
                    <div className="warda-perfume-card__price">
                      <CouponPrice price={displayPrice} />
                      <QogitaPriceBadge perfume={perfume} variant="card" />
                    </div>
                  </div>

                  <div className="warda-perfume-card__action">
                    {(() => {
                      const inCart = isInCart(
                        perfume,
                        isSample ? defaultOpt.key : "full",
                      );
                      return (
                        <button
                          type="button"
                          className={`warda-btn warda-btn--card ${inCart ? "warda-btn--in-cart" : isAdded ? "warda-btn--added" : ""}`}
                          onClick={(e) => handleAddToCart(perfume, e)}
                          aria-label={
                            inCart
                              ? t("featured.remove")
                              : `Add ${perfume.name} to cart`
                          }
                          title={inCart ? t("featured.remove") : undefined}
                        >
                          {inCart ? (
                            <>
                              <span className="warda-btn__text-normal">
                                {t("featured.inBag")}
                              </span>
                              <span className="warda-btn__text-hover">
                                {t("featured.remove")}
                              </span>
                            </>
                          ) : isAdded ? (
                            t("featured.added")
                          ) : (
                            t("featured.addToCart")
                          )}
                        </button>
                      );
                    })()}
                  </div>
                </OrnateCard>
              );
            })}
          </div>

          {/* CONTINUATION INDICATOR / LOAD MORE / SKELETON */}
          <div ref={sentinelRef} className="warda-continuation-wrap">
            {remainingCount > 0 ? (
              <>
                <button
                  type="button"
                  className="warda-load-more-btn"
                  onClick={loadMoreItems}
                  disabled={isLoadingMore}
                >
                  {isLoadingMore
                    ? t("featured.loadingNext")
                    : `✦ ${t("featured.loadMore")} (${Math.min(PAGE_SIZE, remainingCount)} / ${remainingCount}) ✦`}
                </button>
              </>
            ) : (
              <div className="warda-catalog-ended">
                ✦ {t("featured.allViewed")} {filteredPerfumes.length}{" "}
                {t("featured.fragrancesCount")} ✦
              </div>
            )}
          </div>
        </>
      )}
      <button
        type="button"
        className={`warda-catalog-scroll-top${showScrollTop ? " is-visible" : ""}`}
        onClick={scrollToCatalogTop}
        aria-label={t("nav.catalog")}
        title="↑"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 19V5" />
          <path d="M5 12l7-7 7 7" />
        </svg>
      </button>
    </div>
  );
}
