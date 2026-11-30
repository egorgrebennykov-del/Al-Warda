import assert from "node:assert/strict";
import { after, afterEach, describe, it } from "node:test";
import {
  buildNotesInfo,
  generateFragranceNotes,
  getDeepSeekApiKey,
  getGeminiApiKey,
  normalizePyramid,
  normalizeText,
} from "../server/deepseekNotesService.js";

const originalFetch = globalThis.fetch;
const originalDeepSeekKey = globalThis.process?.env?.DEEPSEEK_API_KEY;
const originalGeminiKey = globalThis.process?.env?.GEMINI_API_KEY;
const originalViteGeminiKey = globalThis.process?.env?.VITE_GEMINI_API_KEY;
if (globalThis.process?.env) {
  delete globalThis.process.env.DEEPSEEK_API_KEY;
  delete globalThis.process.env.GEMINI_API_KEY;
  delete globalThis.process.env.VITE_GEMINI_API_KEY;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

after(() => {
  if (originalDeepSeekKey !== undefined && globalThis.process?.env) {
    globalThis.process.env.DEEPSEEK_API_KEY = originalDeepSeekKey;
  }
  if (originalGeminiKey !== undefined && globalThis.process?.env) {
    globalThis.process.env.GEMINI_API_KEY = originalGeminiKey;
  }
  if (originalViteGeminiKey !== undefined && globalThis.process?.env) {
    globalThis.process.env.VITE_GEMINI_API_KEY = originalViteGeminiKey;
  }
});

describe("normalizePyramid", () => {
  it("maps a flat DeepSeek response into en/ru buckets", () => {
    const notes = normalizePyramid({
      top: ["bergamot", "lemon"],
      heart: ["rose"],
      base: ["oud"],
      topRu: ["бергамот", "лимон"],
      heartRu: ["роза"],
      baseRu: ["уд"],
    });

    assert.deepEqual(notes.en, {
      top: ["Bergamot", "Lemon"],
      heart: ["Rose"],
      base: ["Oud"],
    });
    assert.deepEqual(notes.ru, {
      top: ["Бергамот", "Лимон"],
      heart: ["Роза"],
      base: ["Уд"],
    });
  });

  it("falls back to English notes when the Russian layer is missing", () => {
    const notes = normalizePyramid({ top: ["bergamot"], heart: [], base: ["oud"] });
    assert.deepEqual(notes.ru.top, ["Bergamot"]);
    assert.deepEqual(notes.ru.base, ["Oud"]);
  });

  it("returns null when the pyramid has no notes", () => {
    assert.equal(normalizePyramid({ top: [], heart: [], base: [] }), null);
    assert.equal(normalizePyramid(null), null);
  });
});

describe("buildNotesInfo", () => {
  it("stores a generated pyramid as verified Gemini notes", () => {
    const info = buildNotesInfo(
      { category: "Oriental" },
      {
        status: "found",
        source: "gemini",
        notes: {
          en: { top: ["Bergamot"], heart: ["Rose"], base: ["Oud"] },
          ru: { top: ["Бергамот"], heart: ["Роза"], base: ["Уд"] },
        },
        model: "gemini-2.5-flash",
        checkedAt: "2026-01-01T00:00:00.000Z",
      },
    );

    assert.equal(info.category, "Oriental");
    assert.equal(info.notesVerified, true);
    assert.equal(info.notesSource, "gemini");
    assert.equal(info.notesLookup.status, "found");
    assert.equal(info.notesLookup.generated, true);
    assert.deepEqual(info.notes.ru.top, ["Бергамот"]);
    assert.equal(info.notesSummary, "Бергамот · Роза · Уд");
  });

  it("keeps manually entered notes when generation finds nothing", () => {
    const manualNotes = {
      ru: { top: ["Вручную"], heart: [], base: [] },
      en: { top: ["Manual"], heart: [], base: [] },
    };
    const info = buildNotesInfo(
      { notesVerified: true, notesSource: "manual", notes: manualNotes },
      { status: "not_found", checkedAt: "2026-01-01T00:00:00.000Z" },
    );

    assert.equal(info.notesVerified, true);
    assert.equal(info.notesSource, "manual");
    assert.deepEqual(info.notes, manualNotes);
    assert.equal(info.notesLookup.status, "not_found");
  });

  it("does not destroy existing notes on a transient DeepSeek error", () => {
    const existing = {
      ru: { top: ["Бергамот"], heart: [], base: [] },
      en: { top: ["Bergamot"], heart: [], base: [] },
    };
    const info = buildNotesInfo(
      { notesVerified: true, notesSource: "deepseek", notes: existing },
      { status: "error", error: "DeepSeek rate limit reached" },
    );

    assert.equal(info.notesVerified, true);
    assert.deepEqual(info.notes, existing);
    assert.equal(info.notesLookup.status, "error");
  });
});

describe("generateFragranceNotes", () => {
  it("parses the Gemini generateContent response and enforces flanker rules", async () => {
    globalThis.fetch = async (url, options) => {
      assert.match(
        url,
        /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/.+:generateContent\?key=test-key$/,
      );
      assert.equal(options.method, "POST");
      const body = JSON.parse(options.body);
      assert.equal(body.generationConfig.responseMimeType, "application/json");
      assert.equal(body.generationConfig.temperature, 0.1);
      const promptText = body.contents[0].parts[0].text;
      assert.match(promptText, /Asad Zanzibar/);
      assert.match(promptText, /NEVER invent, guess, or fall back to generic family notes/);
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      top: ["bergamot"],
                      heart: ["rose"],
                      base: ["oud"],
                      topRu: ["бергамот"],
                      heartRu: ["роза"],
                      baseRu: ["уд"],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const lookup = await generateFragranceNotes({
      name: "Unique Test Fragrance A",
      brand: "Test House",
      env: { GEMINI_API_KEY: "test-key" },
    });

    assert.equal(lookup.status, "found");
    assert.equal(lookup.source, "gemini");
    assert.deepEqual(lookup.notes.en.top, ["Bergamot"]);
    assert.deepEqual(lookup.notes.ru.base, ["Уд"]);
  });

  it("reports a missing API key instead of calling the network", async () => {
    globalThis.fetch = async () => {
      throw new Error("fetch should not be called without a key");
    };

    const lookup = await generateFragranceNotes({
      name: "Unique Test Fragrance B",
      brand: "Test House",
      env: {},
    });

    assert.equal(lookup.status, "error");
    assert.match(lookup.error, /GEMINI_API_KEY/);
  });

  it("surfaces Gemini HTTP failures", async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: { message: "API key not valid" } }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });

    const lookup = await generateFragranceNotes({
      name: "Unique Test Fragrance C",
      brand: "Test House",
      env: { GEMINI_API_KEY: "test-key" },
    });

    assert.equal(lookup.status, "error");
    assert.match(lookup.error, /rejected the API key/i);
  });
});

describe("helpers", () => {
  it("normalizes text for cache keys", () => {
    assert.equal(normalizeText("  Café  Noir "), "cafe noir");
  });

  it("reads keys from env", () => {
    assert.equal(getGeminiApiKey({ GEMINI_API_KEY: "gem" }), "gem");
    assert.equal(getGeminiApiKey({}), "");
    assert.equal(getDeepSeekApiKey({ DEEPSEEK_API_KEY: "abc" }), "abc");
    assert.equal(getDeepSeekApiKey({}), "");
  });
});
