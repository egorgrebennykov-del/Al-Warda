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
