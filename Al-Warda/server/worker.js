import workerEnv from "./workerEnv.js";
import {
  calculateBlazoShippingQuote,
  fetchBlazoStoreShippingConfig,
  BLAZO_API_URL,
  BLAZO_STORE_ID,
} from "../utils/blazoDelivery.js";
import { isGeneratedProductImage } from "../utils/generatedProductImage.js";
import { pruneExpiredMessages } from "../utils/messageRetention.js";
import { normalizeAnnouncement } from "../utils/announcements.js";

const SITE_ORIGIN = "https://al-warda.egor-grebennykov.workers.dev";

const ROBOTS_TXT_BODY = `User-agent: *
Allow: /
Disallow: /privileged
Disallow: /admin
Disallow: /login
Disallow: /signup
Disallow: /join
Disallow: /profile
Disallow: /orders
Disallow: /cart
Disallow: /checkout
Disallow: /api/

Sitemap: ${SITE_ORIGIN}/sitemap.xml
`;

const STATIC_SITEMAP_ROUTES = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/featured", changefreq: "daily", priority: "0.9" },
  { path: "/sets", changefreq: "weekly", priority: "0.8" },
  { path: "/new", changefreq: "weekly", priority: "0.8" },
  { path: "/discount", changefreq: "weekly", priority: "0.8" },
  { path: "/about", changefreq: "monthly", priority: "0.6" },
  { path: "/contacts", changefreq: "monthly", priority: "0.6" },
  { path: "/reviews", changefreq: "weekly", priority: "0.6" },
];

const STATIC_ASSET_EXT_RE =
  /\.(?:png|jpe?g|webp|gif|svg|ico|css|js|mjs|map|woff2?|ttf|eot|json|txt|xml|webmanifest)$/i;

const NOINDEX_ROUTE_RE =
  /^\/(?:login|signup|join|profile|orders|cart|checkout|privileged|admin|verify-email|404)(?:\/|$)/i;

const KNOWN_SPA_ROUTE_RE =
  /^\/(?:$|featured|shop|sets|try-and-discover|discovery|discount|new|about|testimonial|reviews|contacts|search(?:\/.*)?|perfume(?:\/[^/]+)?|book(?:\/[^/]+)?|cart|checkout|login|signup|join|profile|orders|privileged|admin(?:\/.*)?|verify-email)\/?$/i;

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeHtmlAttr(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function resolveNhostConfig(env) {
  return {
    graphqlUrl: String(
      env?.NHOST_GRAPHQL_URL ||
        workerEnv?.NHOST_GRAPHQL_URL ||
        globalThis.process?.env?.NHOST_GRAPHQL_URL ||
        "",
    ).trim(),
    adminSecret: String(
      env?.NHOST_ADMIN_SECRET ||
        workerEnv?.NHOST_ADMIN_SECRET ||
        globalThis.process?.env?.NHOST_ADMIN_SECRET ||
        "",
    ).trim(),
  };
}

async function buildDynamicSitemapXml(env) {
  const urls = [...STATIC_SITEMAP_ROUTES];
  const { graphqlUrl, adminSecret } = resolveNhostConfig(env);

  if (graphqlUrl && adminSecret) {
    try {
      const res = await fetch(graphqlUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hasura-admin-secret": adminSecret,
        },
        body: JSON.stringify({
          query: `query SitemapProducts {
            stocks(where: { in_stock: { _eq: true } }, order_by: { id: asc }) {
              id
              slug
              info
            }
          }`,
        }),
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        const rows = json?.data?.stocks || [];
        const seen = new Set();
        for (const row of rows) {
          const info = row?.info || {};
          if (info?.imageGeneration?.status !== "completed") continue;
          if (info?.googleTrends?.hiddenFromSite === true) continue;
          const slugOrId = String(row?.slug || row?.id || "").trim();
          if (!slugOrId || seen.has(slugOrId)) continue;
          seen.add(slugOrId);
          urls.push({
            path: `/perfume/${encodeURIComponent(slugOrId)}`,
            changefreq: "weekly",
            priority: "0.7",
          });
        }
      }
    } catch {
      // Fall back to static routes only if Nhost is momentarily unreachable
    }
  }

  const items = urls
    .map(
      (u) => `  <url>
    <loc>${escapeXml(`${SITE_ORIGIN}${u.path}`)}</loc>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${items}
</urlset>
`;
}

async function fetchProductForSeo(slugOrId, env) {
  const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
  if (!graphqlUrl || !adminSecret || !slugOrId) return null;

  const clean = decodeURIComponent(String(slugOrId)).trim();
  if (!clean) return null;
  const numericId = /^\d+$/.test(clean) ? Number(clean) : null;

  try {
    const res = await fetch(graphqlUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-hasura-admin-secret": adminSecret,
      },
      body: JSON.stringify({
        query: numericId
          ? `query SeoProduct($slug: String!, $id: Int!) {
              stocks(where: { _or: [{ slug: { _eq: $slug } }, { id: { _eq: $id } }] }, limit: 1) {
                id slug name title brand price currency image description in_stock info
              }
            }`
          : `query SeoProductBySlug($slug: String!) {
              stocks(where: { slug: { _eq: $slug } }, limit: 1) {
                id slug name title brand price currency image description in_stock info
              }
            }`,
        variables: numericId ? { slug: clean, id: numericId } : { slug: clean },
      }),
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    return json?.data?.stocks?.[0] || null;
  } catch {
    return null;
  }
}

function injectProductSeoIntoHtml(html, product, pathname) {
  const name = product.title || product.name || "Arabian Fragrance";
  const brand = product.brand || "Al-Warda";
  const title = `${name} — ${brand} | Al-Warda Parfumes`;
  const desc =
    (product.description || "").trim().slice(0, 155) ||
    `${name} by ${brand}. Authentic Arabian and niche luxury fragrance at Al-Warda Parfumes.`;
  const canonicalUrl = `${SITE_ORIGIN}${pathname}`;
  const imgUrl =
    product.image && String(product.image).startsWith("/")
      ? `${SITE_ORIGIN}${product.image}`
      : `${SITE_ORIGIN}/assets/img/perfumes/al-warda-hero-20261129.webp`;
  const price = Number(product.price || 0).toFixed(2);
  const currency = product.currency || "EUR";

  const productSchema = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    brand: { "@type": "Brand", name: brand },
    description: desc,
    image: imgUrl,
    url: canonicalUrl,
    offers: {
      "@type": "Offer",
      priceCurrency: currency,
      price,
      availability:
        product.in_stock === false
          ? "https://schema.org/OutOfStock"
          : "https://schema.org/InStock",
      url: canonicalUrl,
    },
  });

  const seoHeadAdditions = `
    <meta property="og:type" content="product" />
    <script type="application/ld+json">${productSchema}</script>`;

  let out = html
    .replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtmlAttr(title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${escapeHtmlAttr(desc)}" />`,
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${escapeHtmlAttr(title)}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${escapeHtmlAttr(desc)}" />`,
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${escapeHtmlAttr(imgUrl)}" />`,
    )
    .replace(/<\/head>/i, `${seoHeadAdditions}\n  </head>`);

  // Inject semantic product summary inside <div id="root"> so crawlers see real content before JS hydration
  const ssrSnippet = `<article class="seo-ssr-product" style="position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden;"><h1>${escapeHtmlAttr(name)}</h1><p>${escapeHtmlAttr(brand)} — ${escapeHtmlAttr(price)} ${escapeHtmlAttr(currency)}</p><p>${escapeHtmlAttr(desc)}</p></article>`;
  out = out.replace(/<div id="root"[^>]*>/i, (m) => `${m}${ssrSnippet}`);
  return out;
}

async function fetchInitialSmallAnnouncements(env) {
  const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
  if (!graphqlUrl || !adminSecret) return null;

  try {
    const res = await fetch(graphqlUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-hasura-admin-secret": adminSecret,
      },
      body: JSON.stringify({
        query: `query InitialAnnouncements {
          announcements(order_by: { created_at: desc }, limit: 20) {
            id
            created_at
            starts_at
            until
            content
            content_ru
            content_en
            content_hu
            content_bg
            content_el
            content_ro
          }
        }`,
      }),
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    const rows = json?.data?.announcements || [];
    const now = Date.now();
    const active = [];
    for (const row of rows) {
      const item = normalizeAnnouncement(row);
      if (!item || item.active === false) continue;
      if (item.starts_at) {
        const startMs = Date.parse(item.starts_at);
        if (Number.isFinite(startMs) && startMs > now) continue;
      }
      if (item.until) {
        const endMs = Date.parse(item.until);
        if (Number.isFinite(endMs) && endMs < now) continue;
      }
      active.push(item);
    }
    return active.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  } catch {
    return null;
  }
}

const REPORT_ONLY_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
  "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com data:",
  "img-src 'self' data: blob: https://raw.githubusercontent.com https://*.supabase.co https://cdn.aromadeal.de https://aromadeal.de https://*.qogita.com",
  "connect-src 'self' https://*.nhost.run https://*.supabase.co https://api.resend.com https://generativelanguage.googleapis.com https://translate.googleapis.com https://raw.githubusercontent.com",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join("; ");

function applySecurityHeaders(headers, { includeCsp = false } = {}) {
  headers.set("Strict-Transport-Security", "max-age=300");
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (includeCsp) {
    headers.set(
      "Content-Security-Policy",
      "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    );
    headers.set("Content-Security-Policy-Report-Only", REPORT_ONLY_CSP);
  }
}
import cachedArabianPerfumes from "./data/cachedArabianPerfumes.json" with { type: "json" };
import {
  processWardaChat,
  filterInquiryMessageWithAI,
  translateWardaDialog,
  translateAnnouncementText,
  translateInquiryMessage,
  enrichPerfumeWithAI,
} from "./wardaAssistantService.js";
import { sendGuestInquiryEmail } from "./emailService.js";
import { handleEmailSendRoute, handleEmailTestRoute } from "./emailRoutes.js";
import {
  getProductImageQueueStatus,
  deleteFailedProductItems,
  requeueFailedProductItems,
  markProductItemsFailed,
  unmarkProductItemsFailed,
  saveManualProductItem,
  getAllAdminProducts,
  deleteAdminProducts,
  getSiteSettings,
  saveSiteSettings,
} from "./productImageQueueAdmin.js";
import { handleQogitaWorker } from "./qogitaWorker.js";
import { handleProductImageActions } from "./productImageActions.js";
import {
  getFragranceNotes,
  getFragranceNotesQueue,
  refreshFragranceNotes,
} from "./deepseekNotesService.js";
import {
  getDescriptionQueue,
  refreshDescriptions,
  clearDescriptions,
} from "./descriptionQueue.js";
import { handleRestProxy } from "./hasuraProxy.js";
import { handlePricingRequest } from "./pricingService.js";
import { handleAromadealAdminRequest } from "./aromadealAdminService.js";

const actionStatuses = {
  "qogita-smart-sync": {
    status: "idle",
    lastRun: null,
    error: null,
    output: "",
  },
  "brand-sync": { status: "idle", lastRun: null, error: null, output: "" },
  "full-database-refresh": {
    status: "idle",
    lastRun: null,
    error: null,
    output: "",
  },
};

function syncProcessEnv(env) {
  if (!globalThis.process) {
    globalThis.process = { env: {} };
  }
  if (!globalThis.process.env) {
    globalThis.process.env = {};
  }
  Object.assign(globalThis.process.env, workerEnv || {}, env || {});
}

function enrichPerfumeObj(p) {
  if (!p) return p;
  // Notes are only trusted when they were generated by DeepSeek or entered
  // manually. The old heuristic fallback invented notes from the name,
  // so it must never be used here.
  const info = p.info && typeof p.info === "object" ? p.info : {};
  const verifiedNotes =
    info.notesVerified === true && info.notes && typeof info.notes === "object"
      ? info.notes
      : null;

  const pick = (...values) => {
    for (const value of values) {
      if (Array.isArray(value) && value.length > 0) return value;
    }
    return [];
  };

  const topRu = pick(verifiedNotes?.ru?.top, verifiedNotes?.en?.top);
  const heartRu = pick(verifiedNotes?.ru?.heart, verifiedNotes?.en?.heart);
  const baseRu = pick(verifiedNotes?.ru?.base, verifiedNotes?.en?.base);
  const topEn = pick(verifiedNotes?.en?.top, topRu);
  const heartEn = pick(verifiedNotes?.en?.heart, heartRu);
  const baseEn = pick(verifiedNotes?.en?.base, baseRu);

  return {
    ...p,
    origin: p.origin || "Ближний Восток",
    originEn: p.originEn || "Middle East",
    topNotes: topRu,
    heartNotes: heartRu,
    baseNotes: baseRu,
    topNotesRu: topRu,
    heartNotesRu: heartRu,
    baseNotesRu: baseRu,
    topNotesEn: topEn,
    heartNotesEn: heartEn,
    baseNotesEn: baseEn,
    notesVerified: Boolean(verifiedNotes),
    notesSource: info.notesSource || p.notesSource || null,
    notesLookup: info.notesLookup || p.notesLookup || null,
  };
}

function completedProductPhoto(perfume) {
  const generation = perfume?.info?.imageGeneration;
  const image = generation?.imageUrl || perfume?.image;
  const isManual = Boolean(perfume?.info?.manual || generation?.manual);
  if (
    generation?.status !== "completed" ||
    (!isGeneratedProductImage(image) && !isManual)
  ) {
    return null;
  }
  return { ...perfume, image, fullCardImage: image };
}

export function isReadyProduct(perfume) {
  return Boolean(completedProductPhoto(perfume));
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS, PATCH, DELETE",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
    },
  });
}

async function serveGeneratedProductImage(request, pathname, env, ctx) {
  const match =
    /^\/assets\/img\/generated-products\/([a-f0-9]{64}(?:-card)?)\.(png|webp)$/.exec(
      pathname,
    );
  if (!match) return null;

  const hash = match[1];
  const baseHash = hash.replace(/-card$/, "");
  const requestedExt = match[2];
  const etag = `W/"${hash}"`;

  // 1. Fast 304 check on client-provided If-None-Match
  const ifNoneMatch = request.headers.get("if-none-match");
  if (
    ifNoneMatch &&
    (ifNoneMatch === etag ||
      ifNoneMatch === hash ||
      ifNoneMatch.includes(hash))
  ) {
    return new Response(null, {
      status: 304,
      headers: {
        "Cache-Control":
          "public, max-age=31536000, s-maxage=31536000, immutable",
        ETag: etag,
        "Access-Control-Allow-Origin": "*",
        Vary: "Accept",
      },
    });
  }

  // 2. Check Cloudflare Edge Cache API (caches.default)
  const cache =
    typeof caches !== "undefined" && caches.default ? caches.default : null;
  const acceptHeader = request.headers.get("accept") || "";
  const supportsWebp = acceptHeader.includes("image/webp");

  const cacheUrl = new URL(request.url);
  if (supportsWebp && requestedExt === "png") {
    cacheUrl.searchParams.set("format", "webp");
  }
  const cacheKey = new Request(cacheUrl.toString(), { method: "GET" });

  if (cache) {
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        return cached;
      }
    } catch {
      // cache match failed, proceed to fetch
    }
  }

  // 3. Try serving from env.ASSETS first if available
  if (env?.ASSETS) {
    try {
      if (supportsWebp) {
        const webpReq = new Request(
          new URL(`/assets/img/generated-products/${hash}.webp`, request.url),
        );
        const webpRes = await env.ASSETS.fetch(webpReq);
        if (webpRes && webpRes.ok) {
          const headers = new Headers(webpRes.headers);
          headers.set("Content-Type", "image/webp");
          headers.set(
            "Cache-Control",
            "public, max-age=31536000, s-maxage=31536000, immutable",
          );
          headers.set("ETag", etag);
          headers.set("Access-Control-Allow-Origin", "*");
          headers.set("Vary", "Accept");
          const finalRes = new Response(webpRes.body, { status: 200, headers });
          if (cache && ctx?.waitUntil) {
            ctx.waitUntil(cache.put(cacheKey, finalRes.clone()));
          }
          return finalRes;
        }
      }

      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes && assetRes.ok) {
        const headers = new Headers(assetRes.headers);
        headers.set(
          "Content-Type",
          requestedExt === "webp" ? "image/webp" : "image/png",
        );
        headers.set(
          "Cache-Control",
          "public, max-age=31536000, s-maxage=31536000, immutable",
        );
        headers.set("ETag", etag);
        headers.set("Access-Control-Allow-Origin", "*");
        headers.set("Vary", "Accept");
        const finalRes = new Response(assetRes.body, {
          status: 200,
          headers,
        });
        if (cache && ctx?.waitUntil) {
          ctx.waitUntil(cache.put(cacheKey, finalRes.clone()));
        }
        return finalRes;
      }
    } catch {
      // fall through to GitHub Raw proxy
    }
  }

  // 4. Fallback: Fetch from GitHub Raw
  try {
    if (supportsWebp) {
      const ghWebpUrl = `https://raw.githubusercontent.com/egorgrebennykov-del/Al-Warda/main/Al-Warda/public/assets/img/generated-products/${baseHash}.webp`;
      const ghWebpRes = await fetch(ghWebpUrl);
      if (ghWebpRes && ghWebpRes.ok) {
        const headers = new Headers(ghWebpRes.headers);
        headers.set("Content-Type", "image/webp");
        headers.set(
          "Cache-Control",
          "public, max-age=31536000, s-maxage=31536000, immutable",
        );
        headers.set("ETag", etag);
        headers.set("Access-Control-Allow-Origin", "*");
        headers.set("Vary", "Accept");
        const finalRes = new Response(ghWebpRes.body, { status: 200, headers });
        if (cache && ctx?.waitUntil) {
          ctx.waitUntil(cache.put(cacheKey, finalRes.clone()));
        }
        return finalRes;
      }
    }

    const rawGithubUrl = `https://raw.githubusercontent.com/egorgrebennykov-del/Al-Warda/main/Al-Warda/public/assets/img/generated-products/${baseHash}.${requestedExt}`;
    const ghResponse = await fetch(rawGithubUrl);
    if (ghResponse && ghResponse.ok) {
      const headers = new Headers(ghResponse.headers);
      headers.set(
        "Content-Type",
        requestedExt === "webp" ? "image/webp" : "image/png",
      );
      headers.set(
        "Cache-Control",
        "public, max-age=31536000, s-maxage=31536000, immutable",
      );
      headers.set("ETag", etag);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("Vary", "Accept");
      const finalRes = new Response(ghResponse.body, { status: 200, headers });
      if (cache && ctx?.waitUntil) {
        ctx.waitUntil(cache.put(cacheKey, finalRes.clone()));
      }
      return finalRes;
    }
  } catch {
    // fall through
  }

  return new Response("Not found", { status: 404 });
}

export default {
  async fetch(request, env, ctx) {
    try {
      syncProcessEnv(env);

      if (request.method.toUpperCase() === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS, PATCH, DELETE",
            "Access-Control-Allow-Headers":
              "Content-Type, Authorization, apikey",
          },
        });
      }

      const urlObj = new URL(request.url);
      const { pathname } = urlObj;
      const method = request.method.toUpperCase();

      // PostgREST-style data layer (Supabase /rest/v1/*) translated to Nhost
      // Hasura GraphQL. Admin secret stays server-side; never sent to browser.
      // Also accept /api/rest/v1/* — the /api/* asset route reliably reaches
      // the Worker (see wrangler.jsonc run_worker_first).
      if (
        pathname.startsWith("/rest/v1/") ||
        pathname.startsWith("/api/rest/v1/")
      ) {
        const hasAuth = Boolean(request.headers.get("authorization"));
        const edgeCache =
          method === "GET" &&
          !hasAuth &&
          typeof caches !== "undefined" &&
          caches.default
            ? caches.default
            : null;
        const edgeCacheKey = edgeCache
          ? new Request(request.url, { method: "GET" })
          : null;

        if (edgeCache && edgeCacheKey) {
          try {
            const cached = await edgeCache.match(edgeCacheKey);
            if (cached) {
              const hitHeaders = new Headers(cached.headers);
              hitHeaders.set("X-Worker-Edge-Cache", "HIT");
              return new Response(cached.body, {
                status: cached.status,
                headers: hitHeaders,
              });
            }
          } catch {
            // ignore edge cache match error
          }
        }

        const restResponse = await handleRestProxy(request, env);
        if (
          edgeCache &&
          edgeCacheKey &&
          restResponse &&
          restResponse.status === 200 &&
          (restResponse.headers.get("cache-control") || "").includes("public")
        ) {
          if (ctx?.waitUntil) {
            ctx.waitUntil(edgeCache.put(edgeCacheKey, restResponse.clone()));
          }
        }
        return restResponse;
      }

      if (method === "GET" && pathname === "/health") {
        return jsonResponse({ ok: true, store: "Al-Warda Parfumes" });
      }

      if (method === "GET" && pathname === "/api/fragrance-notes") {
        return getFragranceNotes(request, env);
      }
      if (
        method === "GET" &&
        pathname === "/api/admin/fragrance-notes/misses"
      ) {
        return getFragranceNotesQueue(request, env);
      }
      if (
        method === "POST" &&
        pathname === "/api/admin/fragrance-notes/refresh"
      ) {
        return refreshFragranceNotes(request, env);
      }

      if (method === "GET" && pathname === "/api/admin/descriptions/misses") {
        return getDescriptionQueue(request, env);
      }
      if (method === "POST" && pathname === "/api/admin/descriptions/refresh") {
        return refreshDescriptions(request, env);
      }
      if (method === "POST" && pathname === "/api/admin/descriptions/clear") {
        return clearDescriptions(request, env);
      }

      if (method === "GET" && pathname === "/api/geo") {
        const country = String(
          request.cf?.country ||
            request.headers.get("cf-ipcountry") ||
            "",
        )
          .trim()
          .toUpperCase();
        return jsonResponse({ country });
      }

      if (method === "GET" && pathname === "/api/admin/product-images/status") {
        return getProductImageQueueStatus(request, env);
      }
      if (pathname.startsWith("/api/admin/gpu-generation/")) {
        return jsonResponse({
          ok: true,
          isCloudflare: true,
          isRunning: false,
          environment: {
            hasLocalPython: false,
            hasUpscaylGpu: false,
            message: "Cloudflare edge worker runtime. GPU generation connects to local machine runner.",
          },
        });
      }
      if (
        (method === "POST" || method === "DELETE") &&
        pathname === "/api/admin/product-images/failed"
      ) {
        return deleteFailedProductItems(request, env);
      }
      if (
        method === "POST" &&
        pathname === "/api/admin/product-images/requeue"
      ) {
        return requeueFailedProductItems(request, env);
      }
      if (
        method === "POST" &&
        pathname === "/api/admin/product-images/mark-failed"
      ) {
        const res = await markProductItemsFailed(request, env);
        if (res.ok) {
          const payload = await res.json().catch(() => null);
          if (payload && Array.isArray(payload.ids) && payload.ids.length > 0) {
            const cookie = request.headers.get("cookie") || "";
            const dispatchAction = async () => {
              try {
                const actionReq = new Request(
                  new URL("/api/admin/product-images/actions", request.url),
                  {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      ...(cookie ? { cookie } : {}),
                    },
                    body: JSON.stringify({
                      action: "start",
                      count: payload.ids.length,
                      account: "auto",
                      regenerateCompleted: false,
                    }),
                  },
                );
                await handleProductImageActions(actionReq, env);
              } catch {
                // ignore if a workflow run is already active; autoRegenerate=true queues it
              }
            };
            if (ctx?.waitUntil) {
              ctx.waitUntil(dispatchAction());
            } else {
              void dispatchAction();
            }
            return jsonResponse({ ...payload, regenerationStarted: true }, res.status);
          }
          return jsonResponse(payload || { ok: true }, res.status);
        }
        return res;
      }
      if (
        method === "POST" &&
        pathname === "/api/admin/product-images/unmark-failed"
      ) {
        return unmarkProductItemsFailed(request, env);
      }
      if (
        method === "POST" &&
        pathname === "/api/admin/product-images/manual-save"
      ) {
        return saveManualProductItem(request, env);
      }
      if (method === "GET" && pathname === "/api/admin/products") {
        return getAllAdminProducts(request, env);
      }
      if (
        (method === "DELETE" || method === "POST") &&
        (pathname === "/api/admin/products/delete" ||
          pathname === "/api/admin/products")
      ) {
        return deleteAdminProducts(request, env);
      }
      if (pathname === "/api/admin/settings" && method === "GET")
        return getSiteSettings(request, env);
      if (pathname === "/api/admin/settings" && method === "POST")
        return saveSiteSettings(request, env);
      if (pathname === "/api/admin/product-images/actions") {
        return handleProductImageActions(request, env);
      }

      if (
        pathname.startsWith("/api/qogita/") &&
        pathname !== "/api/qogita/arabian-perfumes"
      ) {
        return handleQogitaWorker(request, env);
      }

      if (pathname.startsWith("/api/admin/aromadeal")) {
        const aromaResp = await handleAromadealAdminRequest(request, env, urlObj);
        if (aromaResp) return aromaResp;
      }

      if (
        pathname.startsWith("/api/admin/pricing") ||
        pathname.startsWith("/api/pricing/")
      ) {
        const pricingResponse = await handlePricingRequest(request, env, urlObj);
        if (pricingResponse) return pricingResponse;
      }

      if (method === "POST" && pathname === "/api/warmup") {
        return jsonResponse({ ready: true });
      }

      if (method === "GET" && pathname === "/api/product-image") {
        const gtin =
          urlObj.searchParams.get("gtin") || urlObj.searchParams.get("id");
        if (!gtin) return new Response("Missing gtin", { status: 400 });
        return env.ASSETS.fetch(
          new Request(new URL(`/assets/img/products/${gtin}.jpg`, request.url)),
        );
      }

      if (method === "GET" && pathname === "/api/transparent-image") {
        const targetUrl = urlObj.searchParams.get("url");
        if (!targetUrl) return new Response("Missing url", { status: 400 });
        const cache =
          typeof caches !== "undefined" && caches.default
            ? caches.default
            : null;
        const cacheKey = new Request(request.url, { method: "GET" });
        if (cache) {
          try {
            const cached = await cache.match(cacheKey);
            if (cached) return cached;
          } catch {
            // ignore cache match error
          }
        }
        try {
          const upstream = await fetch(targetUrl, {
            headers: {
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
            },
          });
          const headers = new Headers(upstream.headers);
          headers.set("Access-Control-Allow-Origin", "*");
          headers.set(
            "Cache-Control",
            "public, max-age=31536000, s-maxage=31536000, immutable",
          );
          const finalRes = new Response(upstream.body, {
            status: upstream.status,
            headers,
          });
          if (cache && ctx?.waitUntil && upstream.ok) {
            ctx.waitUntil(cache.put(cacheKey, finalRes.clone()));
          }
          return finalRes;
        } catch (e) {
          return new Response(e.message, { status: 502 });
        }
      }

      // Blazo Delivery Quote API
      if ((method === "POST" || method === "GET") && pathname === "/api/delivery/quote") {
        try {
          const body =
            method === "POST"
              ? await request.json().catch(() => ({}))
              : Object.fromEntries(urlObj.searchParams.entries());
          const blazoConfig = await fetchBlazoStoreShippingConfig({
            apiUrl: env?.BLAZO_API_URL || workerEnv?.BLAZO_API_URL || BLAZO_API_URL,
            storeId: env?.BLAZO_STORE_ID || workerEnv?.BLAZO_STORE_ID || BLAZO_STORE_ID,
            appSecret: env?.BLAZO_APP_SECRET || workerEnv?.BLAZO_APP_SECRET || "",
          });
          const quote = calculateBlazoShippingQuote({
            country: body?.country || "",
            countryIso: body?.countryIso || "",
            city: body?.city || "",
            street: body?.street || "",
            methodId: body?.methodId || "",
            subtotalEur: Number(body?.subtotalEur || 0),
            blazoConfig,
          });
          return jsonResponse(quote);
        } catch (err) {
          return jsonResponse({ error: err.message }, 500);
        }
      }

      // Stocks API (Supabase proxy / fallback)
      if (
        method === "GET" &&
        (pathname === "/api/stocks" ||
          pathname === "/api/qogita/arabian-perfumes" ||
          pathname === "/api/dropship-perfumes")
      ) {
        const q = urlObj.searchParams.get("q")?.toLowerCase();
        let list = cachedArabianPerfumes.filter(isReadyProduct);
        if (q) {
          list = list.filter(
            (p) =>
              p.name?.toLowerCase().includes(q) ||
              p.brand?.toLowerCase().includes(q),
          );
        }
        const limitRaw = urlObj.searchParams.get("limit");
        const offsetRaw = urlObj.searchParams.get("offset");
        const allRaw = urlObj.searchParams.get("all") === "1";
        const limit =
          limitRaw && /^\d+$/.test(limitRaw)
            ? Math.min(parseInt(limitRaw, 10), 300)
            : 96;
        const offset =
          offsetRaw && /^\d+$/.test(offsetRaw)
            ? Math.max(parseInt(offsetRaw, 10), 0)
            : 0;
        const sliced = allRaw ? list : list.slice(offset, offset + limit);
        // Never leak invented note pyramids from the cached catalog: enrichPerfumeObj
        // keeps only notes generated by DeepSeek or entered manually.
        return jsonResponse({
          count: list.length,
          results: sliced.map((p) =>
            completedProductPhoto(enrichPerfumeObj(p)),
          ),
          limit: allRaw ? list.length : limit,
          offset: allRaw ? 0 : offset,
          all: allRaw,
        });
      }

      // Perfume list API
      if (method === "GET" && pathname === "/api/perfumes") {
        const q = urlObj.searchParams.get("q")?.toLowerCase();
        let list = cachedArabianPerfumes.filter(isReadyProduct);
        if (q) {
          list = list.filter(
            (p) =>
              p.name?.toLowerCase().includes(q) ||
              p.brand?.toLowerCase().includes(q),
          );
        }
        return jsonResponse({
          perfumes: list.map((p) => completedProductPhoto(enrichPerfumeObj(p))),
        });
      }

      // Single perfume details API (supports direct ID, slug, or SEO URL with name)
      if (method === "GET" && pathname.startsWith("/api/perfumes/")) {
        const rawParam = decodeURIComponent(
          pathname.replace("/api/perfumes/", ""),
        )
          .toLowerCase()
          .trim();
        let p = cachedArabianPerfumes
          .filter(isReadyProduct)
          .find(
            (x) =>
              x.id?.toLowerCase() === rawParam ||
              x.slug?.toLowerCase() === rawParam,
          );
        if (!p) {
          const trailingDropship = rawParam.match(/(dropship-\d+)$/i);
          if (trailingDropship) {
            p = cachedArabianPerfumes
              .filter(isReadyProduct)
              .find((x) => x.id?.toLowerCase() === trailingDropship[1]);
          }
        }
        if (!p) {
          const trailingNum = rawParam.match(/-(\d+)$/);
          if (trailingNum) {
            p = cachedArabianPerfumes
              .filter(isReadyProduct)
              .find((x) => x.id === trailingNum[1]);
          }
        }
        if (!p) {
          const letters = rawParam.replace(/[^a-z0-9]/g, "");
          p = cachedArabianPerfumes.filter(isReadyProduct).find((x) => {
            const xLetters = (x.name || "")
              .toLowerCase()
              .replace(/[^a-z0-9]/g, "");
            return (
              xLetters &&
              (letters === xLetters ||
                letters.includes(xLetters) ||
                xLetters.includes(letters))
            );
          });
        }
        if (p) return jsonResponse(completedProductPhoto(enrichPerfumeObj(p)));
        return jsonResponse({ error: "Not found" }, 404);
      }

      // AI Concierge Chat (Yasmin)
      if (
        method === "POST" &&
        (pathname === "/api/warda-chat" || pathname === "/api/warda-chat")
      ) {
        try {
          const body = await request.json().catch(() => ({}));
          const isSse = request.headers
            .get("accept")
            ?.includes("text/event-stream");

          if (isSse) {
            const encoder = new TextEncoder();
            const { readable, writable } = new TransformStream();
            const writer = writable.getWriter();

            const streamPromise = (async () => {
              try {
                const onStatus = async (status) => {
                  await writer.write(
                    encoder.encode(
                      `data: ${JSON.stringify({ type: "status", status })}\n\n`,
                    ),
                  );
                };
                const result = await processWardaChat({ ...body, onStatus });
                await writer.write(
                  encoder.encode(
                    `data: ${JSON.stringify({ type: "result", ...result })}\n\n`,
                  ),
                );
                await writer.write(encoder.encode("data: [DONE]\n\n"));
              } catch (err) {
                await writer.write(
                  encoder.encode(
                    `data: ${JSON.stringify({ type: "error", error: err.message })}\n\n`,
                  ),
                );
              } finally {
                await writer.close();
              }
            })();

            if (ctx?.waitUntil) ctx.waitUntil(streamPromise);

            return new Response(readable, {
              headers: {
                "Content-Type": "text/event-stream; charset=utf-8",
                "Cache-Control": "no-cache",
                Connection: "keep-alive",
                "Access-Control-Allow-Origin": "*",
              },
            });
          }

          const result = await processWardaChat(body);
          return jsonResponse(result);
        } catch (err) {
          return jsonResponse(
            {
              error: "Yasmin assistant failed to respond",
              message: err.message,
            },
            500,
          );
        }
      }

      if (
        method === "POST" &&
        (pathname === "/api/warda-translate" ||
          pathname === "/api/warda-translate")
      ) {
        try {
          const body = await request.json().catch(() => ({}));
          const result = await translateWardaDialog({
            messages: body?.messages,
            targetLanguage: body?.targetLanguage,
          });
          return jsonResponse(result);
        } catch (err) {
          return jsonResponse({ translations: [], error: err.message }, 500);
        }
      }

      if (method === "POST" && pathname === "/api/translate-announcement") {
        try {
          const body = await request.json().catch(() => ({}));
          const result = await translateAnnouncementText({ text: body?.text });
          return jsonResponse(result);
        } catch (err) {
          return jsonResponse({ error: err.message }, 500);
        }
      }

      if (method === "POST" && pathname === "/api/translate-inquiry") {
        try {
          const body = await request.json().catch(() => ({}));
          const result = await translateInquiryMessage({
            text: body?.text,
            targetLang: body?.targetLang || "auto",
            uiLanguage: body?.uiLanguage || "ru",
          });
          return jsonResponse(result);
        } catch (err) {
          return jsonResponse({ error: err.message }, 500);
        }
      }

      if (method === "POST" && pathname === "/api/enrich-perfume") {
        try {
          const body = await request.json().catch(() => ({}));
          const result = await enrichPerfumeWithAI(body || {});
          return jsonResponse(result);
        } catch (err) {
          return jsonResponse({ error: err.message }, 500);
        }
      }

      if (method === "POST" && pathname === "/api/filter-inquiry-message") {
        try {
          const body = await request.json().catch(() => ({}));
          const { text, language } = body || {};
          const result = await filterInquiryMessageWithAI({ text, language });
          return jsonResponse(result);
        } catch (err) {
          return jsonResponse({ allowed: false, message: err.message }, 500);
        }
      }

      if (method === "POST" && pathname === "/api/email/send") {
        return handleEmailSendRoute(request, env, jsonResponse);
      }

      if (method === "POST" && pathname === "/api/email/test") {
        return handleEmailTestRoute(request, env, jsonResponse);
      }

      if (method === "POST" && pathname === "/api/send-inquiry-email") {
        try {
          const body = await request.json().catch(() => ({}));
          const { to, userName, subject, text, adminName } = body || {};
          if (!to || !text) {
            return jsonResponse(
              { error: "Missing required fields: to, text" },
              400,
            );
          }
          const result = await sendGuestInquiryEmail({
            to,
            userName,
            subject,
            text,
            adminName,
            env,
          });
          return jsonResponse({ success: true, result });
        } catch (err) {
          return jsonResponse(
            { error: "Failed to send inquiry email", message: err.message },
            500,
          );
        }
      }

      if (method === "GET" && pathname === "/api/actions-status") {
        return jsonResponse({ actions: actionStatuses });
      }

      if (pathname.startsWith("/api/")) {
        return jsonResponse({ error: "Endpoint not found" }, 404);
      }

      if (
        /^\/assets\/img\/generated-products\/[a-f0-9]{64}(?:-card)?\.(png|webp)$/.test(
          pathname,
        )
      ) {
        const generatedRes = await serveGeneratedProductImage(
          request,
          pathname,
          env,
          ctx,
        );
        if (generatedRes) return generatedRes;
      }

      // SEO: /robots.txt (never SPA fallback)
      if ((method === "GET" || method === "HEAD") && pathname === "/robots.txt") {
        const headers = new Headers({
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
        });
        applySecurityHeaders(headers);
        return new Response(method === "HEAD" ? null : ROBOTS_TXT_BODY, {
          status: 200,
          headers,
        });
      }

      // SEO: Dynamic /sitemap.xml with all canonical public routes + in-stock products
      if ((method === "GET" || method === "HEAD") && pathname === "/sitemap.xml") {
        const xml = await buildDynamicSitemapXml(env);
        const headers = new Headers({
          "Content-Type": "application/xml; charset=utf-8",
          "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        });
        applySecurityHeaders(headers);
        return new Response(method === "HEAD" ? null : xml, {
          status: 200,
          headers,
        });
      }

      // Static assets & SPA fallback with proper 404 status codes
      if (env?.ASSETS) {
        let response = await env.ASSETS.fetch(request);
        let rawContentType = response?.headers?.get("Content-Type") || "";
        let isHtml = rawContentType.includes("text/html");

        // Missing static file (image, css, js, etc.) must return 404, never HTML SPA fallback
        if (STATIC_ASSET_EXT_RE.test(pathname) && (isHtml || !response?.ok)) {
          const headers = new Headers({
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store",
          });
          applySecurityHeaders(headers);
          return new Response("Not found", { status: 404, headers });
        }

        // If ASSETS returned 404 for a non-extension route, fetch /index.html as SPA shell
        if ((!response || !response.ok) && !STATIC_ASSET_EXT_RE.test(pathname)) {
          response = await env.ASSETS.fetch(
            new Request(new URL("/index.html", request.url), { method: "GET" }),
          );
          rawContentType = response?.headers?.get("Content-Type") || "text/html; charset=utf-8";
          isHtml = true;
        }

        if (response && response.ok) {
          const headers = new Headers(response.headers);
          if (pathname.startsWith("/assets/")) {
            headers.set("Cache-Control", "public, max-age=31536000, immutable");
          } else if (isHtml) {
            headers.set("Cache-Control", "public, max-age=0, must-revalidate");
          } else {
            headers.set(
              "Cache-Control",
              "public, max-age=604800, stale-while-revalidate=86400",
            );
          }
          applySecurityHeaders(headers, { includeCsp: isHtml });

          if (!isHtml) {
            return new Response(response.body, {
              status: response.status,
              statusText: response.statusText,
              headers,
            });
          }

          // HTML SPA response: determine real HTTP status (200 vs 404), noindex, and product SSR meta
          const productMatch = /^\/(?:perfume|book)\/([^/]+)\/?$/i.exec(pathname);
          let finalStatus = KNOWN_SPA_ROUTE_RE.test(pathname) ? 200 : 404;
          let htmlBody = await response.text();

          if (productMatch) {
            const product = await fetchProductForSeo(productMatch[1], env);
            const nhostCfg = resolveNhostConfig(env);
            if (product && product.in_stock !== false && !product.info?.googleTrends?.hiddenFromSite) {
              htmlBody = injectProductSeoIntoHtml(htmlBody, product, pathname);
            } else if (product === null && nhostCfg.graphqlUrl && nhostCfg.adminSecret) {
              finalStatus = 404;
            }
          }

          if (finalStatus === 200) {
            const initialAnns = await fetchInitialSmallAnnouncements(env);
            if (Array.isArray(initialAnns)) {
              const safeJson = JSON.stringify(initialAnns).replace(/</g, "\\u003c");
              htmlBody = htmlBody.replace(
                /<\/head>/i,
                `  <script>window.__WARDA_INITIAL_ANNOUNCEMENTS__=${safeJson};</script>\n  </head>`,
              );
            }
          }

          if (finalStatus === 404 || NOINDEX_ROUTE_RE.test(pathname)) {
            headers.set("X-Robots-Tag", "noindex, nofollow");
          }

          return new Response(method === "HEAD" ? null : htmlBody, {
            status: finalStatus,
            headers,
          });
        }
        return response;
      }

      return new Response("Not found", { status: 404 });
    } catch (err) {
      console.error("Worker unhandled fetch error:", err);
      return jsonResponse(
        {
          error: err?.message || "Internal server error",
          code: "INTERNAL_SERVER_ERROR",
        },
        500,
      );
    }
  },

  async scheduled(_event, env) {
    const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
    if (!graphqlUrl || !adminSecret) return;

    try {
      const listRes = await fetch(graphqlUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hasura-admin-secret": adminSecret,
        },
        body: JSON.stringify({
          query: `query PruneInquiries { inquiries { id chat } }`,
        }),
      });
      if (!listRes.ok) return;
      const listJson = await listRes.json().catch(() => null);
      const rows = listJson?.data?.inquiries;
      if (!Array.isArray(rows) || rows.length === 0) return;

      const nowMs = Date.now();
      for (const row of rows) {
        if (!row?.id || !Array.isArray(row.chat) || row.chat.length === 0) {
          continue;
        }
        const { messages: pruned, removedCount } = pruneExpiredMessages(
          row.chat,
          { nowMs },
        );
        if (removedCount === 0) continue;

        await fetch(graphqlUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-hasura-admin-secret": adminSecret,
          },
          body: JSON.stringify({
            query: `mutation UpdateInquiryChat($id: uuid!, $chat: jsonb!) {
              update_inquiries_by_pk(pk_columns: { id: $id }, _set: { chat: $chat }) { id }
            }`,
            variables: { id: row.id, chat: pruned },
          }),
        }).catch(() => {});
      }
    } catch (err) {
      console.warn("Scheduled 30-day inquiry retention cleanup failed:", err);
    }
  },
};
