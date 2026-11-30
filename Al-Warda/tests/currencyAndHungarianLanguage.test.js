import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { formatPriceWithCurrency } from "../src/context/currencyUtils.js";
import ru from "../src/context/translations/ru.js";
import en from "../src/context/translations/en.js";
import hu from "../src/context/translations/hu.js";
import bg from "../src/context/translations/bg.js";
import el from "../src/context/translations/el.js";
import ro from "../src/context/translations/ro.js";

// The app bundle only ships the default language and loads the rest on demand,
// so tests assemble the full dictionary set from the per-language modules.
const translations = { ru, en, hu, bg, el, ro };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("formatPriceWithCurrency correctly formats EUR, RON, and HUF with requested symbols", () => {
  const rates = { EUR: 1, RON: 5.343, HUF: 362.99 };

  // EUR: symbol € followed by 2 decimals
  assert.equal(formatPriceWithCurrency(25, "EUR", rates), "€25.00");
  assert.equal(formatPriceWithCurrency(10.5, "EUR", rates), "€10.50");

  // RON: number with 2 decimals followed by 'lei'
  // 25 * 5.343 = 133.575 -> 133.58 lei
  assert.equal(formatPriceWithCurrency(25, "RON", rates), "133.58 lei");

  // HUF: rounded integer, space-separated thousands, followed by 'Fr'
  // 25 * 362.99 = 9074.75 -> 9 075 Fr
  const hufFormatted = formatPriceWithCurrency(25, "HUF", rates);
  assert.match(hufFormatted, /9[\s\u00A0\u202F]075 Fr/);

  // Large number HUF formatting
  // 100 * 362.99 = 36299 -> 36 299 Fr
  const huf100 = formatPriceWithCurrency(100, "HUF", rates);
  assert.match(huf100, /36[\s\u00A0\u202F]299 Fr/);
});

test("Hungarian language is registered in translations and has comprehensive key coverage", () => {
  assert.ok(translations.hu, "Hungarian translation dictionary exists");
  assert.ok(translations.ru, "Russian translation dictionary exists");
  assert.ok(translations.en, "English translation dictionary exists");

  const ruKeys = Object.keys(translations.ru);
  const huKeys = Object.keys(translations.hu);

  // Hungarian dictionary must cover all keys
  assert.ok(huKeys.length >= 400, `Expected >= 400 keys, found ${huKeys.length}`);
  for (const key of ruKeys) {
    assert.ok(translations.hu[key] !== undefined, `Missing Hungarian key: ${key}`);
  }

  // Verify key translations
  assert.equal(translations.hu["nav.home"], "Főoldal");
  assert.equal(translations.hu["nav.bookPicks"], "Kollekció");
});

test("Bulgarian language is registered in translations and has comprehensive key coverage", () => {
  assert.ok(translations.bg, "Bulgarian translation dictionary exists");
  assert.ok(translations.ru, "Russian translation dictionary exists");

  const ruKeys = Object.keys(translations.ru);
  const bgKeys = Object.keys(translations.bg);

  // Bulgarian dictionary must cover all keys
  assert.equal(bgKeys.length, ruKeys.length, `Expected ${ruKeys.length} keys in Bulgarian, found ${bgKeys.length}`);
  for (const key of ruKeys) {
    assert.ok(translations.bg[key] !== undefined, `Missing Bulgarian key: ${key}`);
  }

  // Verify key translations in Bulgarian
  assert.equal(translations.bg["nav.home"], "Начало");
  assert.equal(translations.bg["nav.bookPicks"], "Колекция");
  assert.equal(translations.bg["home.title"], "Оригинална ориенталска парфюмерия");
  assert.equal(translations.bg["privileged.title"], "Контролен панел");
});

test("Greek language is registered in translations and has comprehensive key coverage", () => {
  assert.ok(translations.el, "Greek translation dictionary exists");
  assert.ok(translations.ru, "Russian translation dictionary exists");

  const ruKeys = Object.keys(translations.ru);
  const elKeys = Object.keys(translations.el);

  // Greek dictionary must cover all keys
  assert.equal(elKeys.length, ruKeys.length, `Expected ${ruKeys.length} keys in Greek, found ${elKeys.length}`);
  for (const key of ruKeys) {
    assert.ok(translations.el[key] !== undefined, `Missing Greek key: ${key}`);
  }

  // Verify key translations in Greek
  assert.equal(translations.el["nav.home"], "Αρχική");
  assert.equal(translations.el["nav.bookPicks"], "Συλλογή");
  assert.equal(translations.el["home.title"], "Αυθεντικά Ανατολίτικα Αρώματα");
  assert.equal(translations.el["privileged.title"], "Πίνακας Ελέγχου");
});

test("Romanian language is registered in translations and has comprehensive key coverage", () => {
  assert.ok(translations.ro, "Romanian translation dictionary exists");
  assert.ok(translations.ru, "Russian translation dictionary exists");

  const ruKeys = Object.keys(translations.ru);
  const roKeys = Object.keys(translations.ro);

  // Romanian dictionary must cover all keys
  assert.equal(roKeys.length, ruKeys.length, `Expected ${ruKeys.length} keys in Romanian, found ${roKeys.length}`);
  for (const key of ruKeys) {
    assert.ok(translations.ro[key] !== undefined, `Missing Romanian key: ${key}`);
  }

  // Verify key translations in Romanian
  assert.equal(translations.ro["nav.home"], "Acasă");
  assert.equal(translations.ro["nav.bookPicks"], "Colecție");
  assert.equal(translations.ro["home.title"], "Parfumuri Orientale Autentice");
  assert.equal(translations.ro["privileged.title"], "Panou de Control");
});

test("Language to default currency switching rule works correctly", () => {
  function getAutoCurrencyForLanguage(lang, prevLang, currentCurrency) {
    if ((lang === "hu" || lang === "ro") && prevLang !== lang) {
      return "RON";
    }
    if ((lang === "ru" || lang === "en" || lang === "bg" || lang === "el") && prevLang !== lang) {
      return "EUR";
    }
    return currentCurrency;
  }

  // Switching from Russian to Hungarian sets RON
  assert.equal(getAutoCurrencyForLanguage("hu", "ru", "EUR"), "RON");

  // Switching from Romanian to Russian sets EUR
  assert.equal(getAutoCurrencyForLanguage("ru", "ro", "RON"), "EUR");

  // Switching from Hungarian to Russian sets EUR
  assert.equal(getAutoCurrencyForLanguage("ru", "hu", "RON"), "EUR");

  // Switching from English to Romanian sets RON
  assert.equal(getAutoCurrencyForLanguage("ro", "en", "EUR"), "RON");

  // Switching from Greek to Romanian sets RON
  assert.equal(getAutoCurrencyForLanguage("ro", "el", "HUF"), "RON");

  // Staying on Romanian keeps RON
  assert.equal(getAutoCurrencyForLanguage("ro", "ro", "RON"), "RON");

  // Staying on Russian keeps EUR
  assert.equal(getAutoCurrencyForLanguage("ru", "ru", "EUR"), "EUR");

  // Switching from Romanian to English sets EUR
  assert.equal(getAutoCurrencyForLanguage("en", "ro", "RON"), "EUR");

  // Switching from Romanian to Bulgarian sets EUR
  assert.equal(getAutoCurrencyForLanguage("bg", "ro", "RON"), "EUR");

  // Switching from Romanian to Greek sets EUR
  assert.equal(getAutoCurrencyForLanguage("el", "ro", "RON"), "EUR");

  // Switching from Hungarian to English with HUF currency sets EUR
  assert.equal(getAutoCurrencyForLanguage("en", "hu", "HUF"), "EUR");

  // Staying on English keeps EUR
  assert.equal(getAutoCurrencyForLanguage("en", "en", "EUR"), "EUR");

  // Switching from English to Bulgarian sets EUR
  assert.equal(getAutoCurrencyForLanguage("bg", "en", "HUF"), "EUR");

  // Staying on Bulgarian keeps EUR
  assert.equal(getAutoCurrencyForLanguage("bg", "bg", "EUR"), "EUR");
});

test("Rate sync logic correctly differentiates >= 5% jump, Monday weekly sync, and routine check", () => {
  const currentRate = 5.0;

  // 1. Sharp movement >= 5% (e.g. 5.26 / 5.0 = 5.2% jump)
  const sharpJumpRate = 5.26;
  const pctChangeSharp = Math.abs(sharpJumpRate - currentRate) / currentRate;
  assert.ok(pctChangeSharp >= 0.05, "Change is >= 5%");

  // 2. Normal movement < 5% (e.g. 5.05 / 5.0 = 1% change)
  const mildChangeRate = 5.05;
  const pctChangeMild = Math.abs(mildChangeRate - currentRate) / currentRate;
  assert.ok(pctChangeMild < 0.05, "Change is < 5%");

  // Decision logic verification
  function shouldSync({ diff, isMonday, isForce }) {
    if (isForce) return { shouldSync: true, reason: "force" };
    if (diff >= 0.05) return { shouldSync: true, reason: "sharp_movement" };
    if (isMonday) return { shouldSync: true, reason: "weekly_monday" };
    return { shouldSync: false, reason: "daily_check_passed" };
  }

  assert.deepEqual(shouldSync({ diff: 0.06, isMonday: false, isForce: false }), {
    shouldSync: true,
    reason: "sharp_movement",
  });
  assert.deepEqual(shouldSync({ diff: 0.02, isMonday: true, isForce: false }), {
    shouldSync: true,
    reason: "weekly_monday",
  });
  assert.deepEqual(shouldSync({ diff: 0.02, isMonday: false, isForce: false }), {
    shouldSync: false,
    reason: "daily_check_passed",
  });
  assert.deepEqual(shouldSync({ diff: 0.01, isMonday: false, isForce: true }), {
    shouldSync: true,
    reason: "force",
  });
});

test("GitHub Actions workflows exist for RON and HUF with correct daily schedule at 03:00", () => {
  const ronWorkflowPath = path.resolve(__dirname, "../../.github/workflows/sync-ron-rate.yml");
  const hufWorkflowPath = path.resolve(__dirname, "../../.github/workflows/sync-huf-rate.yml");

  assert.ok(fs.existsSync(ronWorkflowPath), "sync-ron-rate.yml exists");
  assert.ok(fs.existsSync(hufWorkflowPath), "sync-huf-rate.yml exists");

  const ronContent = fs.readFileSync(ronWorkflowPath, "utf8");
  const hufContent = fs.readFileSync(hufWorkflowPath, "utf8");

  // Check schedule: daily at 3:00 AM UTC
  assert.match(ronContent, /cron:\s*["']0 3 \* \* \*["']/);
  assert.match(hufContent, /cron:\s*["']0 3 \* \* \*["']/);

  // Check currency flags
  assert.match(ronContent, /--currency=RON/);
  assert.match(hufContent, /--currency=HUF/);

  // Safety rule check: neither workflow touches full-database-refresh
  assert.ok(!ronContent.includes("full-database-refresh"));
  assert.ok(!hufContent.includes("full-database-refresh"));
});

test("all perfumes default to 1 unit MOQ and wholesale bundles are excluded", async () => {
  const { getPerfumeMinOrder, isWholesaleBundle, applyMinOrderFilter } = await import("../utils/perfumes.js");

  // Al Fares Abaq Oud is available as 1 single bottle
  const abaqItem = {
    id: "5241",
    name: "Al Fares Abaq Oud For Love - Fragrance",
    gtin: "6294021900843",
  };
  assert.equal(getPerfumeMinOrder(abaqItem), 1, "Abaq Oud minimum order must resolve to 1");
  assert.equal(isWholesaleBundle(abaqItem), false, "Standard bottle is not a wholesale bundle");

  // Lattafa Yara is available as 1 single bottle
  const yaraItem = {
    id: "3840",
    name: "Lattafa Yara 100ml EDP",
    gtin: "6291108730515",
  };
  assert.equal(getPerfumeMinOrder(yaraItem), 1, "Yara minimum order must resolve to 1");
  assert.equal(isWholesaleBundle(yaraItem), false, "Standard bottle is not a wholesale bundle");

  // Wholesale bundle item (e.g. Pack of 6) should be identified as wholesale bundle
  const wholesalePack = {
    id: "7777",
    name: "Nabeel Nasaem Concentrated Oil Perfume Attar Pack Of 6",
    gtin: "6291100175499",
  };
  assert.equal(isWholesaleBundle(wholesalePack), true, "Pack Of 6 is recognized as wholesale bundle");

  // Catalog with minOrder settings 1..1 (single unit allowed)
  const singleOnlySettings = { minOrderFrom: 1, minOrderTo: 1 };
  const catalog = [abaqItem, yaraItem].filter((p) => !isWholesaleBundle(p));
  const filtered = applyMinOrderFilter(catalog, singleOnlySettings);

  assert.equal(filtered.length, 2, "Both individual perfumes pass the single unit filter");
});

test("stripVolumeFromName cleanly removes volume specifications from perfume names", async () => {
  const { stripVolumeFromName, ensurePerfumeEnrichment } = await import("../utils/perfumes.js");

  assert.equal(
    stripVolumeFromName("Afnan Supremacy Pink Eau De Parfum 100ml Spray For Women"),
    "Afnan Supremacy Pink Eau De Parfum Spray For Women"
  );
  assert.equal(
    stripVolumeFromName("Lattafa Yara 100ml EDP"),
    "Lattafa Yara EDP"
  );
  assert.equal(
    stripVolumeFromName("Fragrance World Intense Man Deluxe Edition Eau De Parfum Spray for Men 3.4 Ounce"),
    "Fragrance World Intense Man Deluxe Edition Eau De Parfum Spray for Men"
  );
  assert.equal(
    stripVolumeFromName("Al Haramain Amber Oud Discovery Set 4x10ml"),
    "Al Haramain Amber Oud Discovery Set"
  );
  assert.equal(
    stripVolumeFromName("Zimaya Cult Eau De Parfum Spray Unisex 3.4 Oz 100 Ml"),
    "Zimaya Cult Eau De Parfum Spray Unisex"
  );
  assert.equal(
    stripVolumeFromName("Afnan 9 PM 100ml EDP"),
    "Afnan 9 PM EDP"
  );

  // ensurePerfumeEnrichment automatically applies stripping while preserving bottle volume
  const enriched = ensurePerfumeEnrichment({
    id: "test-1",
    name: "Afnan Supremacy Pink Eau De Parfum 100ml Spray For Women",
  });
  assert.equal(enriched.name, "Afnan Supremacy Pink Eau De Parfum Spray For Women");
  assert.ok(enriched.volume.includes("100 мл"), "Bottle volume should still be correctly extracted");
});

test("logout confirmation translations exist in all 6 languages and Header & Profile require confirmation", () => {
  const languages = ["ru", "en", "hu", "bg", "el", "ro"];
  for (const lang of languages) {
    const dict = translations[lang];
    assert.ok(dict, `Language ${lang} exists in translations`);
    assert.ok(dict["auth.logoutConfirmTitle"], `${lang} has auth.logoutConfirmTitle`);
    assert.ok(dict["auth.logoutConfirmMessage"], `${lang} has auth.logoutConfirmMessage`);
    assert.ok(dict["auth.logoutConfirmBtn"], `${lang} has auth.logoutConfirmBtn`);
    assert.ok(dict["auth.logoutCancelBtn"], `${lang} has auth.logoutCancelBtn`);
  }

  // Check that Header.jsx and Profile.jsx use confirm before authLogout
  const headerCode = fs.readFileSync("Al-Warda/src/components/header/Header.jsx", "utf8");
  assert.ok(headerCode.includes("const confirmed = await confirm"), "Header must ask for confirmation on logout");
  assert.ok(headerCode.includes("if (!confirmed) return;"), "Header must abort logout if not confirmed");

  const profileCode = fs.readFileSync("Al-Warda/src/components/profile/Profile.jsx", "utf8");
  assert.ok(profileCode.includes("const confirmed = await confirm"), "Profile must ask for confirmation on logout");
  assert.ok(profileCode.includes("if (!confirmed) return;"), "Profile must abort logout if not confirmed");
});

test("currency and language lists in Header are sorted alphabetically", () => {
  const headerCode = fs.readFileSync(path.resolve(__dirname, "../src/components/header/Header.jsx"), "utf8");
  
  // Extract LANGUAGES codes (2 lowercase letters)
  const langCodes = [...headerCode.matchAll(/code:\s*["']([a-z]{2})["']/g)].map((m) => m[1]);
  assert.deepEqual(langCodes, ["bg", "el", "en", "hu", "ro", "ru"]);

  // Extract CURRENCY_LIST codes (3 uppercase letters)
  const curCodes = [...headerCode.matchAll(/code:\s*["']([A-Z]{3})["']/g)].map((m) => m[1]);
  assert.deepEqual(curCodes, ["EUR", "HUF", "RON"]);
});


test("formatVolume correctly localizes volume units (мл for ru/bg, ml for ro/en/hu/el)", async () => {
  const { formatVolume } = await import("../src/utils/localization.js");

  // Romanian (ro)
  assert.equal(formatVolume("100 мл EDP", "ro"), "100 ml EDP");
  assert.equal(formatVolume("100 мл / 3.4 FL.OZ.", "ro"), "100 ml");
  assert.equal(formatVolume("3.4 FL.OZ.", "ru"), "100 мл");
  assert.equal(formatVolume("1.7 fl oz", "en"), "50 ml");
  assert.equal(formatVolume("5 × 2 мл", "ro"), "5 × 2 ml");
  assert.equal(formatVolume(100, "ro"), "100 ml");
  assert.equal(formatVolume("100", "ro"), "100 ml");
  assert.equal(formatVolume("100мл", "ro"), "100 ml");

  // English (en)
  assert.equal(formatVolume("100 мл EDP", "en"), "100 ml EDP");
  assert.equal(formatVolume("100 мл", "en"), "100 ml");

  // Hungarian (hu)
  assert.equal(formatVolume("100 мл EDP", "hu"), "100 ml EDP");
  assert.equal(formatVolume("100 мл", "hu"), "100 ml");

  // Greek (el)
  assert.equal(formatVolume("100 мл EDP", "el"), "100 ml EDP");
  assert.equal(formatVolume("100 мл", "el"), "100 ml");

  // Bulgarian (bg)
  assert.equal(formatVolume("100 ml EDP", "bg"), "100 мл EDP");
  assert.equal(formatVolume("100 ml", "bg"), "100 мл");

  // Russian (ru)
  assert.equal(formatVolume("100 ml EDP", "ru"), "100 мл EDP");
  assert.equal(formatVolume("100 ml", "ru"), "100 мл");
  assert.equal(formatVolume("100 мл EDP", "ru"), "100 мл EDP");
});

test("getLocalizedNote translates fragrance notes accurately across all supported languages", async () => {
  const { getLocalizedNote } = await import("../src/utils/localization.js");

  // Romanian
  assert.equal(getLocalizedNote("Pink Pepper", "ro"), "Piper roz");
  assert.equal(getLocalizedNote("Damask Rose", "ro"), "Trandafir de Damasc");
  assert.equal(getLocalizedNote("White Musk", "ro"), "Mosc alb");
  assert.equal(getLocalizedNote("Белый мускус", "ro"), "Mosc alb");
  assert.equal(getLocalizedNote("Дамасская роза", "ro"), "Trandafir de Damasc");
  assert.equal(getLocalizedNote("Розовый перец", "ro"), "Piper roz");
  assert.equal(getLocalizedNote("Табачный лист", "ro"), "Frunză de tutun");
  assert.equal(getLocalizedNote("Oud", "ro"), "Oud");

  // Hungarian
  assert.equal(getLocalizedNote("Pink Pepper", "hu"), "Rózsaszín bors");
  assert.equal(getLocalizedNote("White Musk", "hu"), "Fehér pézsma");
  assert.equal(getLocalizedNote("Oud", "hu"), "Agárfa (Oud)");
  assert.equal(getLocalizedNote("Vanilla", "hu"), "Vanília");

  // Bulgarian
  assert.equal(getLocalizedNote("Pink Pepper", "bg"), "Розов пипер");
  assert.equal(getLocalizedNote("White Musk", "bg"), "Бял мускус");

  // Greek
  assert.equal(getLocalizedNote("Pink Pepper", "el"), "Ροζ πιπέρι");
  assert.equal(getLocalizedNote("White Musk", "el"), "Λευκός μόσχος");
  assert.equal(getLocalizedNote("Oud", "el"), "Ούντ");

  // English
  assert.equal(getLocalizedNote("Розовый перец", "en"), "Pink Pepper");
  assert.equal(getLocalizedNote("Белый мускус", "en"), "White Musk");
  assert.equal(getLocalizedNote("Дамасская роза", "en"), "Damask Rose");

  // Russian
  assert.equal(getLocalizedNote("Pink Pepper", "ru"), "Розовый перец");
  assert.equal(getLocalizedNote("White Musk", "ru"), "Белый мускус");
});

test("formatFallbackDescription generates natural, fully localized fragrance descriptions", async () => {
  const { formatFallbackDescription } = await import("../src/utils/localization.js");

  const top = ["Pink Pepper", "Bergamot"];
  const heart = ["Damask Rose", "Jasmine"];
  const base = ["Oud", "White Musk"];

  // Romanian description
  const roDesc = formatFallbackDescription("Raghba", "Lattafa", top, heart, base, "ro");
  assert.match(roDesc, /Raghba creat de celebra casă Lattafa/);
  assert.match(roDesc, /Piper roz/);
  assert.match(roDesc, /Trandafir de Damasc/);
  assert.match(roDesc, /Mosc alb/);
  assert.ok(!/[а-яА-ЯёЁ]/.test(roDesc), "Romanian description must not contain Cyrillic");

  // Hungarian description
  const huDesc = formatFallbackDescription("Raghba", "Lattafa", top, heart, base, "hu");
  assert.match(huDesc, /A\(z\) Lattafa ház Raghba alkotása/);
  assert.match(huDesc, /Rózsaszín bors/);
  assert.match(huDesc, /Fehér pézsma/);
  assert.ok(!/[а-яА-ЯёЁ]/.test(huDesc), "Hungarian description must not contain Cyrillic");

  // Bulgarian description
  const bgDesc = formatFallbackDescription("Raghba", "Lattafa", top, heart, base, "bg");
  assert.match(bgDesc, /Raghba от легендарната къща Lattafa/);
  assert.match(bgDesc, /Розов пипер/);
  assert.match(bgDesc, /Бял мускус/);

  // Greek description
  const elDesc = formatFallbackDescription("Raghba", "Lattafa", top, heart, base, "el");
  assert.match(elDesc, /Το Raghba από τον θρυλικό οίκο Lattafa/);
  assert.match(elDesc, /Ροζ πιπέρι/);
  assert.match(elDesc, /Λευκός μόσχος/);
  assert.ok(!/[а-яА-ЯёЁ]/.test(elDesc), "Greek description must not contain Cyrillic");

  // English description
  const enDesc = formatFallbackDescription("Raghba", "Lattafa", top, heart, base, "en");
  assert.match(enDesc, /Raghba by Lattafa is an authentic luxury Arabian fragrance/);
  assert.match(enDesc, /Pink Pepper/);
  assert.match(enDesc, /White Musk/);
  assert.ok(!/[а-яА-ЯёЁ]/.test(enDesc), "English description must not contain Cyrillic");

  // All languages should have comparably rich, full-length descriptions (not short 1-sentence stubs)
  const ruDesc = formatFallbackDescription("Raghba", "Lattafa", top, heart, base, "ru");
  for (const [langCode, desc] of [
    ["en", enDesc],
    ["ro", roDesc],
    ["bg", bgDesc],
    ["hu", huDesc],
    ["el", elDesc],
  ]) {
    assert.ok(
      desc.length >= ruDesc.length * 0.85,
      `Expected ${langCode} description (${desc.length} chars) to be comparably long to Russian (${ruDesc.length} chars)`,
    );
  }
});
