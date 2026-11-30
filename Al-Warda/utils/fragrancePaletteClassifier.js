/**
 * Intelligent olfactory palette classifier for Al-Warda fragrances.
 *
 * Classifies each fragrance into 1-3 of the 7 core palette categories based on
 * overall composition, pyramid balance (base > heart > top), character in
 * descriptions/titles, and official olfactory family — never from a single
 * incidental ingredient.
 */

export const PALETTE_CATEGORY_IDS = [
  "oud",
  "citrus-fresh",
  "gourmand",
  "floral",
  "fresh",
  "spicy",
  "fougere",
];

const CATEGORY_ALIASES = {
  oud: "oud",
  wood: "oud",
  "oud-smoke": "oud",
  citrus: "citrus-fresh",
  "citrus-fresh": "citrus-fresh",
  gourmand: "gourmand",
  floral: "floral",
  fresh: "fresh",
  aquatic: "fresh",
  spicy: "spicy",
  spices: "spicy",
  fougere: "fougere",
  "woody-fougere": "fougere",
};

export function normalizePaletteCategoryId(catKey) {
  const clean = String(catKey || "").trim().toLowerCase();
  return CATEGORY_ALIASES[clean] || clean;
}

const CATEGORY_DEFINITIONS = {
  oud: {
    notes: [
      { id: "oud", patterns: ["уд", "агар", "oud", "oudh", "agarwood"], weight: 1.5 },
      { id: "smoke", patterns: ["дым", "копчен", "костр", "пепел", "уголь", "smoke", "smoky", "campfire", "ash"], weight: 1.4 },
      { id: "incense", patterns: ["ладан", "олибанум", "мирра", "мирр", "incense", "frankincense", "olibanum", "myrrh"], weight: 1.3 },
      { id: "birch_tar", patterns: ["березовый деготь", "берёзовый дёготь", "деготь", "дёготь", "birch tar", "birch"], weight: 1.4 },
      { id: "leather", patterns: ["кож", "замш", "leather", "suede"], weight: 1.3 },
      { id: "resins", patterns: ["смол", "лабданум", "бензоин", "стиракс", "гваяк", "resin", "resinous", "labdanum", "benzoin", "styrax", "guaiac", "cade"], weight: 1.2 },
    ],
    characterPhrases: [
      "уд и дым", "удовый", "удовая", "дымный", "дымная", "смолистый", "кожаный",
      "oud & smoke", "oud and smoke", "smoky oud", "leathery", "resinous", "incense-laden",
    ],
    familyMatchers: ["уд и дым", "oud & smoke", "кожаные", "leather", "смолистые", "дымные", "удовые"],
    nameMatchers: ["oud", "oudh", "уд", "smoke", "leather", "incense", "bakhoor", "бахур"],
  },
  "citrus-fresh": {
    notes: [
      { id: "bergamot", patterns: ["бергамот", "bergamot"], weight: 1.0 },
      { id: "lemon", patterns: ["лимон", "lemon", "citron", "цитрон"], weight: 1.2 },
      { id: "lime", patterns: ["лайм", "lime"], weight: 1.2 },
      { id: "grapefruit", patterns: ["грейпфрут", "grapefruit", "помело", "pomelo"], weight: 1.3 },
      { id: "mandarin", patterns: ["мандарин", "танжерин", "клементин", "mandarin", "tangerine", "clementine"], weight: 1.2 },
      { id: "orange", patterns: ["красный апельсин", "горький апельсин", "сладкий апельсин", "апельсин", "blood orange", "bitter orange", "sweet orange", "orange"], excludePatterns: ["цветок апельсина", "апельсиновый цвет", "orange blossom"], weight: 1.2 },
      { id: "yuzu", patterns: ["юзу", "yuzu"], weight: 1.3 },
      { id: "citrus_other", patterns: ["цитрус", "петитгрейн", "вербена", "лаймовый", "citrus", "petitgrain", "verbena", "neroli"], weight: 1.1 },
    ],
    characterPhrases: [
      "цитрусовый", "цитрусовая", "цитрусовые", "искрящиеся цитрусы", "цитрусовый взрыв",
      "сочный цитрус", "citrusy", "zesty citrus", "citrus burst", "vibrant citrus",
    ],
    familyMatchers: ["цитрусовые", "citrus", "citrus-fresh", "цитрусово"],
    nameMatchers: ["citrus", "bergamot", "lemon", "limon", "neroli", "mandarin", "orange", "yuzu", "grapefruit", "citron"],
  },
  gourmand: {
    notes: [
      { id: "vanilla", patterns: ["ваниль", "ванилин", "vanilla", "vanille", "bourbon vanilla"], weight: 1.1 },
      { id: "caramel", patterns: ["карамел", "жженый сахар", "жжёный сахар", "caramel", "burnt sugar"], weight: 1.4 },
      { id: "chocolate", patterns: ["шоколад", "какао", "трюфель", "chocolate", "cacao", "cocoa"], weight: 1.4 },
      { id: "coffee", patterns: ["кофе", "эспрессо", "капучино", "латте", "мока", "coffee", "espresso", "qahwa", "mocha"], weight: 1.4 },
      { id: "praline", patterns: ["пралине", "нуга", "ореховый крем", "praline", "nougat", "hazelnut"], weight: 1.4 },
      { id: "honey", patterns: ["мед", "мёд", "медов", "honey"], weight: 1.3 },
      { id: "toffee", patterns: ["ириск", "сливочная помадка", "toffee", "butterscotch", "fudge"], weight: 1.4 },
      { id: "sugar", patterns: ["сахар", "сахарная вата", "маршмеллоу", "зефир", "крем-брюле", "sugar", "cotton candy", "marshmallow", "creme brulee"], weight: 1.4 },
      { id: "almond_tonka", patterns: ["миндаль", "марципан", "бобы тонка", "тонка", "фисташк", "сливк", "морожен", "пирог", "almond", "marzipan", "tonka", "pistachio", "whipped cream", "dessert"], weight: 1.15 },
    ],
    characterPhrases: [
      "гурманский", "гурманская", "гурманские", "десертный", "съедобный", "кондитерский",
      "сладкий гурманский", "gourmand", "edible", "dessert-like", "sweet gourmand", "confection",
    ],
    familyMatchers: ["гурманские", "gourmand", "сладкие гурманские"],
    nameMatchers: ["vanilla", "vanille", "caramel", "choco", "coffee", "qahwa", "praline", "sugar", "candy", "honey", "pistachio", "cream", "khamrah", "eclaire", "nebras", "yara"],
  },
  floral: {
    notes: [
      { id: "rose", patterns: ["роза", "розы", "розой", "дамасская роза", "таифская роза", "болгарская роза", "rose", "damask rose", "taif rose"], weight: 1.2 },
      { id: "jasmine", patterns: ["жасмин", "самбак", "jasmine", "sambac"], weight: 1.2 },
      { id: "iris", patterns: ["ирис", "корень ириса", "оррис", "iris", "orris"], weight: 1.2 },
      { id: "tuberose", patterns: ["тубероз", "tuberose"], weight: 1.3 },
      { id: "peony", patterns: ["пион", "peony"], weight: 1.25 },
      { id: "violet", patterns: ["фиалк", "violet"], weight: 1.2 },
      { id: "orange_blossom", patterns: ["цветок апельсина", "флердоранж", "флёрдоранж", "orange blossom"], weight: 1.25 },
      { id: "floral_other", patterns: ["ландыш", "магнол", "гарден", "иланг", "орхиде", "лотос", "фрези", "мимомз", "мимоз", "лилия", "гиацинт", "османтус", "жимолост", "белые цветы", "цветочн", "lily of the valley", "magnolia", "gardenia", "ylang", "orchid", "lotus", "freesia", "mimosa", "osmanthus", "white flowers", "floral"], weight: 1.2 },
    ],
    characterPhrases: [
      "цветочный", "цветочная", "цветочные", "цветочный букет", "пышный букет",
      "белоцветочный", "розовый букет", "floral bouquet", "white floral", "lush floral", "floral heart",
    ],
    familyMatchers: ["цветочные", "floral", "белоцветочные"],
    nameMatchers: ["rose", "floral", "fleur", "bloom", "blossom", "jasmine", "peony", "iris", "ward", "velvet rose", "delilah"],
  },
  fresh: {
    notes: [
      { id: "marine", patterns: ["морск", "океан", "соль", "морская соль", "водоросл", "бриз", "акватич", "водн", "marine", "aquatic", "sea salt", "ocean", "sea notes", "watery"], weight: 1.4 },
      { id: "ozonic", patterns: ["озон", "свежий воздух", "дожд", "лед", "лёд", "ozonic", "ozone", "airy", "rain", "ice", "icy"], weight: 1.4 },
      { id: "green", patterns: ["зелен", "зелён", "лист инжира", "лист фиалки", "свежая трава", "травян", "бамбук", "зеленый чай", "зелёный чай", "чай", "green notes", "green tea", "bamboo", "grass", "crushed leaves"], weight: 1.25 },
      { id: "clean_musk", patterns: ["чистый мускус", "белый мускус", "чистот", "clean musk", "white musk", "fresh linen", "cotton"], weight: 1.15 },
      { id: "fresh_fruit", patterns: ["яблок", "груш", "арбуз", "дын", "личи", "огурец", "apple", "pear", "watermelon", "melon", "lychee", "cucumber"], weight: 1.1 },
      { id: "mint", patterns: ["мят", "эвкалипт", "прохлад", "ледян", "mint", "peppermint", "spearmint", "eucalyptus", "cooling", "crisp"], weight: 1.3 },
    ],
    characterPhrases: [
      "свежий", "свежая", "свежие", "акватический", "морской бриз", "озоновый",
      "прохладный", "кристально чистый", "fresh", "aquatic", "crisp", "breezy", "clean fresh", "oceanic",
    ],
    familyMatchers: ["свежие", "fresh", "aquatic", "акватические", "морские", "водяные"],
    nameMatchers: ["fresh", "aqua", "acqua", "marine", "ocean", "blue", "ice", "breeze", "cool", "water"],
  },
  spicy: {
    notes: [
      { id: "cinnamon", patterns: ["кориц", "cinnamon"], weight: 1.2 },
      { id: "cardamom", patterns: ["кардамон", "cardamom"], weight: 1.25 },
      { id: "saffron", patterns: ["шафран", "saffron"], weight: 1.3 },
      { id: "pepper", patterns: ["перец", "черный перец", "чёрный перец", "розовый перец", "сычуаньский перец", "pepper", "black pepper", "pink pepper"], weight: 1.2 },
      { id: "clove", patterns: ["гвоздик", "clove", "cloves"], weight: 1.3 },
      { id: "ginger", patterns: ["имбир", "ginger"], weight: 1.2 },
      { id: "nutmeg", patterns: ["мускатный орех", "мускат", "nutmeg"], weight: 1.3 },
      { id: "spicy_other", patterns: ["кориандр", "тмин", "анис", "бадьян", "чили", "пряност", "специ", "coriander", "cumin", "anise", "star anise", "spices", "spicy", "pimento", "elemi"], weight: 1.25 },
    ],
    characterPhrases: [
      "пряный", "пряная", "пряные", "специевый", "острый пряный", "теплые специи",
      "жгучие специи", "spicy", "warm spicy", "fresh spicy", "spiced",
    ],
    familyMatchers: ["специи", "пряные", "spicy", "spices", "пряно-"],
    nameMatchers: ["spice", "spicy", "spiced", "saffron", "pepper", "cardamom", "cinnamon"],
  },
  fougere: {
    notes: [
      { id: "lavender", patterns: ["лаванд", "lavender"], weight: 1.2 },
      { id: "oakmoss", patterns: ["дубовый мох", "мох", "oakmoss", "moss"], weight: 1.4 },
      { id: "coumarin", patterns: ["кумарин", "coumarin"], weight: 1.4 },
      { id: "geranium", patterns: ["геран", "geranium"], weight: 1.3 },
      { id: "rosemary", patterns: ["розмарин", "rosemary"], weight: 1.3 },
      { id: "sage", patterns: ["шалфе", "мускатный шалфей", "sage", "clary sage"], weight: 1.3 },
      { id: "herbs", patterns: ["тимьян", "чабрец", "базилик", "полынь", "артемизи", "можжевел", "кипарис", "сосн", "пихт", "тархун", "эстрагон", "ароматические травы", "thyme", "basil", "artemisia", "juniper", "cypress", "pine", "fir", "tarragon", "aromatic herbs", "herbal"], weight: 1.25 },
      { id: "vetiver", patterns: ["ветивер", "vetiver"], weight: 1.05 },
    ],
    characterPhrases: [
      "фужерный", "фужерная", "фужерные", "классический фужер", "травянисто-фужерный",
      "ароматический фужер", "fougère", "fougere", "aromatic fougere", "barbershop",
    ],
    familyMatchers: ["фужерные", "fougere", "fougère", "woody-fougere", "ароматические"],
    nameMatchers: ["fougere", "fougère", "lavender", "homme", "barber", "vetiver"],
  },
};

function normalizeNoteArray(val) {
  if (Array.isArray(val)) return val.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean);
  if (typeof val === "string") {
    return val.split(/[,;·]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  }
  return [];
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function textHasPattern(text, pattern) {
  if (!text || !pattern) return false;
  if (pattern.length <= 3) {
    const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegExp(pattern)}(?=$|[^\\p{L}\\p{N}])`, "iu");
    return re.test(text);
  }
  return text.includes(pattern);
}

function isGenericDefaultCategory(catText) {
  const clean = String(catText || "").trim().toLowerCase();
  if (!clean) return true;
  return (
    clean === "восточные" ||
    clean === "oriental" ||
    clean === "арабские" ||
    clean === "парфюмерия" ||
    clean === "perfume" ||
    clean === "fragrance"
  );
}

/**
 * Classify a single perfume into 1–3 palette categories (or 0 if insufficient data).
 * Returns:
 * {
 *   categories: string[],       // 1..3 ordered category IDs from PALETTE_CATEGORY_IDS
 *   scores: Record<string, number>,
 *   primaryCategory: string | null,
 *   needsManualReview: boolean,
 *   confidence: "high" | "medium" | "low",
 *   reasons: Record<string, string[]>,
 * }
 */
export function classifyPerfumePalette(perfume) {
  if (!perfume || typeof perfume !== "object") {
    return {
      categories: [],
      scores: {},
      primaryCategory: null,
      needsManualReview: true,
      confidence: "low",
      reasons: {},
    };
  }

  const info = perfume.info && typeof perfume.info === "object" ? perfume.info : {};
  const rawNotesObj =
    info.notesVerified === true && info.notes && typeof info.notes === "object"
      ? info.notes
      : null;

  const topNotes = [
    ...normalizeNoteArray(perfume.topNotesRu),
    ...normalizeNoteArray(perfume.topNotes),
    ...normalizeNoteArray(perfume.topNotesEn),
    ...normalizeNoteArray(rawNotesObj?.ru?.top),
    ...normalizeNoteArray(rawNotesObj?.en?.top),
  ];
  const heartNotes = [
    ...normalizeNoteArray(perfume.heartNotesRu),
    ...normalizeNoteArray(perfume.heartNotes),
    ...normalizeNoteArray(perfume.heartNotesEn),
    ...normalizeNoteArray(rawNotesObj?.ru?.heart),
    ...normalizeNoteArray(rawNotesObj?.en?.heart),
  ];
  const baseNotes = [
    ...normalizeNoteArray(perfume.baseNotesRu),
    ...normalizeNoteArray(perfume.baseNotes),
    ...normalizeNoteArray(perfume.baseNotesEn),
    ...normalizeNoteArray(rawNotesObj?.ru?.base),
    ...normalizeNoteArray(rawNotesObj?.en?.base),
  ];

  const topText = topNotes.join(" ");
  const heartText = heartNotes.join(" ");
  const baseText = baseNotes.join(" ");
  const summaryText = `${perfume.notesSummary || ""} ${perfume.notesSummaryRu || ""} ${perfume.notesSummaryEn || ""}`.toLowerCase();
  const descText = `${perfume.descriptionRu || ""} ${perfume.description || ""} ${perfume.descriptionEn || ""} ${info.descriptionRu || ""} ${info.descriptionEn || ""}`.toLowerCase();
  const nameText = `${perfume.name || ""} ${perfume.title || ""}`.toLowerCase();
  const rawCategoryText = `${info.category || ""} ${perfume.categoryName || ""} ${perfume.categoryRu || ""} ${perfume.categoryEn || ""}`.toLowerCase();

  const totalUniqueNoteCount = new Set([...topNotes, ...heartNotes, ...baseNotes]).size;
  const hasRealNotes = totalUniqueNoteCount > 0 || summaryText.trim().length > 4;
  const hasRichDesc = descText.trim().length >= 30;
  const hasExplicitFamily = !isGenericDefaultCategory(rawCategoryText);

  if (!hasRealNotes && !hasRichDesc && !hasExplicitFamily && nameText.trim().length < 3) {
    return {
      categories: [],
      scores: {},
      primaryCategory: null,
      needsManualReview: true,
      confidence: "low",
      reasons: {},
    };
  }

  const scores = {};
  const matchedNoteIds = {};
  const reasons = {};

  for (const catId of PALETTE_CATEGORY_IDS) {
    const def = CATEGORY_DEFINITIONS[catId];
    let score = 0;
    const uniqueNotes = new Set();
    const catReasons = [];
    let matchedHeartOrBase = false;
    let matchedFamily = false;
    let matchedCharacter = false;
    let matchedName = false;

    // 1. Official olfactory family (excluding generic placeholders)
    if (hasExplicitFamily && def.familyMatchers.some((fm) => rawCategoryText.includes(fm))) {
      score += 3.2;
      matchedFamily = true;
      catReasons.push("family");
    }

    // 2. Character phrases in official description
    const charHits = def.characterPhrases.filter((ph) => textHasPattern(descText, ph));
    if (charHits.length > 0) {
      score += Math.min(3.6, charHits.length * 1.9);
      matchedCharacter = true;
      catReasons.push(`desc:${charHits[0]}`);
    }

    // 3. Strong fragrance-direction signals in title/name
    const nameHits = def.nameMatchers.filter((nm) => textHasPattern(nameText, nm));
    if (nameHits.length > 0) {
      score += 1.8;
      matchedName = true;
      catReasons.push(`name:${nameHits[0]}`);
    }

    // 4. Pyramid analysis weighted by longevity tier: base (1.65) > heart (1.45) > top (0.85; 1.15 for citrus since citrus lives in top notes)
    const topTierFactor = catId === "citrus-fresh" ? 1.15 : 0.85;
    for (const noteRule of def.notes) {
      const matchesTier = (txt) => {
        if (!txt) return false;
        if (noteRule.excludePatterns?.some((ex) => txt.includes(ex))) {
          const stripped = noteRule.excludePatterns.reduce((acc, ex) => acc.split(ex).join(" "), txt);
          return noteRule.patterns.some((p) => textHasPattern(stripped, p));
        }
        return noteRule.patterns.some((p) => textHasPattern(txt, p));
      };
      const inBase = matchesTier(baseText);
      const inHeart = matchesTier(heartText);
      const inTop = matchesTier(topText);
      const inSummary = !inBase && !inHeart && !inTop && matchesTier(summaryText);
      const inDescOnly = !inBase && !inHeart && !inTop && !inSummary && matchesTier(descText);

      let noteTierScore = 0;
      if (inBase) {
        noteTierScore += 1.65 * noteRule.weight;
        matchedHeartOrBase = true;
      }
      if (inHeart) {
        noteTierScore += 1.45 * noteRule.weight;
        matchedHeartOrBase = true;
      }
      if (inTop) {
        noteTierScore += topTierFactor * noteRule.weight;
      }
      if (inSummary) {
        noteTierScore += 1.1 * noteRule.weight;
      }
      if (inDescOnly) {
        noteTierScore += 0.45 * noteRule.weight;
      }

      if (noteTierScore > 0) {
        score += noteTierScore;
        uniqueNotes.add(noteRule.id);
        catReasons.push(noteRule.id);
      }
    }

    // Anti-incidental-ingredient gate (Section 3 of spec):
    // A single incidental note (e.g. bergamot in top, vanilla in base, rose in heart,
    // lavender alone, cinnamon alone) must NOT assign a category unless corroborated
    // by another note of the same family, explicit family, character phrase, or title.
    const noteDiversity = uniqueNotes.size;
    const isCorroborated =
      noteDiversity >= 2 ||
      matchedFamily ||
      matchedCharacter ||
      (matchedName && (noteDiversity >= 1 || matchedHeartOrBase)) ||
      (noteDiversity === 1 && matchedHeartOrBase && totalUniqueNoteCount <= 3);

    if (!isCorroborated) {
      score = 0;
    }

    scores[catId] = Math.round(score * 100) / 100;
    matchedNoteIds[catId] = noteDiversity;
    reasons[catId] = catReasons;
  }

  const ranked = PALETTE_CATEGORY_IDS
    .map((id) => ({ id, score: scores[id], diversity: matchedNoteIds[id] }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0 || ranked[0].score < 2.1) {
    return {
      categories: [],
      scores,
      primaryCategory: null,
      needsManualReview: true,
      confidence: "low",
      reasons,
    };
  }

  const first = ranked[0];
  const selected = [first.id];

  // Second category: pronounced secondary direction
  if (ranked.length >= 2) {
    const second = ranked[1];
    if (second.score >= 2.5 && second.score >= first.score * 0.4) {
      selected.push(second.id);
    }
  }

  // Third category: only when genuinely noticeable (never added just to fill 3 slots)
  if (selected.length === 2 && ranked.length >= 3) {
    const third = ranked[2];
    if (third.score >= 3.2 && third.score >= first.score * 0.42 && third.diversity >= 2) {
      selected.push(third.id);
    }
  }

  const confidence = first.score >= 4.2 ? "high" : first.score >= 2.8 ? "medium" : "low";

  return {
    categories: selected,
    scores,
    primaryCategory: selected[0],
    needsManualReview: false,
    confidence,
    reasons,
  };
}

/**
 * Returns true if `perfume` belongs to `catKey` (handling category aliases).
 */
export function perfumeMatchesPaletteCategory(perfume, catKey) {
  const normalized = normalizePaletteCategoryId(catKey);
  if (!normalized) return false;
  const result = classifyPerfumePalette(perfume);
  return result.categories.includes(normalized);
}
