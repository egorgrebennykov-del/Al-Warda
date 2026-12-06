import test from "node:test";
import assert from "node:assert/strict";
import worker from "../server/worker.js";

function createMockEnv({ html = "<!doctype html><html><head><title>Al-Warda</title><meta name=\"description\" content=\"Base\" /><link rel=\"canonical\" href=\"https://al-warda.egor-grebennykov.workers.dev/\" /><meta property=\"og:title\" content=\"Base\" /><meta property=\"og:description\" content=\"Base\" /><meta property=\"og:url\" content=\"https://al-warda.egor-grebennykov.workers.dev/\" /><meta property=\"og:image\" content=\"https://al-warda.egor-grebennykov.workers.dev/hero.webp\" /></head><body><div id=\"root\"></div></body></html>" } = {}) {
  return {
    ASSETS: {
      async fetch(req) {
        const pathname = new URL(req.url).pathname;
        if (pathname === "/assets/app.js") {
          return new Response("console.log('ok');", {
            status: 200,
            headers: { "Content-Type": "application/javascript" },
          });
        }
        // Simulate Cloudflare single-page-application fallback returning index.html for unknown paths
        return new Response(html, {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      },
    },
  };
}

test("worker serves /robots.txt with 200 OK, text/plain, and sitemap reference", async () => {
  const env = createMockEnv();
  const res = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/robots.txt"),
    env,
  );
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Content-Type") || "", /^text\/plain/i);
  const text = await res.text();
  assert.match(text, /User-agent:\s*\*/i);
  assert.match(text, /Allow:\s*\//i);
  assert.match(text, /Sitemap:\s*https:\/\/al-warda\.egor-grebennykov\.workers\.dev\/sitemap\.xml/i);
});

test("worker serves /sitemap.xml with 200 OK and valid XML urlset", async () => {
  const env = createMockEnv();
  const res = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/sitemap.xml"),
    env,
  );
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Content-Type") || "", /^application\/xml/i);
  const xml = await res.text();
  assert.match(xml, /<urlset[^>]*>/);
  assert.match(xml, /https:\/\/al-warda\.egor-grebennykov\.workers\.dev\/featured/);
  assert.doesNotMatch(xml, /\/privileged|\/login|\/404/);
});

test("worker returns 404 for missing static images instead of SPA HTML", async () => {
  const env = createMockEnv();
  const res = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/assets/img/missing-photo.png"),
    env,
  );
  assert.equal(res.status, 404);
  assert.match(res.headers.get("Content-Type") || "", /^text\/plain/i);
});

test("worker returns 404 and noindex for unknown page routes while serving SPA shell", async () => {
  const env = createMockEnv();
  const res = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/nonexistent-page-xyz"),
    env,
  );
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.equal(res.headers.get("X-Frame-Options"), "DENY");
  assert.equal(res.headers.get("Strict-Transport-Security"), "max-age=31536000; includeSubDomains");
  assert.equal(res.headers.get("Cross-Origin-Opener-Policy"), "same-origin-allow-popups");
  assert.match(res.headers.get("Content-Security-Policy") || "", /frame-ancestors 'none'/);
  assert.match(res.headers.get("Content-Security-Policy") || "", /default-src 'self'/);
});

test("worker returns 200 and noindex for /privileged admin route", async () => {
  const env = createMockEnv();
  const res = await worker.fetch(
    new Request("https://al-warda.egor-grebennykov.workers.dev/privileged"),
    env,
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("X-Robots-Tag"), "noindex, nofollow");
});

test("AI readability: /robots.txt allows AI crawlers, /llms-full.txt & /catalog.json expose live catalog, and /perfume/<slug-id> + /featured return full SSR HTML", async () => {
  const prevFetch = globalThis.fetch;
  const mockStocks = [
    {
      id: 42,
      slug: "lattafa-khamrah",
      name: "Lattafa Khamrah EDP 100ml",
      title: "Lattafa Khamrah EDP 100ml",
      brand: "Lattafa",
      category: "Gourmand",
      price: 35.0,
      currency: "EUR",
      image: "/assets/img/generated-products/abc.webp",
      description: "Warm spiced vanilla and cinnamon fragrance.",
      in_stock: true,
      info: {
        imageGeneration: { status: "completed" },
        notesVerified: true,
        notes: {
          top: { en: ["Cinnamon", "Nutmeg"] },
          heart: { en: ["Dates", "Praline"] },
          base: { en: ["Vanilla", "Tonka Bean"] },
        },
      },
    },
  ];
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ data: { stocks: mockStocks } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  const baseHtml =
    "<!doctype html><html><head><title>Al-Warda</title><meta name=\"description\" content=\"Base\" /><link rel=\"canonical\" href=\"https://al-warda.egor-grebennykov.workers.dev/\" /></head><body><div id=\"root\"><main class=\"warda-ssr-fallback\"><h1>Home</h1></main></div></body></html>";
  const env = {
    ...createMockEnv({ html: baseHtml }),
    NHOST_GRAPHQL_URL: "https://mock-nhost.local/v1/graphql",
    NHOST_ADMIN_SECRET: "mock-secret",
  };

  try {
    // 1. robots.txt explicitly allows AI bots & llms-full.txt
    const robotsText = await (
      await worker.fetch(new Request("https://al-warda.egor-grebennykov.workers.dev/robots.txt"), env)
    ).text();
    assert.ok(robotsText.includes("GPTBot"));
    assert.ok(robotsText.includes("ClaudeBot"));
    assert.ok(robotsText.includes("PerplexityBot"));
    assert.ok(robotsText.includes("/llms-full.txt"));

    // 2. /llms-full.txt returns live Markdown catalog with verified notes
    const llmsFullRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/llms-full.txt"),
      env,
    );
    assert.equal(llmsFullRes.status, 200);
    const llmsFullText = await llmsFullRes.text();
    assert.ok(llmsFullText.includes("Lattafa Khamrah EDP 100ml"));
    assert.ok(llmsFullText.includes("Cinnamon, Nutmeg"));
    assert.ok(llmsFullText.includes("/perfume/lattafa-khamrah-42"));

    // 3. /catalog.json returns structured JSON catalog
    const catRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/catalog.json"),
      env,
    );
    assert.equal(catRes.status, 200);
    const catJson = await catRes.json();
    assert.equal(catJson.count, 1);
    assert.equal(catJson.items[0].brand, "Lattafa");
    assert.deepEqual(catJson.items[0].verifiedNotes.top, ["Cinnamon", "Nutmeg"]);

    // 4. /perfume/lattafa-khamrah-42 resolves trailing numeric ID and renders readable SSR product HTML
    const prodRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/perfume/lattafa-khamrah-42"),
      env,
    );
    assert.equal(prodRes.status, 200);
    const prodHtml = await prodRes.text();
    assert.ok(prodHtml.includes("<h1>Lattafa Khamrah EDP 100ml</h1>"));
    assert.ok(prodHtml.includes("Verified Olfactory Pyramid"));
    assert.ok(prodHtml.includes("Cinnamon, Nutmeg"));

    // 5. /featured renders readable SSR catalog list
    const featRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/featured"),
      env,
    );
    assert.equal(featRes.status, 200);
    const featHtml = await featRes.text();
    assert.ok(featHtml.includes("Full Arabian & Niche Perfume Catalog"));
    assert.ok(featHtml.includes("Lattafa Khamrah EDP 100ml"));
  } finally {
    globalThis.fetch = prevFetch;
  }
});
