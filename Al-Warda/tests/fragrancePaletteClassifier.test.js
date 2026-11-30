import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyPerfumePalette,
  perfumeMatchesPaletteCategory,
  PALETTE_CATEGORY_IDS,
} from "../utils/fragrancePaletteClassifier.js";

test("classifyPerfumePalette classifies all 7 core categories accurately by overall character", () => {
  const cases = [
    {
      expected: "oud",
      perfume: {
        name: "Royal Oud Incense",
        topNotesRu: ["Шафран"],
        heartNotesRu: ["Благородный уд", "Кожа"],
        baseNotesRu: ["Дымный ладан", "Лабданум"],
      },
    },
    {
      expected: "citrus-fresh",
      perfume: {
        name: "Calabria Citrus Burst",
        topNotesRu: ["Бергамот", "Лимон", "Грейпфрут"],
        heartNotesRu: ["Мандарин", "Юзу"],
        baseNotesRu: ["Белый кедр"],
      },
    },
    {
      expected: "gourmand",
      perfume: {
        name: "Khamrah Praline",
        topNotesRu: ["Корица"],
        heartNotesRu: ["Карамель", "Пралине"],
        baseNotesRu: ["Ваниль", "Бобы тонка"],
      },
    },
    {
      expected: "floral",
      perfume: {
        name: "Imperial Floral Bouquet",
        topNotesRu: ["Флердоранж"],
        heartNotesRu: ["Дамасская роза", "Жасмин", "Пион"],
        baseNotesRu: ["Белый мускус"],
      },
    },
    {
      expected: "fresh",
      perfume: {
        name: "Oceanic Mint Mist",
        topNotesRu: ["Мята", "Озоновые ноты"],
        heartNotesRu: ["Морские ноты", "Зелёный чай"],
        baseNotesRu: ["Чистый мускус"],
      },
    },
    {
      expected: "spicy",
      perfume: {
        name: "Royal Spice Elixir",
        topNotesRu: ["Кардамон", "Чёрный перец"],
        heartNotesRu: ["Корица", "Мускатный орех", "Гвоздика"],
        baseNotesRu: ["Амбра"],
      },
    },
    {
      expected: "fougere",
      perfume: {
        name: "Barbershop Classic",
        topNotesRu: ["Лаванда", "Розмарин"],
        heartNotesRu: ["Герань", "Шалфей"],
        baseNotesRu: ["Дубовый мох", "Кумарин"],
      },
    },
  ];

  for (const { expected, perfume } of cases) {
    const res = classifyPerfumePalette(perfume);
    assert.equal(res.needsManualReview, false);
    assert.ok(res.categories.length >= 1 && res.categories.length <= 3);
    assert.equal(res.primaryCategory, expected, `Expected primary ${expected} for ${perfume.name}, got ${res.categories}`);
    assert.ok(PALETTE_CATEGORY_IDS.includes(res.primaryCategory));
  }
});

test("classifyPerfumePalette does NOT assign a category from a single incidental ingredient", () => {
  // 1. Single bergamot in top must NOT make a smoky oud perfume citrus
  const oudWithBergamot = classifyPerfumePalette({
    name: "Midnight Agarwood",
    topNotesRu: ["Бергамот"],
    heartNotesRu: ["Благородный уд", "Кожа"],
    baseNotesRu: ["Дымный ладан", "Берёзовый дёготь"],
  });
  assert.ok(!oudWithBergamot.categories.includes("citrus-fresh"), "Single bergamot top note must not trigger citrus");
  assert.equal(oudWithBergamot.primaryCategory, "oud");

  // 2. Single vanilla in base must NOT make a floral perfume gourmand
  const floralWithVanilla = classifyPerfumePalette({
    name: "Gardenia Veil",
    topNotesRu: ["Флердоранж"],
    heartNotesRu: ["Жасмин", "Тубероза", "Роза"],
    baseNotesRu: ["Ваниль"],
  });
  assert.ok(!floralWithVanilla.categories.includes("gourmand"), "Single vanilla base note must not trigger gourmand");
  assert.equal(floralWithVanilla.primaryCategory, "floral");

  // 3. Single lavender must NOT make a spicy/oud perfume fougere
  const spicyWithLavender = classifyPerfumePalette({
    name: "Spiced Amber",
    topNotesRu: ["Лаванда"],
    heartNotesRu: ["Кардамон", "Шафран", "Имбирь"],
    baseNotesRu: ["Амбра", "Сандал"],
  });
  assert.ok(!spicyWithLavender.categories.includes("fougere"), "Single lavender note must not trigger fougere");
  assert.equal(spicyWithLavender.primaryCategory, "spicy");

  // 4. Single cinnamon must NOT make a gourmand perfume spicy
  const gourmandWithCinnamon = classifyPerfumePalette({
    name: "Caramel Tart",
    topNotesRu: ["Корица"],
    heartNotesRu: ["Карамель", "Пралине", "Шоколад"],
    baseNotesRu: ["Ваниль", "Мёд"],
  });
  assert.ok(!gourmandWithCinnamon.categories.includes("spicy"), "Single cinnamon note must not trigger spicy");
  assert.equal(gourmandWithCinnamon.primaryCategory, "gourmand");

  // 5. Single rose must NOT make an oud/leather perfume floral
  const oudWithRose = classifyPerfumePalette({
    name: "Dark Smoke",
    topNotesRu: ["Шафран"],
    heartNotesRu: ["Роза", "Уд"],
    baseNotesRu: ["Кожа", "Дымный ладан", "Смолы"],
  });
  assert.ok(!oudWithRose.categories.includes("floral"), "Single rose note must not trigger floral");
  assert.equal(oudWithRose.primaryCategory, "oud");
});

test("classifyPerfumePalette marks insufficient data for manual review and supports multi-category OR matching", () => {
  const unknown = classifyPerfumePalette({
    id: 9999,
    name: "Mystery Gold",
    category: "Восточные",
    description: "",
  });
  assert.deepEqual(unknown.categories, []);
  assert.equal(unknown.needsManualReview, true);

  const multi = {
    name: "Velvet Gourmand Rose",
    topNotesRu: ["Груша"],
    heartNotesRu: ["Дамасская роза", "Жасмин", "Пион"],
    baseNotesRu: ["Карамель", "Ваниль", "Пралине"],
  };
  const multiCls = classifyPerfumePalette(multi);
  assert.ok(multiCls.categories.length >= 1 && multiCls.categories.length <= 3);
  assert.equal(perfumeMatchesPaletteCategory(multi, "floral"), true);
  assert.equal(perfumeMatchesPaletteCategory(multi, "gourmand"), true);
  assert.equal(perfumeMatchesPaletteCategory(multi, "oud"), false);
  // Alias support
  const citrusPerfume = {
    name: "Citrus Breeze",
    topNotesRu: ["Бергамот", "Лимон", "Апельсин"],
    heartNotesRu: ["Грейпфрут", "Лайм"],
    baseNotesRu: ["Кедр"],
  };
  assert.equal(perfumeMatchesPaletteCategory(citrusPerfume, "citrus"), true);
  assert.equal(perfumeMatchesPaletteCategory(citrusPerfume, "citrus-fresh"), true);
});
