import workerEnv from "./workerEnv.js";
import {
  calculateBlazoShippingQuote,
  fetchBlazoStoreShippingConfig,
  normalizeDeliveryCountryCode,
  BLAZO_API_URL,
  BLAZO_STORE_ID,
} from "../utils/blazoDelivery.js";
import {
  COSMETICS_STATUS,
  evaluateCosmeticsCompliance,
} from "../utils/cosmeticsCompliance.js";
import {
  OPERATOR_CONFIG,
  evaluateLaunchReadiness,
  isDestinationCountryAllowed,
} from "../src/data/operatorConfig.js";
import { isGeneratedProductImage } from "../utils/generatedProductImage.js";
import { pruneExpiredMessages } from "../utils/messageRetention.js";
import { normalizeAnnouncement } from "../utils/announcements.js";
import { injectLegalSsrIntoHtml } from "./legalSsrHtml.js";
import {
  getPayPalConfig,
  createPayPalOrder,
  capturePayPalOrder,
  refundPayPalCapture,
  verifyPayPalWebhookSignature,
} from "./paypalService.js";
import {
  GOOGLE_OAUTH_COOKIE_NAME,
  checkStateMatches,
  consumeOAuthStateReplayGuard,
  createGoogleAuthRequest,
  exchangeGoogleAuthCode,
  extractGoogleMetaFromAdresses,
  getGoogleOAuthConfig,
  mergeGoogleMetaIntoAdresses,
  parseCookieHeaderValue,
  verifyGoogleIdToken,
  verifyOAuthStatePayload,
} from "./googleAuthService.js";
import {
  listDeliveryPoints,
  verifyDeliveryPoint,
  validateCourierAddress,
  resolveAndValidateOrderDelivery,
} from "./deliveryPointsService.js";
import { buildAromadealAddToCartUrl } from "../utils/aromadealProductUrls.js";

const SITE_ORIGIN = "https://al-warda.egor-grebennykov.workers.dev";

const ROBOTS_TXT_BODY = `User-agent: *
Allow: /
Allow: /llms.txt
Allow: /llms-full.txt
Allow: /catalog.json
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

User-agent: GPTBot
Allow: /
Disallow: /privileged
Disallow: /admin
Disallow: /api/

User-agent: OAI-SearchBot
Allow: /
Disallow: /privileged
Disallow: /admin
Disallow: /api/

User-agent: ChatGPT-User
Allow: /
Disallow: /privileged
Disallow: /admin
Disallow: /api/

User-agent: ClaudeBot
Allow: /
Disallow: /privileged
Disallow: /admin
Disallow: /api/

User-agent: PerplexityBot
Allow: /
Disallow: /privileged
Disallow: /admin
Disallow: /api/

User-agent: Google-Extended
Allow: /
Disallow: /privileged
Disallow: /admin
Disallow: /api/

Sitemap: ${SITE_ORIGIN}/sitemap.xml
`;

const LLMS_TXT_BODY = `# Al-Warda Parfumes

> Online boutique offering authentic, factory-sealed Arabian and niche luxury fragrances (full-size bottles, official discovery/gift sets, and official manufacturer samples). Target launch markets: Bulgaria (BG), Romania (RO), and Greece (GR).

## Machine-Readable Endpoints for AI & Agents
- [Full Markdown Catalog & Store Guide (llms-full.txt)](${SITE_ORIGIN}/llms-full.txt): Complete live catalog of in-stock perfumes with brands, prices, verified olfactory notes, direct URLs, and store policies.
- [Public JSON Catalog (catalog.json)](${SITE_ORIGIN}/catalog.json): Structured JSON feed of visible products, brands, prices, and verified notes.
- [XML Sitemap (sitemap.xml)](${SITE_ORIGIN}/sitemap.xml): Full list of indexable storefront and product URLs.

## Catalog & Key Pages
- [Home](${SITE_ORIGIN}/): Featured fragrance families, bestsellers, and frequently asked questions.
- [Full Catalog](${SITE_ORIGIN}/featured): Filterable catalog of Arabian perfumes by brand, scent family, and verified olfactory notes.
- [Discovery & Gift Sets](${SITE_ORIGIN}/sets): Official brand gift sets and manufacturer sample sets.
- [About Al-Warda](${SITE_ORIGIN}/about): Brand story and authenticity commitment.

## Brands Featured
Lattafa, Armaf, Afnan, Rasasi, Al Haramain, Swiss Arabian, Ajmal, Amouage, Maison Alhambra, Ahmed Al Maghribi, Ard Al Zaafaran.

## Legal & Customer Policies
- [Terms and Conditions](${SITE_ORIGIN}/terms)
- [Privacy Policy](${SITE_ORIGIN}/privacy-policy)
- [Cookie Policy](${SITE_ORIGIN}/cookie-policy)
- [Returns and Refunds](${SITE_ORIGIN}/returns-refunds)
- [Shipping and Delivery](${SITE_ORIGIN}/shipping)
- [Legal Information](${SITE_ORIGIN}/legal-information)
- [Contact](${SITE_ORIGIN}/contact)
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
  { path: "/terms", changefreq: "monthly", priority: "0.4" },
  { path: "/privacy-policy", changefreq: "monthly", priority: "0.4" },
  { path: "/cookie-policy", changefreq: "monthly", priority: "0.4" },
  { path: "/returns-refunds", changefreq: "monthly", priority: "0.4" },
  { path: "/shipping", changefreq: "monthly", priority: "0.4" },
  { path: "/legal-information", changefreq: "monthly", priority: "0.4" },
  { path: "/contact", changefreq: "monthly", priority: "0.4" },
];

const STATIC_ASSET_EXT_RE =
  /\.(?:png|jpe?g|webp|gif|svg|ico|css|js|mjs|map|woff2?|ttf|eot|json|txt|xml|webmanifest)$/i;

const NOINDEX_ROUTE_RE =
  /^\/(?:login|signup|join|profile|orders|cart|favorites|checkout|privileged|admin|verify-email|404)(?:\/|$)/i;

const KNOWN_SPA_ROUTE_RE =
  /^\/(?:$|featured|shop|sets|try-and-discover|discovery|discount|new|about|testimonial|reviews|contacts|contact|terms|privacy-policy|cookie-policy|returns-refunds|shipping|legal-information|search(?:\/.*)?|perfume(?:\/[^/]+)?|book(?:\/[^/]+)?|cart|favorites|checkout|login|signup|join|profile|orders|privileged|admin(?:\/.*)?|verify-email)\/?$/i;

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
        "https://jopiirogydgupiwqiwac.graphql.eu-central-1.nhost.run/v1",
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
  const trailingIdMatch = /-(\d+)$/.exec(clean);
  const numericId = /^\d+$/.test(clean)
    ? Number(clean)
    : trailingIdMatch
      ? Number(trailingIdMatch[1])
      : null;

  try {
    const res = await fetch(graphqlUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-hasura-admin-secret": adminSecret,
      },
      body: JSON.stringify({
        query: numericId
          ? `query SeoProduct($slug: String!, $id: bigint!) {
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

function extractVerifiedNotesSummary(info) {
  if (!info || info.notesVerified !== true) return null;
  const notesObj = info.notes || info.fragranceNotes || info.pyramid || null;
  if (!notesObj || typeof notesObj !== "object") return null;
  const pick = (bucket) => {
    const raw = bucket?.en || bucket;
    if (Array.isArray(raw)) return raw.map((x) => String(x || "").trim()).filter(Boolean);
    if (typeof raw === "string") return raw.split(",").map((x) => x.trim()).filter(Boolean);
    return [];
  };
  const top = pick(notesObj.top || notesObj.topNotes);
  const heart = pick(notesObj.heart || notesObj.middle || notesObj.heartNotes);
  const base = pick(notesObj.base || notesObj.baseNotes);
  if (top.length === 0 && heart.length === 0 && base.length === 0) return null;
  return { top, heart, base };
}

function buildPublicProductPath(row) {
  const rawSlug = String(row?.slug || "").trim();
  const id = row?.id != null ? String(row.id) : "";
  if (rawSlug && id && !rawSlug.endsWith(`-${id}`)) {
    return `/perfume/${encodeURIComponent(`${rawSlug}-${id}`)}`;
  }
  return `/perfume/${encodeURIComponent(rawSlug || id)}`;
}

async function fetchPublicAiCatalog(env, { limit = 600 } = {}) {
  const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
  if (!graphqlUrl || !adminSecret) return [];
  try {
    const res = await fetch(graphqlUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-hasura-admin-secret": adminSecret,
      },
      body: JSON.stringify({
        query: `query PublicAiCatalog($limit: Int!) {
          stocks(where: { in_stock: { _eq: true } }, order_by: { id: asc }, limit: $limit) {
            id slug name title brand category price currency description in_stock info
          }
        }`,
        variables: { limit },
      }),
    });
    if (!res.ok) return [];
    const json = await res.json().catch(() => null);
    const rows = json?.data?.stocks || [];
    const out = [];
    for (const row of rows) {
      const info = row?.info || {};
      if (info?.imageGeneration?.status !== "completed") continue;
      if (info?.googleTrends?.hiddenFromSite === true) continue;
      const name = String(row.title || row.name || "").trim();
      if (!name) continue;
      const rawPrice = Number(row.price || 0);
      const retailPrice = calculateDefaultRetailPriceEur(rawPrice) || rawPrice;
      const verifiedNotes = extractVerifiedNotesSummary(info);
      out.push({
        id: row.id,
        name,
        brand: String(row.brand || "").trim() || "Al-Warda",
        category: String(row.category || "").trim() || "Fragrance",
        priceEur: Number(Number(retailPrice || 0).toFixed(2)),
        currency: "EUR",
        inStock: row.in_stock !== false,
        url: `${SITE_ORIGIN}${buildPublicProductPath(row)}`,
        path: buildPublicProductPath(row),
        description: String(row.description || "").trim().slice(0, 320),
        ...(verifiedNotes ? { verifiedNotes } : {}),
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function buildLlmsFullTxt(env) {
  const items = await fetchPublicAiCatalog(env, { limit: 600 });
  const brands = [...new Set(items.map((i) => i.brand).filter(Boolean))].sort();
  const lines = [
    "# Al-Warda Parfumes — Full AI & LLM Store Index",
    "",
    `> Website: ${SITE_ORIGIN}`,
    `> Operator: ${OPERATOR_CONFIG.legalName} (${OPERATOR_CONFIG.legalForm})`,
    `> Contact: ${OPERATOR_CONFIG.contactEmail} | ${OPERATOR_CONFIG.phone}`,
    `> Address: ${OPERATOR_CONFIG.postalAddress}`,
    "> Target Delivery Markets: Bulgaria (BG), Romania (RO), Greece (GR). Hungary (HU) is currently disabled.",
    "> Payment Method: PayPal Business (no Cash on Delivery).",
    "> Authenticity: Only original, factory-sealed full-size bottles, official discovery/gift sets, and official manufacturer samples. No decants.",
    "> Consumer Rights: 14-day EU statutory right of withdrawal (subject to narrow Art. 16(e) sealed-cosmetics hygiene exception if unsealed after delivery) and 2-year statutory legal guarantee.",
    "",
    "## Key Pages",
    `- Home: ${SITE_ORIGIN}/`,
    `- Full Catalog: ${SITE_ORIGIN}/featured`,
    `- Discovery & Gift Sets: ${SITE_ORIGIN}/sets`,
    `- About: ${SITE_ORIGIN}/about`,
    `- Public JSON Catalog: ${SITE_ORIGIN}/catalog.json`,
    `- Terms: ${SITE_ORIGIN}/terms`,
    `- Privacy Policy: ${SITE_ORIGIN}/privacy-policy`,
    `- Cookie Policy: ${SITE_ORIGIN}/cookie-policy`,
    `- Returns & Refunds: ${SITE_ORIGIN}/returns-refunds`,
    `- Shipping: ${SITE_ORIGIN}/shipping`,
    `- Legal Information: ${SITE_ORIGIN}/legal-information`,
    `- Contact: ${SITE_ORIGIN}/contact`,
    "",
    `## Available Brands (${brands.length})`,
    brands.length > 0 ? brands.join(", ") : "Lattafa, Armaf, Afnan, Rasasi, Al Haramain, Swiss Arabian, Ajmal, Amouage, Maison Alhambra",
    "",
    `## Live In-Stock Fragrance Catalog (${items.length} products)`,
  ];

  for (const item of items) {
    const notesParts = [];
    if (item.verifiedNotes?.top?.length) notesParts.push(`Top: ${item.verifiedNotes.top.join(", ")}`);
    if (item.verifiedNotes?.heart?.length) notesParts.push(`Heart: ${item.verifiedNotes.heart.join(", ")}`);
    if (item.verifiedNotes?.base?.length) notesParts.push(`Base: ${item.verifiedNotes.base.join(", ")}`);
    const notesStr = notesParts.length > 0 ? ` | Verified Notes: ${notesParts.join("; ")}` : "";
    lines.push(
      `- [${item.name}](${item.url}) — Brand: ${item.brand} | Price: €${item.priceEur.toFixed(2)} EUR | Category: ${item.category}${notesStr}`,
    );
  }

  return `${lines.join("\n")}\n`;
}

function injectCatalogOrAboutSsrIntoHtml(html, pathname, items = []) {
  const cleanPath = String(pathname || "").replace(/\/+$/, "") || "/";
  if (cleanPath === "/about") {
    const aboutMain = `<main class="warda-ssr-fallback" style="max-width:960px;margin:0 auto;padding:2rem;color:#f7ede2;">
      <h1>About Al-Warda Parfumes</h1>
      <p>Al-Warda Parfumes is an online luxury Arabian and niche fragrance boutique focused on Bulgaria, Romania, and Greece. We offer only 100% original, factory-sealed full-size bottles, official discovery/gift sets, and official manufacturer samples — never decants.</p>
      <p>Operator: ${escapeHtmlAttr(OPERATOR_CONFIG.legalName)} | Contact: ${escapeHtmlAttr(OPERATOR_CONFIG.contactEmail)} | ${escapeHtmlAttr(OPERATOR_CONFIG.phone)}</p>
      <p><a href="/featured">Browse Full Catalog</a> | <a href="/sets">Discovery &amp; Gift Sets</a> | <a href="/legal-information">Legal Information</a></p>
    </main>`;
    return html
      .replace(/<title>[^<]*<\/title>/i, "<title>About Al-Warda Parfumes</title>")
      .replace(/<main\s+class="warda-ssr-fallback"[\s\S]*?<\/main>/i, aboutMain);
  }

  if (cleanPath === "/featured" || cleanPath === "/shop" || cleanPath === "/sets") {
    const isSets = cleanPath === "/sets";
    const filtered = isSets
      ? items.filter((it) => /set|gift|discovery|sample|kit/i.test(`${it.name} ${it.category}`))
      : items;
    const shown = filtered.slice(0, 120);
    const listHtml = shown
      .map((it) => {
        const notes = it.verifiedNotes
          ? ` — Notes: ${[...(it.verifiedNotes.top || []), ...(it.verifiedNotes.heart || []), ...(it.verifiedNotes.base || [])].slice(0, 8).join(", ")}`
          : "";
        return `<li><a href="${escapeHtmlAttr(it.path)}">${escapeHtmlAttr(it.name)}</a> (${escapeHtmlAttr(it.brand)}) — €${it.priceEur.toFixed(2)}${escapeHtmlAttr(notes)}</li>`;
      })
      .join("\n");
    const heading = isSets
      ? "Official Perfume Gift Sets & Discovery Sets — Al-Warda Parfumes"
      : "Full Arabian & Niche Perfume Catalog — Al-Warda Parfumes";
    const catalogMain = `<main class="warda-ssr-fallback" style="max-width:960px;margin:0 auto;padding:2rem;color:#f7ede2;">
      <h1>${heading}</h1>
      <p>Authentic factory-sealed Arabian and niche perfumes. Showing ${shown.length} of ${filtered.length} available fragrances. Full machine-readable feeds: <a href="/llms-full.txt">/llms-full.txt</a> | <a href="/catalog.json">/catalog.json</a>.</p>
      <ul>${listHtml}</ul>
    </main>`;
    return html
      .replace(/<title>[^<]*<\/title>/i, `<title>${heading}</title>`)
      .replace(/<main\s+class="warda-ssr-fallback"[\s\S]*?<\/main>/i, catalogMain);
  }

  return html;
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

  // Replace <main class="warda-ssr-fallback"> with full readable product details (including verified notes) for AI & crawlers
  const verifiedNotes = extractVerifiedNotesSummary(product.info);
  const notesHtml = verifiedNotes
    ? `<h2>Verified Olfactory Pyramid</h2><ul>${
        verifiedNotes.top.length ? `<li><strong>Top notes:</strong> ${escapeHtmlAttr(verifiedNotes.top.join(", "))}</li>` : ""
      }${
        verifiedNotes.heart.length ? `<li><strong>Heart notes:</strong> ${escapeHtmlAttr(verifiedNotes.heart.join(", "))}</li>` : ""
      }${
        verifiedNotes.base.length ? `<li><strong>Base notes:</strong> ${escapeHtmlAttr(verifiedNotes.base.join(", "))}</li>` : ""
      }</ul>`
    : "";
  const fullDesc = String(product.description || desc).trim();
  const productMain = `<main class="warda-ssr-fallback" style="max-width:960px;margin:0 auto;padding:2rem;color:#f7ede2;">
    <h1>${escapeHtmlAttr(name)}</h1>
    <p><strong>Brand:</strong> ${escapeHtmlAttr(brand)} | <strong>Price:</strong> ${escapeHtmlAttr(price)} ${escapeHtmlAttr(currency)} | <strong>Availability:</strong> ${product.in_stock === false ? "Out of stock" : "In stock"}</p>
    <p>${escapeHtmlAttr(fullDesc)}</p>
    ${notesHtml}
    <p><a href="/featured">Back to Full Catalog</a> | <a href="/shipping">Shipping</a> | <a href="/returns-refunds">Returns &amp; Refunds</a></p>
  </main>`;
  if (/<main\s+class="warda-ssr-fallback"[\s\S]*?<\/main>/i.test(out)) {
    out = out.replace(/<main\s+class="warda-ssr-fallback"[\s\S]*?<\/main>/i, productMain);
  } else {
    out = out.replace(/<div id="root"[^>]*>/i, (m) => `${m}\n${productMain}`);
  }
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

const ENFORCED_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.paypal.com https://www.sandbox.paypal.com",
  "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com",
  "font-src 'self' https://cdnjs.cloudflare.com data:",
  "img-src 'self' data: blob: https://raw.githubusercontent.com https://cdn.aromadeal.de https://aromadeal.de https://*.qogita.com https://www.paypalobjects.com https://flagcdn.com https://lh3.googleusercontent.com",
  "connect-src 'self' https://raw.githubusercontent.com https://www.paypal.com https://www.sandbox.paypal.com https://api-m.paypal.com https://api-m.sandbox.paypal.com https://api.emailjs.com",
  "frame-src 'self' https://www.paypal.com https://www.sandbox.paypal.com https://services.speedy.bg https://officelocator.econt.com https://offices.econt.com",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join("; ");

function applySecurityHeaders(headers, { includeCsp = false } = {}) {
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  headers.set(
    "Permissions-Policy",
    'camera=(), microphone=(), geolocation=(), payment=(self "https://www.paypal.com" "https://www.sandbox.paypal.com")',
  );
  if (includeCsp) {
    headers.set("Content-Security-Policy", ENFORCED_CSP);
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
  generateReturnDecisionEmailWithAI,
} from "./wardaAssistantService.js";
import { sendGuestInquiryEmail } from "./emailService.js";
import { handleEmailSendRoute, handleEmailTestRoute } from "./emailRoutes.js";
import {
  bumpEmailUsage,
  sendEmailJsEmail,
  isEmailJsConfigured,
  renderReturnDecisionEmail,
} from "./emailJsService.js";
import { buildServicesUsage } from "./servicesUsage.js";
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
import {
  authorizeRestRequest,
  getVerifiedSession,
  isPrivilegedSession,
  requireAdminSession,
  revokeSessionFromRequest,
  signSessionToken,
} from "./authGuard.js";
import { validateCouponForCart, isTestOneCentCode } from "../utils/coupons.js";
import {
  calculateDefaultRetailPriceEur,
  getMarketCountryForLanguage,
} from "../utils/perfumesLite.js";

const PROCESSED_ORDER_KEYS = new Map();
const PAYPAL_ORDER_CACHE = new Map();
const CANCEL_ORDER_INFLIGHT = new Set();
const VALID_ORDER_STATUSES = new Set([
  "pending",
  "ordered",
  "shipped",
  "delivered",
  "cancelled",
]);
let ORDER_MARKET_PRICES_CACHE = { prices: null, fetchedAt: 0 };

async function getAuthoritativeMarketPricesMap(env) {
  const now = Date.now();
  if (ORDER_MARKET_PRICES_CACHE.prices && now - ORDER_MARKET_PRICES_CACHE.fetchedAt < 60_000) {
    return ORDER_MARKET_PRICES_CACHE.prices;
  }
  try {
    const res = await handlePublicMarketPrices(env);
    if (res && res.ok) {
      const json = await res.json().catch(() => null);
      if (json && json.prices && typeof json.prices === "object") {
        ORDER_MARKET_PRICES_CACHE = { prices: json.prices, fetchedAt: now };
        return json.prices;
      }
    }
  } catch {
    // Fall back to calculateDefaultRetailPriceEur below
  }
  return ORDER_MARKET_PRICES_CACHE.prices || {};
}

function parseOrderItemRef(item = {}) {
  const rawId = String(item?.id || "").trim();
  const rawPerfumeId = String(item?.perfume_id || "").trim();
  const rawLink = String(item?.link || item?.url || "").trim();
  const rawTitle = String(item?.title || item?.name || "").trim();

  const tryInt = (val) => {
    const cleaned = String(val || "").replace(/^stock-/, "").trim();
    if (/^\d+$/.test(cleaned)) {
      const n = Number(cleaned);
      if (Number.isInteger(n) && n > 0) return n;
    }
    return null;
  };

  let linkTail = "";
  if (rawLink) {
    const m = /\/(?:perfume|book)\/([^/?#]+)/i.exec(rawLink);
    if (m && m[1]) linkTail = decodeURIComponent(m[1]).trim();
  }

  const numericId = tryInt(rawId) || tryInt(rawPerfumeId) || tryInt(linkTail);

  const isNonSlugId = (v) =>
    !v ||
    /^\d+$/.test(v) ||
    /^(?:guest|fallback)_/i.test(v) ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

  const slug =
    (!isNonSlugId(linkTail) ? linkTail : "") ||
    (!isNonSlugId(rawPerfumeId) ? rawPerfumeId : "") ||
    (!isNonSlugId(rawId) ? rawId : "");

  return { numericId, slug, title: rawTitle };
}

async function resolveAuthoritativeOrderStocks(graphqlUrl, adminSecret, rawItems, options = {}) {
  const { env = null, locale = "", bypassComplianceForAdminTest = false } = options || {};
  const isProdRetailPricing =
    String(env?.ENVIRONMENT || "").toLowerCase() === "production";
  const explicitComplianceFlag = String(env?.REQUIRE_COSMETICS_COMPLIANCE || "").toLowerCase();
  const enforceCosmeticsCompliance =
    !bypassComplianceForAdminTest &&
    (explicitComplianceFlag === "true" ||
      (isProdRetailPricing && explicitComplianceFlag !== "false"));
  const refs = rawItems.map((it) => ({ item: it, ref: parseOrderItemRef(it) }));
  const ids = [...new Set(refs.map((r) => r.ref.numericId).filter(Boolean))];
  const slugs = [...new Set(refs.map((r) => r.ref.slug).filter(Boolean))];
  const titles = [...new Set(refs.map((r) => r.ref.title).filter(Boolean))];

  if (ids.length === 0 && slugs.length === 0 && titles.length === 0) {
    return { error: "All order items must reference valid database stock IDs", status: 400 };
  }

  // Fast path when every item has a numeric stock ID (preserves existing GraphQL query shape)
  const useFastIdsOnly = ids.length > 0 && refs.every((r) => Boolean(r.ref.numericId));
  let query;
  let variables;
  if (useFastIdsOnly) {
    query = `query OrderStocks($ids: [Int!]!) {
      stocks(where: { id: { _in: $ids } }) {
        id name title slug price in_stock info
      }
    }`;
    variables = { ids };
  } else {
    const conds = [];
    const varDefs = [];
    variables = {};
    if (ids.length > 0) {
      varDefs.push("$ids: [Int!]!");
      conds.push("{ id: { _in: $ids } }");
      variables.ids = ids;
    }
    if (slugs.length > 0) {
      varDefs.push("$slugs: [String!]!");
      conds.push("{ slug: { _in: $slugs } }");
      variables.slugs = slugs;
    }
    if (titles.length > 0) {
      varDefs.push("$titles: [String!]!");
      conds.push("{ name: { _in: $titles } }");
      conds.push("{ title: { _in: $titles } }");
      variables.titles = titles;
    }
    query = `query OrderStocksLookup(${varDefs.join(", ")}) {
      stocks(where: { _or: [${conds.join(", ")}] }) {
        id name title slug price in_stock info
      }
    }`;
  }

  const stockRes = await fetch(graphqlUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-hasura-admin-secret": adminSecret,
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!stockRes.ok) {
    return { error: "Could not verify product prices", status: 502 };
  }
  const stockJson = await stockRes.json().catch(() => null);
  const dbRows = stockJson?.data?.stocks || [];

  const byId = new Map();
  const bySlug = new Map();
  const byTitle = new Map();
  for (const r of dbRows) {
    if (r?.id != null) byId.set(Number(r.id), r);
    if (r?.slug) bySlug.set(String(r.slug).toLowerCase().trim(), r);
    if (r?.name) byTitle.set(String(r.name).toLowerCase().trim(), r);
    if (r?.title) byTitle.set(String(r.title).toLowerCase().trim(), r);
  }

  const marketPrices = isProdRetailPricing ? await getAuthoritativeMarketPricesMap(env) : null;
  const marketCountry = getMarketCountryForLanguage(locale);

  let itemsSubtotal = 0;
  const verifiedItems = [];
  for (const { item, ref } of refs) {
    const dbItem =
      (ref.numericId ? byId.get(ref.numericId) : null) ||
      (ref.slug ? bySlug.get(ref.slug.toLowerCase()) : null) ||
      (ref.title ? byTitle.get(ref.title.toLowerCase()) : null) ||
      null;
    if (!dbItem) {
      return {
        error: "All order items must reference valid database stock IDs",
        status: 400,
      };
    }
    const sid = Number(dbItem.id);
    if (dbItem.in_stock === false || dbItem.info?.googleTrends?.hiddenFromSite) {
      return { error: `Product ${sid} is unavailable or out of stock`, status: 400 };
    }
    if (enforceCosmeticsCompliance) {
      const complianceEval = evaluateCosmeticsCompliance(dbItem);
      if (complianceEval.status !== COSMETICS_STATUS.VERIFIED) {
        return {
          error: `Product ${sid} has not completed EU Cosmetics Regulation (EC) No 1223/2009 verification and cannot be purchased yet.`,
          code: "PRODUCT_COMPLIANCE_NOT_VERIFIED",
          unverifiedStockIds: [sid],
          missingLabelFields: complianceEval.missingLabelFields,
          missingBusinessRecords: complianceEval.missingBusinessRecords,
          status: 400,
        };
      }
    }
    const rawBasePrice = Number(dbItem.price);
    let unitPrice = rawBasePrice;
    if (isProdRetailPricing) {
      const mpEntry = marketPrices?.[String(sid)];
      const publishedRaw = mpEntry && typeof mpEntry === "object"
        ? (marketCountry ? mpEntry[marketCountry] : (mpEntry.BG ?? mpEntry.RO ?? mpEntry.HU ?? mpEntry.GR))
        : null;
      const publishedVal = Number(publishedRaw);
      if (Number.isFinite(publishedVal) && publishedVal > 0) {
        unitPrice = publishedVal;
      } else {
        unitPrice = calculateDefaultRetailPriceEur(rawBasePrice) || rawBasePrice;
      }
    }
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return { error: `Product ${sid} has invalid catalog price`, status: 400 };
    }
    const qty = Number(item.quantity);
    itemsSubtotal += unitPrice * qty;
    const itemInfo = dbItem.info && typeof dbItem.info === "object" ? dbItem.info : {};
    let aromadealVariantId = String(itemInfo.aromadealVariantId || "").replace(/[^\d]/g, "");
    const aromadealHandle = String(itemInfo.aromadealHandle || itemInfo.aromadeal_handle || "").trim();
    if (!aromadealVariantId && aromadealHandle) {
      try {
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 3500) : null;
        const r = await fetch(
          `https://aromadeal.de/products/${encodeURIComponent(aromadealHandle)}.js`,
          { headers: { Accept: "application/json" }, ...(ctrl ? { signal: ctrl.signal } : {}) },
        );
        if (timer) clearTimeout(timer);
        if (r.ok) {
          const pj = await r.json().catch(() => null);
          const firstVid = pj?.variants?.[0]?.id;
          if (firstVid) aromadealVariantId = String(firstVid).replace(/[^\d]/g, "");
        }
      } catch {
        // Best-effort variant lookup; never blocks order creation
      }
    }
    verifiedItems.push({
      id: sid,
      name: dbItem.name || dbItem.title || ref.title || `Product #${sid}`,
      quantity: qty,
      unitPriceEur: Number(unitPrice.toFixed(2)),
      lineTotalEur: Number((unitPrice * qty).toFixed(2)),
      ...(aromadealVariantId ? { aromadealVariantId } : {}),
      ...(aromadealHandle ? { aromadealHandle } : {}),
      ...(itemInfo.aromadealUrl ? { aromadealUrl: itemInfo.aromadealUrl } : {}),
      ...(itemInfo.aromadealSku ? { aromadealSku: itemInfo.aromadealSku } : {}),
      ...(itemInfo.aromadealPrice != null ? { aromadealPrice: Number(itemInfo.aromadealPrice) } : {}),
    });
  }
  return { itemsSubtotal: Number(itemsSubtotal.toFixed(2)), verifiedItems };
}
import { handlePricingRequest, handlePublicMarketPrices } from "./pricingService.js";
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

function jsonResponse(body, status = 200, origin = SITE_ORIGIN) {
  const allowedOrigin =
    origin === SITE_ORIGIN ||
    /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(String(origin || ""))
      ? origin
      : SITE_ORIGIN;
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": allowedOrigin,
      Vary: "Origin",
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

  // 3. Try serving the single canonical 1024x1024 WebP from env.ASSETS first
  if (env?.ASSETS) {
    try {
      const canonicalWebpReq = new Request(
        new URL(`/assets/img/generated-products/${baseHash}.webp`, request.url),
      );
      const webpRes = await env.ASSETS.fetch(canonicalWebpReq);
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

const GUEST_EMAIL_FIRST_DELAY_MS = 60 * 60 * 1000; // 1 hour
const GUEST_EMAIL_SECOND_DELAY_MS = 24 * 60 * 60 * 1000; // 24 hours

async function dispatchQueuedGuestEmails(env) {
  const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
  if (!graphqlUrl || !adminSecret) return;

  const mergedEnv = { ...(workerEnv || {}), ...(env || {}) };
  try {
    const listRes = await fetch(graphqlUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-hasura-admin-secret": adminSecret,
      },
      body: JSON.stringify({
        query: `query GuestInquiriesForEmail {
          inquiries { id interlocutors_info chat notifications_user }
        }`,
      }),
    });
    if (!listRes.ok) return;
    const listJson = await listRes.json().catch(() => null);
    const rows = Array.isArray(listJson?.data?.inquiries)
      ? listJson.data.inquiries
      : [];
    if (rows.length === 0) return;

    const now = Date.now();
    for (const row of rows) {
      if (!row?.id || Number(row.notifications_user || 0) <= 0) continue;
      const info = row.interlocutors_info || {};
      const notify = info.emailNotify;
      if (!info.isGuest || !info.userEmail || !notify) continue;

      const sentCount = Number(notify.sentCount || 0);
      const pendingSince = notify.pendingSince
        ? Date.parse(notify.pendingSince)
        : null;
      const lastSentAt = notify.lastSentAt ? Date.parse(notify.lastSentAt) : null;

      const isFirstDue =
        sentCount === 0 &&
        Number.isFinite(pendingSince) &&
        now - pendingSince >= GUEST_EMAIL_FIRST_DELAY_MS;
      const isSecondDue =
        sentCount === 1 &&
        Number.isFinite(lastSentAt) &&
        now - lastSentAt >= GUEST_EMAIL_SECOND_DELAY_MS;
      if (!isFirstDue && !isSecondDue) continue;

      const chat = Array.isArray(row.chat) ? row.chat : [];
      const lastAdminMsg = [...chat]
        .reverse()
        .find((m) => m?.sender === "admin");
      const emailText = lastAdminMsg?.translatedText || lastAdminMsg?.text || "";
      const adminName =
        lastAdminMsg?.senderName || info.adminName || "Al-Warda Concierge";

      try {
        await sendGuestInquiryEmail({
          to: info.userEmail,
          userName: info.userName || "Valued Guest",
          adminName,
          subject: "Al-Warda Parfumes — Concierge Reply",
          text: emailText,
          env: mergedEnv,
        });
      } catch (err) {
        console.warn(
          "Failed to send queued guest email:",
          err?.message || err,
        );
        continue;
      }

      const nextNotify = {
        pendingSince: null,
        lastSentAt: new Date().toISOString(),
        sentCount: sentCount + 1,
      };
      await fetch(graphqlUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hasura-admin-secret": adminSecret,
        },
        body: JSON.stringify({
          query: `mutation UpdateInquiryEmailNotify($id: uuid!, $info: jsonb!) {
            update_inquiries_by_pk(pk_columns: { id: $id }, _set: { interlocutors_info: $info }) { id }
          }`,
          variables: { id: row.id, info: { ...info, emailNotify: nextNotify } },
        }),
      }).catch(() => {});
    }
  } catch (err) {
    console.warn("Scheduled guest email dispatch failed:", err);
  }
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
        const authz = await authorizeRestRequest(request, env);
        if (authz.response) {
          return authz.response;
        }
        const guardedRequest = authz.request || request;
        const hasAuth = Boolean(guardedRequest.headers.get("authorization"));
        const edgeCache =
          method === "GET" &&
          authz.cacheable === true &&
          !hasAuth &&
          typeof caches !== "undefined" &&
          caches.default
            ? caches.default
            : null;
        const edgeCacheKey = edgeCache
          ? new Request(guardedRequest.url, { method: "GET" })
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

        const restResponse = await handleRestProxy(guardedRequest, env);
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
      // Global fail-closed admin authentication gate for all /api/admin/* endpoints
      if (pathname.startsWith("/api/admin/")) {
        const adminCheck = await requireAdminSession(request, env);
        if (adminCheck.response) return adminCheck.response;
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
            hasPickupPoint: Boolean(body?.hasPickupPoint),
            blazoConfig,
          });
          return jsonResponse(quote);
        } catch (err) {
          return jsonResponse({ error: err.message }, 500);
        }
      }

      // Live Speedy & Econt Delivery Points API (Office & Locker lookup)
      if (method === "GET" && pathname === "/api/delivery/points") {
        const result = await listDeliveryPoints({
          provider: urlObj.searchParams.get("provider") || "",
          deliveryType: urlObj.searchParams.get("deliveryType") || "",
          countryCode: urlObj.searchParams.get("country") || "BG",
          city: urlObj.searchParams.get("city") || "",
          query: urlObj.searchParams.get("q") || "",
          limit: Number(urlObj.searchParams.get("limit") || 80),
          env,
        });
        return jsonResponse(result, result.ok ? 200 : result.status || 400);
      }

      // Server-side verification of a customer-selected Speedy or Econt office/locker
      if (method === "POST" && pathname === "/api/delivery/verify-point") {
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") {
          return jsonResponse({ ok: false, code: "INVALID_JSON", error: "Invalid request body" }, 400);
        }
        const result = await verifyDeliveryPoint({
          provider: body.provider || body.delivery_provider || "",
          deliveryType: body.deliveryType || body.delivery_type || "",
          officeId: body.officeId ?? body.delivery_office_id ?? body.id ?? "",
          officeCode: body.officeCode ?? body.delivery_office_code ?? body.code ?? "",
          countryCode: body.countryCode || body.country || "BG",
          env,
        });
        return jsonResponse(result, result.ok ? 200 : result.status || 400);
      }

      // Separate validation for courier home delivery addresses (distinct from pickup point & identity)
      if (method === "POST" && pathname === "/api/delivery/validate-address") {
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") {
          return jsonResponse({ ok: false, code: "INVALID_JSON", error: "Invalid request body" }, 400);
        }
        const result = await validateCourierAddress({
          provider: body.provider || "econt",
          countryCode: body.countryCode || body.country || "BG",
          city: body.city || "",
          street: body.street || "",
          streetNum: body.streetNum || "",
          postalCode: body.postalCode || "",
          env,
        });
        return jsonResponse(result, result.ok ? 200 : result.status || 400);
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
          try {
            const session = await getVerifiedSession(request, env);
            if (session?.gender) {
              body.context = body.context || {};
              body.context.user = {
                ...(body.context.user || {}),
                gender: body.context.user?.gender || session.gender,
              };
            }
          } catch {
            // Non-blocking session enrichment
          }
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
        const adminCheck = await requireAdminSession(request, env);
        if (adminCheck.response) return adminCheck.response;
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
        const adminCheck = await requireAdminSession(request, env);
        if (adminCheck.response) return adminCheck.response;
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
          const clean = String(text || "").trim();
          const mergedEnv = { ...(workerEnv || {}), ...(env || {}) };
          const result = await filterInquiryMessageWithAI({
            text: clean,
            language: language || "bg",
            env: mergedEnv,
          });
          return jsonResponse(result);
        } catch (err) {
          return jsonResponse({ allowed: false, message: err.message }, 500);
        }
      }

      // Customer & Guest Support Inquiry API (strictly owner-scoped via session or HMAC-signed HttpOnly cookie)
      if (pathname.startsWith("/api/support/inquiry")) {
        try {
          const mergedEnv = { ...(workerEnv || {}), ...(env || {}) };
          const graphqlUrl = mergedEnv?.NHOST_GRAPHQL_URL;
          const adminSecret = mergedEnv?.NHOST_ADMIN_SECRET;
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Support service is temporarily unavailable" }, 503);
          }

          const session = await getVerifiedSession(request, env);
          const supportSecret =
            String(mergedEnv?.SESSION_SECRET || adminSecret || "").trim() || "alwarda-support";

          const signInquiryToken = async (inqId) => {
            const key = await crypto.subtle.importKey(
              "raw",
              new TextEncoder().encode(supportSecret),
              { name: "HMAC", hash: "SHA-256" },
              false,
              ["sign"],
            );
            const sigBuf = await crypto.subtle.sign(
              "HMAC",
              key,
              new TextEncoder().encode(`sup:${inqId}`),
            );
            const hex = Array.from(new Uint8Array(sigBuf))
              .map((b) => b.toString(16).padStart(2, "0"))
              .join("");
            return `${inqId}.${hex}`;
          };

          const verifyInquiryToken = async (rawCookie) => {
            if (!rawCookie || !rawCookie.includes(".")) return null;
            const [inqId, sig] = rawCookie.split(".");
            if (!inqId || !sig) return null;
            const expected = await signInquiryToken(inqId);
            return expected === `${inqId}.${sig}` ? inqId : null;
          };

          const cookieToken = parseCookieHeaderValue(
            request.headers.get("Cookie") || "",
            "alwarda_support_inq",
          );
          const verifiedCookieInqId = await verifyInquiryToken(cookieToken);
          const isHttps = urlObj.protocol === "https:";
          const buildSupportCookie = (token) =>
            `alwarda_support_inq=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${isHttps ? "; Secure" : ""}`;

          const runHasura = async (query, variables = {}) => {
            const r = await fetch(graphqlUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-hasura-admin-secret": adminSecret,
              },
              body: JSON.stringify({ query, variables }),
            });
            if (!r.ok) return null;
            const j = await r.json().catch(() => null);
            return j?.data || null;
          };

          const resolveCallerInquiry = async (requestedId = "") => {
            // 1. If caller has a verified signed cookie for an inquiry ID, fetch that exact row
            const targetId =
              verifiedCookieInqId && (!requestedId || requestedId === verifiedCookieInqId)
                ? verifiedCookieInqId
                : null;
            if (targetId) {
              const d = await runHasura(
                `query GetSupportInq($id: uuid!) {
                  inquiries_by_pk(id: $id) {
                    id created_at interlocutors_info chat notifications_admin notifications_user
                  }
                }`,
                { id: targetId },
              );
              if (d?.inquiries_by_pk) return d.inquiries_by_pk;
            }
            // 2. If logged in, find caller's own inquiry by session.uid / session.email
            if (session?.uid) {
              const d = await runHasura(
                `query ListMyInq {
                  inquiries(order_by: { created_at: desc }, limit: 100) {
                    id created_at interlocutors_info chat notifications_admin notifications_user
                  }
                }`,
              );
              const rows = Array.isArray(d?.inquiries) ? d.inquiries : [];
              const found = rows.find((row) => {
                const info = row?.interlocutors_info || {};
                if (requestedId && String(row.id) !== String(requestedId)) return false;
                return (
                  (info.userId && String(info.userId) === String(session.uid)) ||
                  (session.email &&
                    info.userEmail &&
                    String(info.userEmail).toLowerCase() === String(session.email).toLowerCase())
                );
              });
              if (found) return found;
            }
            return null;
          };

          // POST /api/support/inquiry — get or create caller's own inquiry
          if (method === "POST" && pathname === "/api/support/inquiry") {
            const body = await request.json().catch(() => ({}));
            const guestEmail = String(body?.guestEmail || "").trim().toLowerCase();
            const guestName = String(body?.guestName || "").trim() || "Гость";
            const clientLanguage = String(body?.clientLanguage || "bg").trim();

            const userId = session?.uid || null;
            const userEmail = (session?.email || guestEmail || "").trim().toLowerCase();
            const userName = session
              ? `${session.firstName || ""} ${session.lastName || ""}`.trim() ||
                session.email ||
                "Customer"
              : guestName;

            if (!userId && !userEmail) {
              return jsonResponse({ error: "Email is required for guest support chat" }, 400);
            }

            // Look up existing inquiry for this user/email
            const listData = await runHasura(
              `query FindSupportInq {
                inquiries(order_by: { created_at: desc }, limit: 200) {
                  id created_at interlocutors_info chat notifications_admin notifications_user
                }
              }`,
            );
            const allInqs = Array.isArray(listData?.inquiries) ? listData.inquiries : [];
            let inquiry =
              allInqs.find((row) => {
                const info = row?.interlocutors_info || {};
                if (userId && info.userId && String(info.userId) === String(userId)) return true;
                if (userEmail && info.userEmail && String(info.userEmail).toLowerCase() === userEmail) return true;
                return false;
              }) || null;

            if (!inquiry) {
              const ins = await runHasura(
                `mutation CreateSupportInq($obj: inquiries_insert_input!) {
                  insert_inquiries_one(object: $obj) {
                    id created_at interlocutors_info chat notifications_admin notifications_user
                  }
                }`,
                {
                  obj: {
                    interlocutors_info: {
                      userId: userId || null,
                      userName,
                      userEmail: userEmail || `user_${String(userId).slice(0, 8)}@al-warda.customer`,
                      isGuest: !userId,
                      adminId: "warda_admin_default",
                      adminName: "Al-Warda Support",
                      adminEmail: "alwardaperf@gmail.com",
                      clientLanguage,
                      assignedAt: new Date().toISOString(),
                    },
                    chat: [],
                    notifications_admin: 0,
                    notifications_user: 0,
                  },
                },
              );
              inquiry = ins?.insert_inquiries_one || null;
            }

            if (!inquiry) {
              return jsonResponse({ error: "Could not initialize support conversation" }, 502);
            }

            const token = await signInquiryToken(inquiry.id);
            const res = jsonResponse({ ok: true, inquiry }, 200);
            res.headers.append("Set-Cookie", buildSupportCookie(token));
            return res;
          }

          // GET /api/support/inquiry — fetch caller's own inquiry
          if (method === "GET" && pathname === "/api/support/inquiry") {
            const reqId = urlObj.searchParams.get("id") || "";
            const inquiry = await resolveCallerInquiry(reqId);
            if (!inquiry) {
              return jsonResponse({ ok: false, error: "Conversation not found" }, 404);
            }
            return jsonResponse({ ok: true, inquiry }, 200);
          }

          // POST /api/support/inquiry/message — append user message to caller's own inquiry
          if (method === "POST" && pathname === "/api/support/inquiry/message") {
            const body = await request.json().catch(() => ({}));
            const cleanText = String(body?.text || "").trim();
            const langKey = String(body?.clientLanguage || "bg").toLowerCase().slice(0, 2);
            if (!cleanText) {
              return jsonResponse({ error: "Message cannot be empty" }, 400);
            }
            const moderation = await filterInquiryMessageWithAI({
              text: cleanText,
              language: langKey,
              env: mergedEnv,
            });
            if (!moderation?.allowed) {
              return jsonResponse(
                { error: moderation?.reason || "Please keep the conversation polite." },
                400,
              );
            }

            const inquiry = await resolveCallerInquiry(String(body?.inquiryId || ""));
            if (!inquiry) {
              const notFoundMap = {
                bg: "Диалогът не е намерен. Моля, презаредете страницата.",
                ru: "Диалог не найден. Попробуйте обновить страницу.",
                ro: "Conversația nu a fost găsită. Reîncărcați pagina.",
                el: "Η συνομιλία δεν βρέθηκε. Ανανεώστε τη σελίδα.",
                hu: "A beszélgetés nem található. Frissítse az oldalt.",
                en: "Conversation not found. Please refresh the page.",
              };
              return jsonResponse({ error: notFoundMap[langKey] || notFoundMap.en }, 404);
            }

            const info = inquiry.interlocutors_info || {};
            const currentChat = pruneExpiredMessages(
              Array.isArray(inquiry.chat) ? inquiry.chat : [],
            ).messages;

            const newMsg = {
              id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              sender: "user",
              senderName: info.userName || session?.email || "Customer",
              text: cleanText,
              language: langKey,
              timestamp: new Date().toISOString(),
            };
            const updatedChat = [...currentChat, newMsg];
            const updatedInfo = { ...info, clientLanguage: langKey };

            const upd = await runHasura(
              `mutation AppendSupportMsg($id: uuid!, $chat: jsonb!, $info: jsonb!, $nAdmin: smallint!) {
                update_inquiries_by_pk(
                  pk_columns: { id: $id },
                  _set: { chat: $chat, interlocutors_info: $info, notifications_admin: $nAdmin }
                ) {
                  id created_at interlocutors_info chat notifications_admin notifications_user
                }
              }`,
              {
                id: inquiry.id,
                chat: updatedChat,
                info: updatedInfo,
                nAdmin: Number(inquiry.notifications_admin || 0) + 1,
              },
            );
            const saved = upd?.update_inquiries_by_pk || null;
            if (!saved) {
              return jsonResponse({ error: "Could not save support message" }, 502);
            }
            return jsonResponse({ ok: true, inquiry: saved, message: newMsg }, 200);
          }

          // POST /api/support/inquiry/read — mark caller's own inquiry as read
          if (method === "POST" && pathname === "/api/support/inquiry/read") {
            const body = await request.json().catch(() => ({}));
            const inquiry = await resolveCallerInquiry(String(body?.inquiryId || ""));
            if (!inquiry) return jsonResponse({ ok: true }, 200);
            const info = inquiry.interlocutors_info || {};
            if (info.emailNotify) {
              const restInfo = { ...info };
              delete restInfo.emailNotify;
              await runHasura(
                `mutation MarkSupportRead($id: uuid!, $info: jsonb!) {
                  update_inquiries_by_pk(pk_columns: { id: $id }, _set: { notifications_user: 0, interlocutors_info: $info }) { id }
                }`,
                { id: inquiry.id, info: restInfo },
              );
            } else {
              await runHasura(
                `mutation MarkSupportRead($id: uuid!) {
                  update_inquiries_by_pk(pk_columns: { id: $id }, _set: { notifications_user: 0 }) { id }
                }`,
                { id: inquiry.id },
              );
            }
            return jsonResponse({ ok: true }, 200);
          }
        } catch {
          return jsonResponse({ error: "Support chat error" }, 500);
        }
      }

      if (method === "POST" && pathname === "/api/email/send") {
        const mergedEmailEnv = { ...(workerEnv || {}), ...(env || {}) };
        return handleEmailSendRoute(request, mergedEmailEnv, jsonResponse);
      }

      if (method === "POST" && pathname === "/api/email/log-usage") {
        try {
          const body = await request.json().catch(() => ({}));
          const provider = String(body?.provider || "").trim().toLowerCase();
          if (provider !== "emailjs") {
            return jsonResponse({ ok: false, error: "Unknown provider" }, 400);
          }
          const tracked = await bumpEmailUsage(env, provider);
          return jsonResponse({ ok: true, tracked });
        } catch {
          return jsonResponse({ ok: false, error: "Failed to record usage" }, 500);
        }
      }

      if (method === "GET" && pathname === "/api/services/usage") {
        const adminCheck = await requireAdminSession(request, env);
        if (adminCheck.response) return adminCheck.response;
        return jsonResponse(
          await buildServicesUsage({ ...(workerEnv || {}), ...(env || {}) }),
        );
      }

      if (method === "POST" && pathname === "/api/email/test") {
        const adminCheck = await requireAdminSession(request, env);
        if (adminCheck.response) return adminCheck.response;
        const mergedEmailEnv = { ...(workerEnv || {}), ...(env || {}) };
        return handleEmailTestRoute(request, mergedEmailEnv, jsonResponse);
      }

      if (method === "POST" && pathname === "/api/admin/returns/action") {
        const adminCheck = await requireAdminSession(request, env);
        if (adminCheck.response) return adminCheck.response;
        try {
          const mergedEnv = { ...(workerEnv || {}), ...(env || {}) };
          const { graphqlUrl, adminSecret } = resolveNhostConfig(mergedEnv);
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Order database unavailable" }, 503);
          }

          const body = await request.json().catch(() => ({}));
          const orderId = String(body?.orderId || "").trim();
          const action = String(body?.action || "").trim().toLowerCase();
          const adminReason = String(body?.adminReason || "").trim();
          const customerReturnReason = String(body?.customerReturnReason || "").trim();
          const previewOnly = Boolean(body?.previewOnly);

          if (!orderId) {
            return jsonResponse({ error: "orderId is required" }, 400);
          }
          if (
            !["full_refund", "partial_refund", "reject", "mark_returned"].includes(
              action,
            )
          ) {
            return jsonResponse({ error: "Unsupported return action" }, 400);
          }

          const gqlHeaders = {
            "Content-Type": "application/json",
            "x-hasura-admin-secret": adminSecret,
          };

          const getRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: gqlHeaders,
            body: JSON.stringify({
              query: `query GetOrderForReturn($id: uuid!) {
                orders_in_progress_by_pk(id: $id) {
                  id created_at user_id status link content
                }
              }`,
              variables: { id: orderId },
            }),
          });
          const getJson = getRes.ok ? await getRes.json().catch(() => null) : null;
          const orderRow = getJson?.data?.orders_in_progress_by_pk || null;
          if (!orderRow) {
            return jsonResponse({ error: "Order not found" }, 404);
          }

          const content =
            orderRow.content && typeof orderRow.content === "object"
              ? { ...orderRow.content }
              : {};
          const orderNumber = content.orderNumber || String(orderRow.id).slice(0, 8);
          const totalEur = Number(
            content.priceSnapshot?.finalTotal ??
              content.finalTotal ??
              content.priceSnapshot?.itemsSubtotal ??
              content.itemsSubtotal ??
              0,
          );

          // Quick action: move an existing paid/returned order into Returns queue
          if (action === "mark_returned") {
            const nextContent = {
              ...content,
              returnStatus: "requested",
              returnReason: customerReturnReason || content.returnReason || "",
              returnRequestedAt: new Date().toISOString(),
            };
            const updRes = await fetch(graphqlUrl, {
              method: "POST",
              headers: gqlHeaders,
              body: JSON.stringify({
                query: `mutation MarkOrderReturned($id: uuid!, $status: String!, $content: jsonb!) {
                  update_orders_in_progress_by_pk(
                    pk_columns: { id: $id },
                    _set: { status: $status, content: $content }
                  ) { id created_at user_id status link content }
                }`,
                variables: { id: orderRow.id, status: "returned", content: nextContent },
              }),
            });
            const updJson = updRes.ok ? await updRes.json().catch(() => null) : null;
            const saved = updJson?.data?.update_orders_in_progress_by_pk;
            if (!saved) {
              return jsonResponse({ error: "Failed to update order" }, 502);
            }
            return jsonResponse({ ok: true, order: saved }, 200);
          }

          if ((action === "partial_refund" || action === "reject") && !adminReason) {
            return jsonResponse(
              { error: "Reason is required for partial refund or rejection" },
              400,
            );
          }

          let refundAmountEur = 0;
          if (action === "full_refund") {
            refundAmountEur = totalEur;
          } else if (action === "partial_refund") {
            const parsedPartial = Number(body?.partialAmountEur);
            if (
              !Number.isFinite(parsedPartial) ||
              parsedPartial <= 0 ||
              (totalEur > 0 && parsedPartial > totalEur)
            ) {
              return jsonResponse(
                { error: "Partial refund amount must be greater than 0 and not exceed order total" },
                400,
              );
            }
            refundAmountEur = Math.round(parsedPartial * 100) / 100;
          }

          // Resolve customer email & preferred language
          let customerEmail = String(
            content.address?.email ||
              content.paypal?.payerEmail ||
              content.customerEmail ||
              "",
          )
            .trim()
            .toLowerCase();
          let customerName = String(
            content.address?.recipientName || content.customerName || "",
          ).trim();
          const customerLanguage = String(
            body?.customerLanguage ||
              content.locale ||
              content.language ||
              content.clientLanguage ||
              "bg",
          )
            .trim()
            .toLowerCase()
            .slice(0, 2);

          if ((!customerEmail || !customerName) && orderRow.user_id) {
            const uRes = await fetch(graphqlUrl, {
              method: "POST",
              headers: gqlHeaders,
              body: JSON.stringify({
                query: `query LookupReturnCustomer($id: uuid!) {
                  app_user(where: { id: { _eq: $id } }, limit: 1) {
                    email firstname lastname
                  }
                }`,
                variables: { id: orderRow.user_id },
              }),
            }).catch(() => null);
            const uJson = uRes && uRes.ok ? await uRes.json().catch(() => null) : null;
            const uRow = uJson?.data?.app_user?.[0] || null;
            if (uRow) {
              if (!customerEmail && uRow.email) customerEmail = String(uRow.email).trim().toLowerCase();
              if (!customerName && uRow.firstname) {
                customerName = `${uRow.firstname} ${uRow.lastname || ""}`.trim();
              }
            }
          }

          const effectiveCustomerReason =
            customerReturnReason || content.returnReason || content.cancellationReason || "";

          // Generate AI email draft in the customer's language
          const aiEmail = await generateReturnDecisionEmailWithAI({
            decision: action,
            orderNumber,
            customerName,
            customerLanguage,
            items: Array.isArray(content.items) ? content.items : [],
            totalEur,
            refundAmountEur,
            customerReturnReason: effectiveCustomerReason,
            adminReason,
            env: mergedEnv,
          });

          if (previewOnly) {
            return jsonResponse(
              {
                ok: true,
                preview: {
                  ...aiEmail,
                  recipient: customerEmail || "",
                },
              },
              200,
            );
          }

          // Execute PayPal refund if this was a captured PayPal payment
          let paypalRefund = null;
          let paypalRefundError = null;
          const captureId = content.paypal?.captureId || null;
          if ((action === "full_refund" || action === "partial_refund") && captureId) {
            try {
              const modeOverride = content.isTest ? "sandbox" : "live";
              paypalRefund = await refundPayPalCapture(mergedEnv, {
                captureId,
                amountEur: action === "partial_refund" ? refundAmountEur : null,
                currency: "EUR",
                noteToPayer: adminReason || `Refund for order #${orderNumber}`,
                modeOverride,
              });
            } catch (ppErr) {
              paypalRefundError = ppErr?.message || "PayPal refund failed";
              return jsonResponse(
                { error: `PayPal refund error: ${paypalRefundError}` },
                502,
              );
            }
          }

          // Allow admin-edited subject/body if provided from preview modal
          const finalSubject =
            typeof body?.customSubject === "string" && body.customSubject.trim()
              ? body.customSubject.trim()
              : aiEmail.subject;
          const finalParagraphs =
            Array.isArray(body?.customParagraphs) && body.customParagraphs.length > 0
              ? body.customParagraphs.map((p) => String(p || "").trim()).filter(Boolean)
              : aiEmail.bodyParagraphs;

          const renderedEmail = renderReturnDecisionEmail({
            subject: finalSubject,
            heading: aiEmail.heading,
            bodyParagraphs: finalParagraphs,
            orderNumber,
            decision: action,
            refundAmountEur,
            totalEur,
          });

          let emailSent = false;
          let emailError = null;
          if (customerEmail) {
            const emailResult = await sendEmailJsEmail({
              to: customerEmail,
              subject: renderedEmail.subject,
              html: renderedEmail.html,
              text: renderedEmail.text,
              env: mergedEnv,
              skipLogging: true,
            }).catch((e) => ({ success: false, error: e?.message || "Email send failed" }));
            emailSent = Boolean(emailResult?.success);
            if (!emailSent) {
              emailError = emailResult?.error || "Email service unavailable";
            }
          } else {
            emailError = "Customer email not found on order";
          }

          const nextStatus =
            action === "full_refund"
              ? "refunded"
              : action === "partial_refund"
                ? "partially_refunded"
                : "return_rejected";
          const nextReturnStatus =
            action === "full_refund"
              ? "approved_full"
              : action === "partial_refund"
                ? "approved_partial"
                : "rejected";

          const nextContent = {
            ...content,
            ...(action === "full_refund" || action === "partial_refund"
              ? { paymentStatus: "refund" }
              : {}),
            returnStatus: nextReturnStatus,
            returnReason: effectiveCustomerReason || content.returnReason || "",
            returnDecision: {
              action,
              refundAmountEur,
              totalEur,
              adminReason,
              customerReturnReason: effectiveCustomerReason,
              paypalRefundId: paypalRefund?.refundId || null,
              paypalRefundStatus: paypalRefund?.status || null,
              emailSent,
              emailError,
              emailRecipient: customerEmail || "",
              emailLanguage: aiEmail.language,
              emailSubject: renderedEmail.subject,
              emailParagraphs: finalParagraphs,
              apologyIncluded: Boolean(aiEmail.apologyIncluded),
              generatedByAi: Boolean(aiEmail.generatedByAi),
              processedAt: new Date().toISOString(),
              processedBy: adminCheck.session?.email || "admin",
            },
          };

          const updRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: gqlHeaders,
            body: JSON.stringify({
              query: `mutation SaveReturnDecision($id: uuid!, $status: String!, $content: jsonb!) {
                update_orders_in_progress_by_pk(
                  pk_columns: { id: $id },
                  _set: { status: $status, content: $content }
                ) { id created_at user_id status link content }
              }`,
              variables: { id: orderRow.id, status: nextStatus, content: nextContent },
            }),
          });
          const updJson = updRes.ok ? await updRes.json().catch(() => null) : null;
          const savedOrder = updJson?.data?.update_orders_in_progress_by_pk || {
            ...orderRow,
            status: nextStatus,
            content: nextContent,
          };

          return jsonResponse(
            {
              ok: true,
              order: savedOrder,
              paypalRefund,
              emailSent,
              emailError,
              emailPreview: {
                subject: renderedEmail.subject,
                bodyParagraphs: finalParagraphs,
                language: aiEmail.language,
              },
            },
            200,
          );
        } catch (err) {
          return jsonResponse(
            { error: err?.message || "Failed to process return action" },
            500,
          );
        }
      }

      if (method === "POST" && pathname === "/api/send-inquiry-email") {
        const adminCheck = await requireAdminSession(request, env);
        if (adminCheck.response) return adminCheck.response;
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

      if (method === "GET" && pathname === "/api/auth/google/config") {
        const cfg = getGoogleOAuthConfig(env, request.url);
        return jsonResponse({ enabled: cfg.configured }, 200);
      }

      if (method === "GET" && pathname === "/api/auth/google/start") {
        const isHttps = new URL(request.url).protocol === "https:";
        const mode = urlObj.searchParams.get("mode") === "signup" ? "signup" : "login";
        const redirectTarget = urlObj.searchParams.get("redirect") || "/";
        const failPath = mode === "signup" ? "/sign-up" : "/login";

        const cfg = getGoogleOAuthConfig(env, request.url);
        if (!cfg.configured) {
          const errUrl = new URL(failPath, urlObj.origin);
          errUrl.searchParams.set("oauth_error", "not_configured");
          return Response.redirect(errUrl.toString(), 302);
        }

        try {
          const authReq = await createGoogleAuthRequest({
            env,
            requestUrl: request.url,
            redirect: redirectTarget,
            mode,
          });
          const headers = new Headers({
            Location: authReq.authorizationUrl,
            "Cache-Control": "no-store",
          });
          headers.append(
            "Set-Cookie",
            `${GOOGLE_OAUTH_COOKIE_NAME}=${encodeURIComponent(authReq.stateCookieValue)}; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=${authReq.maxAgeSec}${isHttps ? "; Secure" : ""}`,
          );
          return new Response(null, { status: 302, headers });
        } catch {
          const errUrl = new URL(failPath, urlObj.origin);
          errUrl.searchParams.set("oauth_error", "failed");
          return Response.redirect(errUrl.toString(), 302);
        }
      }

      if (method === "GET" && pathname === "/api/auth/google/callback") {
        const isHttps = new URL(request.url).protocol === "https:";
        const clearOAuthCookie = `${GOOGLE_OAUTH_COOKIE_NAME}=; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=0${isHttps ? "; Secure" : ""}`;
        const redirectWithError = (errorCode, mode = "login") => {
          const failPath = mode === "signup" ? "/sign-up" : "/login";
          const errUrl = new URL(failPath, urlObj.origin);
          errUrl.searchParams.set("oauth_error", errorCode);
          const headers = new Headers({
            Location: errUrl.toString(),
            "Cache-Control": "no-store",
          });
          headers.append("Set-Cookie", clearOAuthCookie);
          return new Response(null, { status: 302, headers });
        };

        // Always read & verify the signed HttpOnly state cookie first
        const rawCookie = parseCookieHeaderValue(
          request.headers.get("cookie") || "",
          GOOGLE_OAUTH_COOKIE_NAME,
        );
        const stateRecord = rawCookie ? await verifyOAuthStatePayload(rawCookie, env) : null;
        const returnMode = stateRecord?.mode === "signup" ? "signup" : "login";

        // 1. User cancelled or Google returned an OAuth error
        const googleErr = urlObj.searchParams.get("error");
        if (googleErr) {
          const code = googleErr === "access_denied" ? "cancelled" : "oauth_error";
          return redirectWithError(code, returnMode);
        }

        // 2. Validate code, state, and CSRF match
        const code = String(urlObj.searchParams.get("code") || "").trim();
        const returnedState = String(urlObj.searchParams.get("state") || "").trim();
        if (!code || !returnedState || !stateRecord) {
          return redirectWithError("invalid_state", returnMode);
        }
        if (!checkStateMatches(returnedState, stateRecord.state)) {
          return redirectWithError("invalid_state", returnMode);
        }

        // 3. Protect callback against replay reuse
        const isFreshState = await consumeOAuthStateReplayGuard(returnedState, env);
        if (!isFreshState) {
          return redirectWithError("replay", returnMode);
        }

        try {
          const cfg = getGoogleOAuthConfig(env, request.url);
          if (!cfg.configured) {
            return redirectWithError("not_configured", returnMode);
          }

          // 4. Exchange authorization code + PKCE code_verifier server-side
          const tokenResp = await exchangeGoogleAuthCode({
            code,
            codeVerifier: stateRecord.codeVerifier,
            env,
            requestUrl: request.url,
          });

          // 5. Cryptographically verify ID token (RS256 JWKS, iss, aud, exp, nonce, email_verified === true)
          let googleProfile;
          try {
            googleProfile = await verifyGoogleIdToken({
              idToken: tokenResp.id_token,
              expectedClientId: cfg.clientId,
              expectedNonce: stateRecord.nonce,
            });
          } catch (verifyErr) {
            if (verifyErr?.code === "UNVERIFIED_EMAIL") {
              return redirectWithError("unverified_email", returnMode);
            }
            return redirectWithError("invalid_token", returnMode);
          }

          // 6. Find or safely link/create user in existing Nhost app_user table
          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (!graphqlUrl || !adminSecret) {
            return redirectWithError("service_unavailable", returnMode);
          }

          const gqlHeaders = {
            "Content-Type": "application/json",
            "x-hasura-admin-secret": adminSecret,
          };

          // 6a. Lookup by linked Google ID first, then by verified email
          const lookupRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: gqlHeaders,
            body: JSON.stringify({
              query: `query GoogleUserLookup($googleContains: jsonb!, $email: String!) {
                byGoogle: app_user(where: { adresses: { _contains: $googleContains } }, limit: 1) {
                  id firstname lastname email adresses phone status role gender
                }
                byEmail: app_user(where: { email: { _ilike: $email } }, limit: 1) {
                  id firstname lastname email adresses phone status role gender
                }
              }`,
              variables: {
                googleContains: [{ __type: "oauth_google", googleId: googleProfile.googleId }],
                email: googleProfile.email,
              },
            }),
          });
          if (!lookupRes.ok) {
            return redirectWithError("service_unavailable", returnMode);
          }
          const lookupJson = await lookupRes.json().catch(() => null);
          let userRow =
            lookupJson?.data?.byGoogle?.[0] || lookupJson?.data?.byEmail?.[0] || null;
          const isNewGoogleUser = !userRow;

          if (userRow) {
            // Existing account: safely link/refresh Google metadata while preserving roles, status, password, addresses & phone
            const existingMeta = extractGoogleMetaFromAdresses(userRow.adresses);
            if (existingMeta?.googleId && existingMeta.googleId !== googleProfile.googleId) {
              return redirectWithError("account_conflict", returnMode);
            }
            const mergedAdresses = mergeGoogleMetaIntoAdresses(userRow.adresses, googleProfile);
            const patchObj = { adresses: mergedAdresses };
            if (!userRow.firstname && googleProfile.firstName) {
              patchObj.firstname = googleProfile.firstName;
            }
            if (!userRow.lastname && googleProfile.lastName) {
              patchObj.lastname = googleProfile.lastName;
            }
            await fetch(graphqlUrl, {
              method: "POST",
              headers: gqlHeaders,
              body: JSON.stringify({
                query: `mutation LinkGoogleUser($id: uuid!, $changes: user_set_input!) {
                  update_app_user(where: { id: { _eq: $id } }, _set: $changes) {
                    returning { id firstname lastname email adresses phone status role }
                  }
                }`,
                variables: { id: userRow.id, changes: patchObj },
              }),
            }).catch(() => {});
          } else {
            // New user: create in app_user with unguessable non-bcrypt placeholder password_hash
            const randBytes = new Uint8Array(24);
            crypto.getRandomValues(randBytes);
            const randHex = Array.from(randBytes)
              .map((b) => b.toString(16).padStart(2, "0"))
              .join("");
            const newAdresses = mergeGoogleMetaIntoAdresses([], googleProfile);
            const insertRes = await fetch(graphqlUrl, {
              method: "POST",
              headers: gqlHeaders,
              body: JSON.stringify({
                query: `mutation InsertGoogleUser($obj: user_insert_input!) {
                  insert_app_user_one(object: $obj) {
                    id firstname lastname email adresses phone status role
                  }
                }`,
                variables: {
                  obj: {
                    firstname: googleProfile.firstName,
                    lastname: googleProfile.lastName,
                    email: googleProfile.email,
                    password_hash: `google-oauth-only:${randHex}`,
                    status: "user",
                    role: JSON.stringify(["user"]),
                    adresses: newAdresses,
                  },
                },
              }),
            });
            const insertJson = insertRes.ok ? await insertRes.json().catch(() => null) : null;
            userRow = insertJson?.data?.insert_app_user_one || null;
            if (!userRow?.id) {
              return redirectWithError("failed", returnMode);
            }
          }

          // 7. Issue standard signed HttpOnly alwarda_session cookie (preserves existing roles & status)
          const safeUser = {
            id: userRow.id,
            firstName: userRow.firstname || googleProfile.firstName || "",
            lastName: userRow.lastname || googleProfile.lastName || "",
            email: userRow.email || googleProfile.email,
            gender: userRow.gender || "",
            status: userRow.status || "user",
            role: userRow.role || "user",
          };
          const signedToken = await signSessionToken(safeUser, env);
          const successUrl = new URL(stateRecord.redirect || "/", urlObj.origin);
          if (isNewGoogleUser && !safeUser.gender) {
            successUrl.searchParams.set("welcome_gender", "1");
          }
          const headers = new Headers({
            Location: successUrl.toString(),
            "Cache-Control": "no-store",
          });
          headers.append("Set-Cookie", clearOAuthCookie);
          headers.append(
            "Set-Cookie",
            `alwarda_session=${encodeURIComponent(signedToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}${isHttps ? "; Secure" : ""}`,
          );
          return new Response(null, { status: 302, headers });
        } catch {
          return redirectWithError("failed", returnMode);
        }
      }

      if (method === "POST" && pathname === "/api/auth/check-email") {
        try {
          const body = await request.json().catch(() => ({}));
          const email = String(body?.email || "").trim().toLowerCase();
          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
            return jsonResponse({ error: "Enter a valid email" }, 400);
          }
          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Authentication service unavailable" }, 503);
          }
          const gqlRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-hasura-admin-secret": adminSecret,
            },
            body: JSON.stringify({
              query: `query CheckEmail($email: String!) {
                app_user(where: { email: { _ilike: $email } }, limit: 1) { id }
              }`,
              variables: { email },
            }),
          });
          if (!gqlRes.ok) {
            return jsonResponse({ error: "Server error, try again later" }, 502);
          }
          const gqlJson = await gqlRes.json().catch(() => null);
          const exists = Boolean(gqlJson?.data?.app_user?.[0]?.id);
          return jsonResponse({ available: !exists }, 200);
        } catch {
          return jsonResponse({ error: "Server error, try again later" }, 500);
        }
      }

      if (method === "POST" && pathname === "/api/auth/register") {
        try {
          const body = await request.json().catch(() => ({}));
          const firstName = String(body?.firstName || "").trim().slice(0, 100);
          const lastName = String(body?.lastName || "").trim().slice(0, 100);
          const email = String(body?.email || "").trim().toLowerCase();
          const password = String(body?.password || "");
          const rawPhone = String(body?.phone || "").trim().slice(0, 40);
          const rawGender = String(body?.gender || "").trim().toLowerCase();
          const safeGender = rawGender === "male" || rawGender === "female" ? rawGender : null;

          if (!firstName) {
            return jsonResponse({ error: "First name is required" }, 400);
          }
          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
            return jsonResponse({ error: "Enter a valid email" }, 400);
          }
          if (!password || password.length < 8 || password.length > 72) {
            return jsonResponse({ error: "Password must be at least 8 characters" }, 400);
          }

          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Authentication service unavailable" }, 503);
          }
          const gqlHeaders = {
            "Content-Type": "application/json",
            "x-hasura-admin-secret": adminSecret,
          };

          const checkRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: gqlHeaders,
            body: JSON.stringify({
              query: `query CheckEmailReg($email: String!) {
                app_user(where: { email: { _ilike: $email } }, limit: 1) { id }
              }`,
              variables: { email },
            }),
          });
          if (!checkRes.ok) {
            return jsonResponse({ error: "Server error, try again later" }, 502);
          }
          const checkJson = await checkRes.json().catch(() => null);
          if (checkJson?.data?.app_user?.[0]?.id) {
            return jsonResponse({ error: "This email is already registered" }, 409);
          }

          const bcryptMod = await import("bcryptjs");
          const bcrypt = bcryptMod.default || bcryptMod;
          const passwordHash = await bcrypt.hash(password, 10);

          const insertObj = {
            firstname: firstName,
            lastname: lastName || null,
            email,
            password_hash: passwordHash,
            phone: rawPhone ? [rawPhone] : [],
            status: "user",
            role: JSON.stringify(["user"]),
            ...(safeGender ? { gender: safeGender } : {}),
          };

          const insRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: gqlHeaders,
            body: JSON.stringify({
              query: `mutation RegisterUser($obj: user_insert_input!) {
                insert_app_user_one(object: $obj) {
                  id firstname lastname email phone status role gender
                }
              }`,
              variables: { obj: insertObj },
            }),
          });
          const insJson = await insRes.json().catch(() => null);
          if (!insRes.ok || insJson?.errors?.length) {
            const errMsg = JSON.stringify(insJson?.errors || "");
            if (errMsg.includes("23505") || errMsg.toLowerCase().includes("unique")) {
              return jsonResponse({ error: "This email is already registered" }, 409);
            }
            return jsonResponse({ error: "Could not create the account" }, 502);
          }
          const row = insJson?.data?.insert_app_user_one;
          if (!row?.id) {
            return jsonResponse({ error: "Could not create the account" }, 502);
          }

          const safeUser = {
            id: row.id,
            firstName: row.firstname || firstName,
            lastName: row.lastname || "",
            email: row.email || email,
            gender: row.gender || safeGender || "",
            status: row.status || "user",
            role: row.role || "user",
          };
          const isHttps = new URL(request.url).protocol === "https:";
          const signedToken = await signSessionToken(safeUser, env);
          const res = jsonResponse({ user: safeUser }, 201);
          const headers = new Headers(res.headers);
          headers.append(
            "Set-Cookie",
            `alwarda_session=${encodeURIComponent(signedToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}${isHttps ? "; Secure" : ""}`,
          );
          return new Response(res.body, { status: 201, headers });
        } catch {
          return jsonResponse({ error: "Could not create the account" }, 500);
        }
      }

      if (method === "POST" && pathname === "/api/auth/reset-password") {
        try {
          const body = await request.json().catch(() => ({}));
          const email = String(body?.email || "").trim().toLowerCase();
          const newPassword = String(body?.newPassword || "");
          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
            return jsonResponse({ error: "Enter a valid email" }, 400);
          }
          if (!newPassword || newPassword.length < 8 || newPassword.length > 72) {
            return jsonResponse({ error: "Password must be at least 8 characters" }, 400);
          }
          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Authentication service unavailable" }, 503);
          }
          const gqlHeaders = {
            "Content-Type": "application/json",
            "x-hasura-admin-secret": adminSecret,
          };
          const lookupRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: gqlHeaders,
            body: JSON.stringify({
              query: `query LookupResetUser($email: String!) {
                app_user(where: { email: { _ilike: $email } }, limit: 1) {
                  id firstname lastname email status role gender
                }
              }`,
              variables: { email },
            }),
          });
          const lookupJson = lookupRes.ok ? await lookupRes.json().catch(() => null) : null;
          const row = lookupJson?.data?.app_user?.[0] || null;
          if (!row?.id) {
            return jsonResponse({ error: "No account found with this email" }, 404);
          }
          const bcryptMod = await import("bcryptjs");
          const bcrypt = bcryptMod.default || bcryptMod;
          const passwordHash = await bcrypt.hash(newPassword, 10);

          const updRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: gqlHeaders,
            body: JSON.stringify({
              query: `mutation ResetPassword($id: uuid!, $hash: String!) {
                update_app_user(where: { id: { _eq: $id } }, _set: { password_hash: $hash }) {
                  affected_rows
                }
              }`,
              variables: { id: row.id, hash: passwordHash },
            }),
          });
          const updJson = updRes.ok ? await updRes.json().catch(() => null) : null;
          if (!updRes.ok || updJson?.errors?.length) {
            return jsonResponse({ error: "Could not update password" }, 502);
          }

          const safeUser = {
            id: row.id,
            firstName: row.firstname || "",
            lastName: row.lastname || "",
            email: row.email || email,
            gender: row.gender || "",
            status: row.status || "user",
            role: row.role || "user",
          };
          const isHttps = new URL(request.url).protocol === "https:";
          const signedToken = await signSessionToken(safeUser, env);
          const res = jsonResponse({ user: safeUser }, 200);
          const headers = new Headers(res.headers);
          headers.append(
            "Set-Cookie",
            `alwarda_session=${encodeURIComponent(signedToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}${isHttps ? "; Secure" : ""}`,
          );
          return new Response(res.body, { status: 200, headers });
        } catch {
          return jsonResponse({ error: "Could not update password" }, 500);
        }
      }

      if (method === "POST" && pathname === "/api/auth/login") {
        try {
          const body = await request.json().catch(() => ({}));
          const identifier = String(body?.identifier || body?.email || "").trim();
          const password = String(body?.password || "");
          if (!identifier || !password) {
            return jsonResponse({ error: "Invalid email or password" }, 400);
          }
          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Authentication service unavailable" }, 503);
          }
          const gqlRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-hasura-admin-secret": adminSecret,
            },
            body: JSON.stringify({
              query: `query LoginLookup($id: String!) {
                app_user(where: { _or: [{ email: { _ilike: $id } }, { firstname: { _ilike: $id } }] }, limit: 1) {
                  id
                  firstname
                  lastname
                  email
                  password_hash
                  status
                  role
                  gender
                }
              }`,
              variables: { id: identifier },
            }),
          });
          if (!gqlRes.ok) {
            return jsonResponse({ error: "Authentication lookup failed" }, 502);
          }
          const gqlJson = await gqlRes.json().catch(() => null);
          const row = gqlJson?.data?.app_user?.[0] || null;
          if (!row || !row.password_hash) {
            return jsonResponse({ error: "Invalid email or password" }, 401);
          }
          const bcryptMod = await import("bcryptjs");
          const bcrypt = bcryptMod.default || bcryptMod;
          const valid = await bcrypt.compare(password, row.password_hash);
          if (!valid) {
            return jsonResponse({ error: "Invalid email or password" }, 401);
          }
          const safeUser = {
            id: row.id,
            firstName: row.firstname || "",
            lastName: row.lastname || "",
            email: row.email || "",
            gender: row.gender || "",
            status: row.status || "user",
            role: row.role || "user",
          };
          const isHttps = new URL(request.url).protocol === "https:";
          const signedToken = await signSessionToken(safeUser, env);
          const res = jsonResponse({ user: safeUser }, 200);
          const headers = new Headers(res.headers);
          headers.append(
            "Set-Cookie",
            `alwarda_session=${encodeURIComponent(signedToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}${isHttps ? "; Secure" : ""}`,
          );
          return new Response(res.body, { status: 200, headers });
        } catch (err) {
          return jsonResponse({ error: "Authentication failed" }, 500);
        }
      }

      if ((method === "POST" || method === "PATCH") && pathname === "/api/auth/profile") {
        try {
          const session = await getVerifiedSession(request, env);
          if (!session?.uid) {
            return jsonResponse({ error: "Unauthorized" }, 401);
          }
          const body = await request.json().catch(() => ({}));
          const firstName = String(body?.firstName || "").trim().slice(0, 100);
          const lastName = String(body?.lastName || "").trim().slice(0, 100);
          const rawPhone = String(body?.phone || "").trim().slice(0, 40);
          const rawGender = String(body?.gender || "").trim().toLowerCase();

          if (!firstName) {
            return jsonResponse({ error: "First name is required" }, 400);
          }
          if (rawGender !== "" && rawGender !== "male" && rawGender !== "female") {
            return jsonResponse({ error: "Invalid gender value" }, 400);
          }

          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Service unavailable" }, 503);
          }

          // Strictly whitelist self-editable fields: never allow changing email, status, or role here
          const changes = {
            firstname: firstName,
            lastname: lastName || null,
            gender: rawGender || null,
            phone: rawPhone ? [rawPhone] : [],
          };

          const updRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-hasura-admin-secret": adminSecret,
            },
            body: JSON.stringify({
              query: `mutation UpdateOwnProfile($id: uuid!, $changes: user_set_input!) {
                update_app_user(where: { id: { _eq: $id } }, _set: $changes) {
                  returning { id firstname lastname email phone status role gender }
                }
              }`,
              variables: { id: session.uid, changes },
            }),
          });
          const updJson = updRes.ok ? await updRes.json().catch(() => null) : null;
          const updatedRow = updJson?.data?.update_app_user?.returning?.[0] || null;
          if (!updRes.ok || updJson?.errors?.length || !updatedRow) {
            return jsonResponse({ error: "Could not update profile" }, 502);
          }

          const safeUser = {
            id: updatedRow.id,
            firstName: updatedRow.firstname || firstName,
            lastName: updatedRow.lastname || "",
            email: updatedRow.email || session.email || "",
            gender: updatedRow.gender || "",
            status: updatedRow.status || session.status || "user",
            role: updatedRow.role || session.roles || "user",
          };
          const isHttps = new URL(request.url).protocol === "https:";
          const signedToken = await signSessionToken(safeUser, env);
          const res = jsonResponse({ ok: true, user: safeUser }, 200);
          const headers = new Headers(res.headers);
          headers.append(
            "Set-Cookie",
            `alwarda_session=${encodeURIComponent(signedToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}${isHttps ? "; Secure" : ""}`,
          );
          return new Response(res.body, { status: 200, headers });
        } catch {
          return jsonResponse({ error: "Could not update profile" }, 500);
        }
      }

      if (method === "POST" && pathname === "/api/auth/gender") {
        try {
          const session = await getVerifiedSession(request, env);
          if (!session?.uid) {
            return jsonResponse({ error: "Unauthorized" }, 401);
          }
          const body = await request.json().catch(() => ({}));
          const rawGender = String(body?.gender || "").trim().toLowerCase();
          if (rawGender !== "male" && rawGender !== "female" && rawGender !== "") {
            return jsonResponse({ error: "Invalid gender value" }, 400);
          }
          const safeGender = rawGender || null;
          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Service unavailable" }, 503);
          }
          const updRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-hasura-admin-secret": adminSecret,
            },
            body: JSON.stringify({
              query: `mutation UpdateUserGender($id: uuid!, $gender: String) {
                update_app_user(where: { id: { _eq: $id } }, _set: { gender: $gender }) {
                  returning { id firstname lastname email status role gender }
                }
              }`,
              variables: { id: session.uid, gender: safeGender },
            }),
          });
          const updJson = updRes.ok ? await updRes.json().catch(() => null) : null;
          const updatedRow = updJson?.data?.update_app_user?.returning?.[0] || null;
          if (!updRes.ok || updJson?.errors?.length || !updatedRow) {
            return jsonResponse({ error: "Could not save gender" }, 502);
          }
          const safeUser = {
            id: updatedRow.id,
            firstName: updatedRow.firstname || session.firstName || "",
            lastName: updatedRow.lastname || session.lastName || "",
            email: updatedRow.email || session.email || "",
            gender: updatedRow.gender || "",
            status: updatedRow.status || session.status || "user",
            role: updatedRow.role || session.roles || "user",
          };
          const isHttps = new URL(request.url).protocol === "https:";
          const signedToken = await signSessionToken(safeUser, env);
          const res = jsonResponse({ ok: true, gender: safeUser.gender, user: safeUser }, 200);
          const headers = new Headers(res.headers);
          headers.append(
            "Set-Cookie",
            `alwarda_session=${encodeURIComponent(signedToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}${isHttps ? "; Secure" : ""}`,
          );
          return new Response(res.body, { status: 200, headers });
        } catch {
          return jsonResponse({ error: "Could not save gender" }, 500);
        }
      }

      if (method === "GET" && pathname === "/api/auth/me") {
        const session = await getVerifiedSession(request, env);
        if (!session) {
          return jsonResponse({ authenticated: false, user: null }, 401);
        }
        return jsonResponse({
          authenticated: true,
          user: {
            id: session.uid,
            firstName: session.firstName || "",
            lastName: session.lastName || "",
            email: session.email || "",
            gender: session.gender || "",
            status: session.status || "user",
            roles: Array.isArray(session.roles) ? session.roles : ["user"],
            role: Array.isArray(session.roles) ? session.roles[0] || "user" : "user",
          },
        });
      }

      if (method === "POST" && pathname === "/api/auth/logout") {
        const revokeRes = await revokeSessionFromRequest(request, env);
        if (revokeRes && revokeRes.ok === false) {
          return jsonResponse({ error: "Session revocation service unavailable" }, 503);
        }
        const isHttps = new URL(request.url).protocol === "https:";
        const res = jsonResponse({ ok: true }, 200);
        const headers = new Headers(res.headers);
        headers.append(
          "Set-Cookie",
          `alwarda_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps ? "; Secure" : ""}`,
        );
        headers.append(
          "Set-Cookie",
          `user=; Path=/; SameSite=Lax; Max-Age=0${isHttps ? "; Secure" : ""}`,
        );
        return new Response(res.body, { status: 200, headers });
      }

      if (method === "POST" && pathname === "/api/prelaunch/notify") {
        try {
          const MAX_BODY_BYTES = 4096;
          const contentLen = Number(request.headers.get("content-length") || 0);
          if (Number.isFinite(contentLen) && contentLen > MAX_BODY_BYTES) {
            return jsonResponse({ error: "Request body too large." }, 413);
          }
          const rawText = await request.text();
          if (rawText.length > MAX_BODY_BYTES) {
            return jsonResponse({ error: "Request body too large." }, 413);
          }
          let body = {};
          try {
            body = rawText ? JSON.parse(rawText) : {};
          } catch {
            return jsonResponse({ error: "Invalid JSON payload." }, 400);
          }
          if (!body || typeof body !== "object" || Array.isArray(body)) {
            return jsonResponse({ error: "Invalid request payload." }, 400);
          }

          // Honeypot anti-abuse check
          if (String(body.website || body.companyWebsite || "").trim().length > 0) {
            return jsonResponse({ error: "Invalid submission." }, 400);
          }

          const email = String(body.email || "").trim().toLowerCase();
          const launchConsent = body.launchNotificationConsent === true;
          const marketingConsent = body.marketingNewsletterConsent === true;

          if (
            !email ||
            email.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
          ) {
            return jsonResponse(
              { error: "Please provide a valid email address." },
              400,
            );
          }
          if (!launchConsent) {
            return jsonResponse(
              {
                error:
                  "Explicit consent is required for the one-time launch notification.",
              },
              400,
            );
          }

          // Fail closed: never return 201 if persistent KV storage is unavailable
          if (
            !env?.PRELAUNCH_NOTIFY_KV ||
            typeof env.PRELAUNCH_NOTIFY_KV.put !== "function"
          ) {
            return jsonResponse(
              {
                error:
                  "Launch notification storage is temporarily unavailable.",
                code: "PRELAUNCH_STORAGE_UNAVAILABLE",
              },
              503,
            );
          }

          const nowMs = Date.now();
          const retentionDays = 30;
          const retentionSeconds = retentionDays * 24 * 60 * 60;
          const rawUtm = body.utm && typeof body.utm === "object" ? body.utm : {};
          const cleanUtm = {};
          for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
            const val = String(rawUtm[key] || "").trim().slice(0, 64);
            if (val && /^[a-zA-Z0-9._-]+$/.test(val)) {
              cleanUtm[key] = val;
            }
          }

          const record = {
            email,
            launchNotificationConsent: true,
            marketingNewsletterConsent: marketingConsent,
            consentedAt: new Date(nowMs).toISOString(),
            expiresAt: new Date(nowMs + retentionSeconds * 1000).toISOString(),
            retentionDays,
            utm: Object.keys(cleanUtm).length > 0 ? cleanUtm : undefined,
          };

          try {
            await env.PRELAUNCH_NOTIFY_KV.put(
              `prelaunch:${email}`,
              JSON.stringify(record),
              { expirationTtl: retentionSeconds },
            );
          } catch {
            return jsonResponse(
              {
                error:
                  "Launch notification storage is temporarily unavailable.",
                code: "PRELAUNCH_STORAGE_UNAVAILABLE",
              },
              503,
            );
          }

          return jsonResponse(
            {
              ok: true,
              status: "subscribed_prelaunch_only",
              isOrder: false,
              launchNotificationConsent: true,
              marketingNewsletterConsent: marketingConsent,
              consentedAt: record.consentedAt,
              expiresAt: record.expiresAt,
              retentionDays,
              utm: record.utm || null,
            },
            201,
          );
        } catch {
          return jsonResponse({ error: "Could not process request." }, 500);
        }
      }

      if (method === "POST" && pathname === "/api/prelaunch/unsubscribe") {
        try {
          const MAX_BODY_BYTES = 4096;
          const contentLen = Number(request.headers.get("content-length") || 0);
          if (Number.isFinite(contentLen) && contentLen > MAX_BODY_BYTES) {
            return jsonResponse({ error: "Request body too large." }, 413);
          }
          const rawText = await request.text();
          if (rawText.length > MAX_BODY_BYTES) {
            return jsonResponse({ error: "Request body too large." }, 413);
          }
          let body = {};
          try {
            body = rawText ? JSON.parse(rawText) : {};
          } catch {
            return jsonResponse({ error: "Invalid JSON payload." }, 400);
          }
          if (!body || typeof body !== "object" || Array.isArray(body)) {
            return jsonResponse({ error: "Invalid request payload." }, 400);
          }
          if (String(body.website || body.companyWebsite || "").trim().length > 0) {
            return jsonResponse({ error: "Invalid submission." }, 400);
          }

          const email = String(body.email || "").trim().toLowerCase();
          if (
            !email ||
            email.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
          ) {
            return jsonResponse(
              { error: "Please provide a valid email address." },
              400,
            );
          }

          // Fail closed: never claim deletion succeeded if storage is unavailable
          if (
            !env?.PRELAUNCH_NOTIFY_KV ||
            typeof env.PRELAUNCH_NOTIFY_KV.delete !== "function"
          ) {
            return jsonResponse(
              {
                error:
                  "Launch notification storage is temporarily unavailable.",
                code: "PRELAUNCH_STORAGE_UNAVAILABLE",
              },
              503,
            );
          }

          try {
            await env.PRELAUNCH_NOTIFY_KV.delete(`prelaunch:${email}`);
          } catch {
            return jsonResponse(
              {
                error:
                  "Launch notification storage is temporarily unavailable.",
                code: "PRELAUNCH_STORAGE_UNAVAILABLE",
              },
              503,
            );
          }

          return jsonResponse(
            {
              ok: true,
              status: "unsubscribed",
              unsubscribedAt: new Date().toISOString(),
            },
            200,
          );
        } catch {
          return jsonResponse({ error: "Could not process unsubscribe request." }, 500);
        }
      }

      if (method === "POST" && pathname === "/api/gdpr/request") {
        try {
          const body = await request.json().catch(() => ({}));
          const fullName = String(body?.fullName || "").trim();
          const email = String(body?.email || "").trim().toLowerCase();
          const requestType = String(body?.requestType || "").trim();
          const details = String(body?.details || "").trim();
          const ALLOWED_GDPR_TYPES = new Set([
            "Access my personal data",
            "Correct my personal data",
            "Delete my personal data",
            "Restrict processing",
            "Object to processing",
            "Data portability",
            "Withdraw consent",
            "Other privacy request",
          ]);
          if (!fullName || !email || !ALLOWED_GDPR_TYPES.has(requestType)) {
            return jsonResponse({ error: "Invalid privacy request fields" }, 400);
          }
          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (graphqlUrl && adminSecret) {
            await fetch(graphqlUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-hasura-admin-secret": adminSecret,
              },
              body: JSON.stringify({
                query: `mutation InsertGdprRequest($obj: inquiries_insert_input!) {
                  insert_inquiries_one(object: $obj) { id }
                }`,
                variables: {
                  obj: {
                    interlocutors_info: {
                      type: "gdpr_request",
                      requestType,
                      userId: body?.userId || null,
                      userName: fullName,
                      userEmail: email,
                      submittedAt: new Date().toISOString(),
                    },
                    chat: [
                      {
                        sender: "user",
                        text: `[GDPR Request: ${requestType}] ${details || "No additional details provided."}`,
                        timestamp: new Date().toISOString(),
                      },
                    ],
                    notifications_admin: 1,
                    notifications_user: 0,
                  },
                },
              }),
            }).catch(() => {});
          }
          return jsonResponse({
            ok: true,
            message:
              "Your request has been submitted. We may contact you to verify your identity before processing it.",
          });
        } catch {
          return jsonResponse({ error: "Could not record privacy request" }, 500);
        }
      }

      if (method === "POST" && pathname === "/api/gdpr/delete-account") {
        try {
          // Strictly require a cryptographically verified HMAC HttpOnly session cookie (never trust JS-accessible user cookie)
          const verifiedSession = await getVerifiedSession(request, env);
          const verifiedUid = verifiedSession?.uid || null;
          const body = await request.json().catch(() => ({}));
          const targetUserId = body?.userId;
          if (!verifiedUid || !targetUserId || String(verifiedUid) !== String(targetUserId)) {
            return jsonResponse({ error: "Unauthorized account deletion request" }, 401);
          }
          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (graphqlUrl && adminSecret) {
            await fetch(graphqlUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-hasura-admin-secret": adminSecret,
              },
              body: JSON.stringify({
                query: `mutation DeleteUserAndCart($id: uuid!) {
                  delete_cart(where: { user_id: { _eq: $id } }) { affected_rows }
                  delete_app_user(where: { id: { _eq: $id } }) { affected_rows }
                }`,
                variables: { id: verifiedUid },
              }),
            }).catch(() => {});
          }
          await revokeSessionFromRequest(request, env);
          const isHttps = new URL(request.url).protocol === "https:";
          const res = jsonResponse({
            ok: true,
            retainedAccountingRecords: true,
            message:
              "Account deleted. Accounting and transaction records may be retained where required by applicable law.",
          });
          const headers = new Headers(res.headers);
          headers.append(
            "Set-Cookie",
            `alwarda_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps ? "; Secure" : ""}`,
          );
          headers.append(
            "Set-Cookie",
            `user=; Path=/; SameSite=Lax; Max-Age=0${isHttps ? "; Secure" : ""}`,
          );
          return new Response(res.body, { status: 200, headers });
        } catch {
          return jsonResponse({ error: "Could not process account deletion" }, 500);
        }
      }

      if (method === "GET" && pathname === "/api/store/readiness") {
        const readiness = evaluateLaunchReadiness(OPERATOR_CONFIG);
        return jsonResponse({
          ok: true,
          ...readiness,
          supportedCountries: OPERATOR_CONFIG.supportedCountries.map((c) => c.code),
          disabledCountries: OPERATOR_CONFIG.disabledCountries.map((c) => c.code),
          paymentMethods: OPERATOR_CONFIG.supportedPaymentMethods,
        });
      }

      if (method === "POST" && pathname === "/api/orders") {
        if (String(env?.PRE_LAUNCH_MODE || "").toLowerCase() === "true") {
          return jsonResponse(
            {
              error:
                "Al-Warda is currently in pre-launch testing and is not accepting orders or payments.",
              code: "PRE_LAUNCH_ORDERS_DISABLED",
            },
            503,
          );
        }
        try {
          const session = await getVerifiedSession(request, env);
          const body = await request.json().catch(() => null);
          if (!body || typeof body !== "object" || Array.isArray(body)) {
            return jsonResponse({ error: "Invalid order request body" }, 400);
          }
          const paymentMethod = String(body.paymentMethod || "cash_on_delivery");
          const isProdOrderEnv = String(env?.ENVIRONMENT || "").toLowerCase() === "production";
          const codExplicitlyEnabled =
            String(env?.ENABLE_CASH_ON_DELIVERY || "").toLowerCase() === "true";
          if (isProdOrderEnv && !codExplicitlyEnabled) {
            return jsonResponse(
              {
                error:
                  "Cash on delivery is not currently enabled. Please complete checkout via PayPal.",
                code: "PAYMENT_METHOD_NOT_ENABLED",
              },
              400,
            );
          }
          if (paymentMethod !== "cash_on_delivery") {
            return jsonResponse(
              { error: "Only cash_on_delivery is currently enabled without a verified payment gateway" },
              400,
            );
          }
          if (body.consents?.terms?.accepted !== true) {
            return jsonResponse({ error: "Terms and Conditions acceptance is required" }, 400);
          }
          const rawItems = Array.isArray(body.items) ? body.items : [];
          if (rawItems.length === 0 || rawItems.length > 50) {
            return jsonResponse({ error: "Order must contain between 1 and 50 items" }, 400);
          }
          for (const it of rawItems) {
            const qty = Number(it?.quantity);
            if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
              return jsonResponse({ error: "Invalid item quantity" }, 400);
            }
          }
          const idempotencyKey = String(body.idempotencyKey || "").trim();
          const ownerScope = session ? String(session.uid) : "guest";
          const scopedIdemKey = idempotencyKey ? `${ownerScope}:${idempotencyKey}` : "";
          const payloadFingerprint = JSON.stringify({
            items: rawItems.map((i) => ({ id: String(i.id), q: Number(i.quantity) })),
            couponCode: body.couponCode ? String(body.couponCode).trim().toUpperCase() : null,
            paymentMethod,
          });

          // Check DB-backed idempotency + concurrent in-flight lock
          if (scopedIdemKey && PROCESSED_ORDER_KEYS.has(scopedIdemKey)) {
            const existing = PROCESSED_ORDER_KEYS.get(scopedIdemKey);
            if (existing.pending) {
              return jsonResponse({ error: "Concurrent duplicate order request in progress" }, 409);
            }
            if (existing.fingerprint !== payloadFingerprint) {
              return jsonResponse(
                { error: "Idempotency key reused with incompatible order contents" },
                409,
              );
            }
            return jsonResponse({ ok: true, duplicate: true, order: existing.order }, 200);
          }

          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Order database unavailable" }, 503);
          }

          if (scopedIdemKey) {
            PROCESSED_ORDER_KEYS.set(scopedIdemKey, { pending: true, fingerprint: payloadFingerprint });
            // Also check database for persisted idempotency record across Worker restarts/isolates
            const existingDbRes = await fetch(graphqlUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-hasura-admin-secret": adminSecret,
              },
              body: JSON.stringify({
                query: `query LookupOrderIdempotency($key: String!, $uid: uuid) {
                  orders_in_progress(
                    where: {
                      idempotency_key: { _eq: $key }
                      user_id: { _eq: $uid }
                    }
                    limit: 1
                  ) {
                    id
                    payload_hash
                    content
                  }
                }`,
                variables: { key: idempotencyKey, uid: session ? session.uid : null },
              }),
            }).catch(() => null);
            const existingDbJson = existingDbRes?.ok ? await existingDbRes.json().catch(() => null) : null;
            const dbMatch = existingDbJson?.data?.orders_in_progress?.[0] || null;
            if (dbMatch) {
              if (dbMatch.payload_hash && dbMatch.payload_hash !== payloadFingerprint) {
                PROCESSED_ORDER_KEYS.delete(scopedIdemKey);
                return jsonResponse(
                  { error: "Idempotency key reused with incompatible order contents" },
                  409,
                );
              }
              PROCESSED_ORDER_KEYS.set(scopedIdemKey, {
                pending: false,
                fingerprint: payloadFingerprint,
                order: dbMatch.content,
              });
              return jsonResponse({ ok: true, duplicate: true, order: dbMatch.content }, 200);
            }
          }

          // Fetch authoritative product prices & stock from stocks table (supports stock id, slug, link, or title)
          const stockLookup = await resolveAuthoritativeOrderStocks(graphqlUrl, adminSecret, rawItems, {
            env,
            locale: body.locale || "",
          });
          if (stockLookup.error) {
            if (scopedIdemKey) PROCESSED_ORDER_KEYS.delete(scopedIdemKey);
            return jsonResponse(
              {
                error: stockLookup.error,
                ...(stockLookup.code ? { code: stockLookup.code } : {}),
                ...(stockLookup.unverifiedStockIds
                  ? { unverifiedStockIds: stockLookup.unverifiedStockIds }
                  : {}),
              },
              stockLookup.status || 400,
            );
          }
          const { itemsSubtotal, verifiedItems } = stockLookup;

          // Server-side destination country & shipping validation (BG, RO, GR only; HU disabled)
          const addr = body.address && typeof body.address === "object" ? body.address : {};
          const resolvedCountryCode = normalizeDeliveryCountryCode(
            addr.country || "",
            addr.countryIso || "",
          );
          if (!isDestinationCountryAllowed(resolvedCountryCode, OPERATOR_CONFIG)) {
            if (scopedIdemKey) PROCESSED_ORDER_KEYS.delete(scopedIdemKey);
            return jsonResponse(
              {
                error:
                  resolvedCountryCode === "HU"
                    ? "Delivery to Hungary is currently disabled pending shipping, tax, and legal verification."
                    : "Delivery is currently supported only in Bulgaria, Romania, and Greece.",
                code: "UNSUPPORTED_DESTINATION_COUNTRY",
                countryCode: resolvedCountryCode,
              },
              400,
            );
          }
          // Server-side delivery point & courier address verification (never trust frontend office details)
          const deliveryCheck = await resolveAndValidateOrderDelivery({
            deliveryMethodId: body.deliveryMethodId || "",
            deliverySelection: body.deliverySelection || body.delivery || null,
            address: addr,
            countryCode: resolvedCountryCode,
            env,
          });
          if (!deliveryCheck.ok) {
            if (scopedIdemKey) PROCESSED_ORDER_KEYS.delete(scopedIdemKey);
            return jsonResponse(
              {
                error: deliveryCheck.error || "Invalid delivery selection",
                code: deliveryCheck.code || "DELIVERY_VALIDATION_FAILED",
              },
              deliveryCheck.status || 400,
            );
          }
          const verifiedDelivery = deliveryCheck.delivery;
          const canonicalAddr =
            verifiedDelivery?.delivery_type === "office" ||
            verifiedDelivery?.delivery_type === "locker"
              ? {
                  ...addr,
                  city: verifiedDelivery.delivery_city || addr.city || "",
                  street:
                    verifiedDelivery.delivery_full_address ||
                    verifiedDelivery.delivery_office_name ||
                    addr.street ||
                    "",
                  postalCode: verifiedDelivery.postCode || addr.postalCode || "",
                  officeId: verifiedDelivery.delivery_office_id,
                  officeCode: verifiedDelivery.delivery_office_code,
                  officeName: verifiedDelivery.delivery_office_name,
                  deliveryProvider: verifiedDelivery.delivery_provider,
                  deliveryType: verifiedDelivery.delivery_type,
                }
              : addr;

          const shippingQuote = calculateBlazoShippingQuote({
            country: canonicalAddr.country || "",
            countryIso: canonicalAddr.countryIso || "",
            city: canonicalAddr.city || "",
            street: canonicalAddr.street || "",
            methodId: body.deliveryMethodId || "",
            subtotalEur: itemsSubtotal,
            hasPickupPoint: Boolean(verifiedDelivery?.delivery_office_id),
          });
          let shippingCost = Number((shippingQuote?.shippingCostEur ?? 0).toFixed(2));

          // Server-side coupon validation (never trust frontend discount amount)
          let couponDeduction = 0;
          let appliedCouponSnapshot = null;
          if (body.couponCode) {
            const cleanCode = String(body.couponCode).trim().toUpperCase();
            const couponRes = await fetch(graphqlUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-hasura-admin-secret": adminSecret,
              },
              body: JSON.stringify({
                query: `query LookupCoupon($code: String!) {
                  coupons(where: { code: { _eq: $code } }, limit: 1) {
                    id code name starts_at ends_at action
                  }
                }`,
                variables: { code: cleanCode },
              }),
            });
            const couponJson = couponRes.ok ? await couponRes.json().catch(() => null) : null;
            const dbCoupon =
              couponJson?.data?.coupons?.[0] ||
              (isTestOneCentCode(cleanCode)
                ? {
                    id: "builtin-test-001",
                    code: cleanCode,
                    name: "Test €0.01",
                    action: { type: "test_one_cent", applyToShipping: true, usageType: "unlimited" },
                  }
                : null);
            const validation = validateCouponForCart({
              coupon: dbCoupon,
              itemsSubtotal,
              shippingCost,
              user: session
                ? { id: session.uid, status: session.status, roles: session.roles }
                : null,
              language: "en",
            });
            if (!validation.valid) {
              return jsonResponse({ error: validation.error || "Invalid coupon" }, 400);
            }
            if (validation.isTestOneCent) {
              shippingCost = 0;
              couponDeduction = Number(Math.max(0, itemsSubtotal - 0.01).toFixed(2));
            } else if (validation.isFreeShipping) {
              couponDeduction = shippingCost;
              shippingCost = 0;
            } else {
              couponDeduction = Number((validation.deduction || 0).toFixed(2));
            }
            appliedCouponSnapshot = {
              id: dbCoupon.id,
              code: dbCoupon.code,
              deductionEur: couponDeduction,
              isFreeShipping: Boolean(validation.isFreeShipping),
            };
          }

          const finalTotal = Number(Math.max(0, itemsSubtotal + shippingCost - (appliedCouponSnapshot?.isFreeShipping ? 0 : couponDeduction)).toFixed(2));
          const orderNumber = `AW-${Math.floor(100000 + Math.random() * 900000)}`;
          const priceSnapshot = {
            currency: "EUR",
            itemsSubtotal,
            shippingCost,
            couponDeduction,
            finalTotal,
            calculatedAt: new Date().toISOString(),
            immutable: true,
          };

          const aromadealCartUrl = buildAromadealAddToCartUrl(verifiedItems);

          const nowIso = new Date().toISOString();
          const orderRecord = {
            orderNumber,
            user_id: session ? session.uid : null,
            status: "pending",
            statusHistory: [
              { status: "pending", at: nowIso, by: "system" },
            ],
            paymentMethod: "cash_on_delivery",
            paymentStatus: "payment_pending",
            items: verifiedItems,
            aromadealCartUrl: aromadealCartUrl || null,
            address: canonicalAddr,
            delivery: verifiedDelivery,
            delivery_provider: verifiedDelivery.delivery_provider,
            delivery_type: verifiedDelivery.delivery_type,
            delivery_office_id: verifiedDelivery.delivery_office_id,
            delivery_office_code: verifiedDelivery.delivery_office_code,
            delivery_office_name: verifiedDelivery.delivery_office_name,
            delivery_city: verifiedDelivery.delivery_city,
            delivery_full_address: verifiedDelivery.delivery_full_address,
            delivery_latitude: verifiedDelivery.delivery_latitude,
            delivery_longitude: verifiedDelivery.delivery_longitude,
            delivery_service_name: verifiedDelivery.delivery_service_name,
            delivery_validation_status: verifiedDelivery.delivery_validation_status,
            coupon: appliedCouponSnapshot,
            priceSnapshot,
            consents: body.consents,
            idempotencyKey: idempotencyKey || null,
          };

          const insertRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-hasura-admin-secret": adminSecret,
            },
            body: JSON.stringify({
              query: `mutation InsertOrder($obj: orders_in_progress_insert_input!) {
                insert_orders_in_progress_one(object: $obj) { id }
              }`,
              variables: {
                obj: {
                  user_id: orderRecord.user_id,
                  status: "pending",
                  ...(aromadealCartUrl ? { link: aromadealCartUrl } : {}),
                  content: {
                    ...orderRecord,
                    idempotencyKey: idempotencyKey || null,
                    payloadHash: payloadFingerprint,
                  },
                },
              },
            }),
          });
          if (!insertRes.ok) {
            if (scopedIdemKey) PROCESSED_ORDER_KEYS.delete(scopedIdemKey);
            return jsonResponse({ error: "Could not persist order" }, 502);
          }

          if (scopedIdemKey) {
            PROCESSED_ORDER_KEYS.set(scopedIdemKey, {
              pending: false,
              fingerprint: payloadFingerprint,
              order: orderRecord,
            });
          }

          // Best-effort customer thank-you & order confirmation email with direct link to the order page
          const orderEmailEnv = { ...(workerEnv || {}), ...(env || {}) };
          const customerEmail =
            session?.email ||
            String(body?.customerEmail || canonicalAddr?.email || "").trim();
          if (customerEmail && isEmailJsConfigured(orderEmailEnv)) {
            const discountAmount = Number(priceSnapshot?.discountAmount || 0);
            const orderEmailPromise = sendEmailJsEmail({
              to: customerEmail,
              template: "order_confirmation",
              data: {
                customerName: canonicalAddr?.recipientName || session?.firstName || "",
                orderId: orderRecord.orderNumber,
                orderNumber: orderRecord.orderNumber,
                orderUrl: `${urlObj.origin}/orders/current?order=${encodeURIComponent(orderRecord.orderNumber)}`,
                language: String(body?.locale || body?.language || "ru"),
                items: verifiedItems.map((it) => ({
                  name: it.name,
                  quantity: it.quantity,
                  price: `€${Number(it.lineTotalEur ?? it.unitPriceEur ?? 0).toFixed(2)}`,
                })),
                subtotal: `€${Number(priceSnapshot?.itemsSubtotal || 0).toFixed(2)}`,
                shipping: `€${Number(priceSnapshot?.shippingCost || 0).toFixed(2)}`,
                ...(discountAmount > 0 ? { discount: `€${discountAmount.toFixed(2)}` } : {}),
                total: `€${Number(priceSnapshot?.finalTotal || 0).toFixed(2)}`,
                paymentMethod: orderRecord.paymentMethod,
              },
              env: orderEmailEnv,
              skipLogging: true,
            }).catch(() => {});
            if (typeof ctx?.waitUntil === "function") {
              ctx.waitUntil(orderEmailPromise);
            }
          }

          return jsonResponse({ ok: true, order: orderRecord }, 201);
        } catch {
          return jsonResponse({ error: "Order creation failed" }, 500);
        }
      }

      // Customer: cancel a pending order (strictly server-verified, concurrency-protected, atomic)
      if (method === "POST" && pathname === "/api/orders/cancel") {
        let lockedOrderId = "";
        try {
          const session = await getVerifiedSession(request, env);
          if (!session?.uid) {
            return jsonResponse({ error: "Authentication required" }, 401);
          }
          const body = await request.json().catch(() => null);
          const orderId = String(body?.orderId || "").trim();
          if (!orderId) return jsonResponse({ error: "Missing orderId" }, 400);

          if (CANCEL_ORDER_INFLIGHT.has(orderId)) {
            return jsonResponse(
              { error: "Cancellation is already in progress", code: "CANCELLATION_IN_PROGRESS" },
              409,
            );
          }
          CANCEL_ORDER_INFLIGHT.add(orderId);
          lockedOrderId = orderId;

          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Order database unavailable" }, 503);
          }

          const gqlHeaders = {
            "Content-Type": "application/json",
            "x-hasura-admin-secret": adminSecret,
          };

          const lookupRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: gqlHeaders,
            body: JSON.stringify({
              query: `query GetOrderForCancel($id: uuid!) {
                orders_in_progress_by_pk(id: $id) { id user_id status content }
              }`,
              variables: { id: orderId },
            }),
          });
          if (!lookupRes.ok) {
            return jsonResponse({ error: "Could not load order" }, 502);
          }
          const lookupJson = await lookupRes.json().catch(() => null);
          const order = lookupJson?.data?.orders_in_progress_by_pk || null;
          if (!order) return jsonResponse({ error: "Order not found" }, 404);
          if (String(order.user_id || "") !== String(session.uid)) {
            return jsonResponse({ error: "Forbidden" }, 403);
          }

          const currentStatus = String(order.status || "pending").toLowerCase();
          // Strictly allow cancellation ONLY while status is pending (or legacy in_progress)
          if (currentStatus !== "pending" && currentStatus !== "in_progress") {
            return jsonResponse(
              {
                error: "Order has already been processed and cannot be cancelled directly",
                code: "ORDER_NOT_CANCELLABLE",
                status: currentStatus,
              },
              409,
            );
          }

          const content =
            order.content && typeof order.content === "object" ? order.content : {};
          const nowIso = new Date().toISOString();
          const prevHistory = Array.isArray(content.statusHistory)
            ? content.statusHistory
            : [{ status: currentStatus, at: content.createdAt || nowIso, by: "system" }];
          const isPaid =
            String(content.paymentStatus || "").toLowerCase() === "payment_received" ||
            Boolean(content.paypal?.captureId) ||
            Boolean(content.paidAt);

          const updatedContent = {
            ...content,
            status: "cancelled",
            paymentStatus: isPaid ? content.paymentStatus : "cancellation",
            ...(isPaid ? { returnStatus: content.returnStatus || "requested" } : {}),
            cancellation: {
              cancelledAt: nowIso,
              cancelledBy: "customer",
              previousStatus: currentStatus,
            },
            statusHistory: [
              ...prevHistory,
              {
                status: "cancelled",
                previousStatus: currentStatus,
                at: nowIso,
                by: "customer",
                actorEmail: session.email || "",
              },
            ],
          };

          // Atomic conditional update: only succeeds if status is still pending/in_progress
          const updateRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: gqlHeaders,
            body: JSON.stringify({
              query: `mutation CancelPendingOrder($id: uuid!, $content: jsonb!) {
                update_orders_in_progress(
                  where: { id: { _eq: $id }, status: { _in: ["pending", "in_progress"] } },
                  _set: { status: "cancelled", content: $content }
                ) {
                  affected_rows
                  returning { id status content }
                }
              }`,
              variables: { id: orderId, content: updatedContent },
            }),
          });
          if (!updateRes.ok) {
            return jsonResponse({ error: "Could not cancel order" }, 502);
          }
          const updateJson = await updateRes.json().catch(() => null);
          const affected = Number(
            updateJson?.data?.update_orders_in_progress?.affected_rows || 0,
          );
          if (affected === 0) {
            return jsonResponse(
              {
                error: "Order status changed and can no longer be cancelled directly",
                code: "ORDER_NOT_CANCELLABLE",
              },
              409,
            );
          }

          return jsonResponse(
            {
              ok: true,
              status: "cancelled",
              order: updateJson?.data?.update_orders_in_progress?.returning?.[0] || null,
            },
            200,
          );
        } catch {
          return jsonResponse({ error: "Order cancellation failed" }, 500);
        } finally {
          if (lockedOrderId) CANCEL_ORDER_INFLIGHT.delete(lockedOrderId);
        }
      }

      // Admin: update order lifecycle status (pending -> ordered -> shipped -> delivered / cancelled)
      // Saves full statusHistory and notifies customer via email.
      if (method === "POST" && pathname === "/api/admin/orders/status") {
        const adminCheck = await requireAdminSession(request, env);
        if (adminCheck.response) return adminCheck.response;
        try {
          const mergedEnv = { ...(workerEnv || {}), ...(env || {}) };
          const { graphqlUrl, adminSecret } = resolveNhostConfig(mergedEnv);
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Order database unavailable" }, 503);
          }

          const body = await request.json().catch(() => null);
          const orderId = String(body?.orderId || "").trim();
          const rawStatus = String(body?.status || "").trim().toLowerCase();
          const normalizedStatus =
            rawStatus === "in_progress"
              ? "pending"
              : rawStatus === "completed"
                ? "delivered"
                : rawStatus;

          if (!orderId || !VALID_ORDER_STATUSES.has(normalizedStatus)) {
            return jsonResponse(
              {
                error: "Invalid orderId or status",
                allowedStatuses: Array.from(VALID_ORDER_STATUSES),
              },
              400,
            );
          }

          const gqlHeaders = {
            "Content-Type": "application/json",
            "x-hasura-admin-secret": adminSecret,
          };

          const getRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: gqlHeaders,
            body: JSON.stringify({
              query: `query GetOrderForStatus($id: uuid!) {
                orders_in_progress_by_pk(id: $id) {
                  id created_at user_id status link content
                }
              }`,
              variables: { id: orderId },
            }),
          });
          const getJson = getRes.ok ? await getRes.json().catch(() => null) : null;
          const orderRow = getJson?.data?.orders_in_progress_by_pk || null;
          if (!orderRow) {
            return jsonResponse({ error: "Order not found" }, 404);
          }

          const prevStatus = String(orderRow.status || "pending").toLowerCase();
          const content =
            orderRow.content && typeof orderRow.content === "object"
              ? { ...orderRow.content }
              : {};
          const nowIso = new Date().toISOString();
          const prevHistory = Array.isArray(content.statusHistory)
            ? content.statusHistory
            : [{ status: prevStatus, at: orderRow.created_at || nowIso, by: "system" }];

          const nextContent = {
            ...content,
            status: normalizedStatus,
            ...(normalizedStatus === "ordered" ? { orderedAt: nowIso } : {}),
            ...(normalizedStatus === "shipped" ? { shippedAt: nowIso } : {}),
            ...(normalizedStatus === "delivered" ? { deliveredAt: nowIso } : {}),
            statusHistory: [
              ...prevHistory,
              {
                status: normalizedStatus,
                previousStatus: prevStatus,
                at: nowIso,
                by: "admin",
                actorEmail: adminCheck.session?.email || "admin",
              },
            ],
          };

          const updRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: gqlHeaders,
            body: JSON.stringify({
              query: `mutation AdminUpdateOrderStatus($id: uuid!, $status: String!, $content: jsonb!) {
                update_orders_in_progress_by_pk(
                  pk_columns: { id: $id },
                  _set: { status: $status, content: $content }
                ) {
                  id created_at user_id status link content
                }
              }`,
              variables: { id: orderId, status: normalizedStatus, content: nextContent },
            }),
          });
          const updJson = updRes.ok ? await updRes.json().catch(() => null) : null;
          const savedOrder = updJson?.data?.update_orders_in_progress_by_pk || null;
          if (!updRes.ok || !savedOrder) {
            return jsonResponse({ error: "Could not update order status" }, 502);
          }

          // Best-effort customer notification email on status change
          const statusEmailPromise = (async () => {
            if (!isEmailJsConfigured(mergedEnv)) return;
            let customerEmail = String(
              content.address?.email ||
                content.paypal?.payerEmail ||
                content.customerEmail ||
                "",
            )
              .trim()
              .toLowerCase();
            if (!customerEmail && orderRow.user_id) {
              const uRes = await fetch(graphqlUrl, {
                method: "POST",
                headers: gqlHeaders,
                body: JSON.stringify({
                  query: `query LookupStatusEmail($id: uuid!) {
                    app_user(where: { id: { _eq: $id } }, limit: 1) { email }
                  }`,
                  variables: { id: orderRow.user_id },
                }),
              }).catch(() => null);
              const uJson = uRes && uRes.ok ? await uRes.json().catch(() => null) : null;
              customerEmail = String(uJson?.data?.app_user?.[0]?.email || "").trim().toLowerCase();
            }
            if (!customerEmail) return;

            const orderNum = content.orderNumber || String(orderRow.id).slice(0, 8);
            const noteMap = {
              ordered:
                "Your order has been placed with our supplier and is now being prepared for shipment.",
              shipped: "Your order has been shipped and is on its way to you.",
              delivered: "Your order has been delivered. Thank you for shopping with Al-Warda Parfumes!",
              cancelled: "Your order has been cancelled.",
              pending: "Your order is awaiting processing.",
            };
            await sendEmailJsEmail({
              to: customerEmail,
              template: "order_status_update",
              data: {
                orderId: orderNum,
                status: normalizedStatus,
                note: noteMap[normalizedStatus] || "",
              },
              env: mergedEnv,
              skipLogging: true,
            }).catch(() => {});
          })();

          if (typeof ctx?.waitUntil === "function") {
            ctx.waitUntil(statusEmailPromise);
          } else {
            await statusEmailPromise.catch(() => {});
          }

          return jsonResponse({ ok: true, order: savedOrder }, 200);
        } catch (err) {
          return jsonResponse(
            { error: err?.message || "Failed to update order status" },
            500,
          );
        }
      }

      // Customer: update delivery contact/address (items are immutable)
      if (method === "POST" && pathname === "/api/orders/update-delivery") {
        try {
          const session = await getVerifiedSession(request, env);
          if (!session?.uid) {
            return jsonResponse({ error: "Authentication required" }, 401);
          }
          const body = await request.json().catch(() => null);
          const orderId = String(body?.orderId || "").trim();
          const patch = body?.address && typeof body.address === "object" ? body.address : {};
          if (!orderId) return jsonResponse({ error: "Missing orderId" }, 400);

          const allowedFields = [
            "recipientName",
            "phone",
            "street",
            "city",
            "postalCode",
            "country",
            "recipientEmail",
          ];
          const filtered = {};
          for (const key of allowedFields) {
            const value = String(patch[key] ?? "").trim();
            if (value) filtered[key] = value.slice(0, 200);
          }
          if (Object.keys(filtered).length === 0) {
            return jsonResponse({ error: "Nothing to update" }, 400);
          }

          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Order database unavailable" }, 503);
          }

          const lookupRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-hasura-admin-secret": adminSecret,
            },
            body: JSON.stringify({
              query: `query GetOrderForDeliveryEdit($id: uuid!) {
                orders_in_progress_by_pk(id: $id) { id user_id status content }
              }`,
              variables: { id: orderId },
            }),
          });
          if (!lookupRes.ok) {
            return jsonResponse({ error: "Could not load order" }, 502);
          }
          const lookupJson = await lookupRes.json().catch(() => null);
          const order = lookupJson?.data?.orders_in_progress_by_pk || null;
          if (!order) return jsonResponse({ error: "Order not found" }, 404);
          if (String(order.user_id || "") !== String(session.uid)) {
            return jsonResponse({ error: "Forbidden" }, 403);
          }
          const currentStatus = String(order.status || "pending").toLowerCase();
          if (currentStatus !== "pending" && currentStatus !== "in_progress") {
            return jsonResponse({ error: "Only pending orders can be changed" }, 409);
          }

          const content =
            order.content && typeof order.content === "object" ? order.content : {};
          const deliveryType = String(
            content.delivery?.delivery_type || content.delivery_type || "",
          ).toLowerCase();
          const isPickupPoint =
            deliveryType === "office" || deliveryType === "locker";
          // Pickup-point orders keep their verified office; only contact fields may change.
          const safePatch = { ...filtered };
          if (isPickupPoint) {
            delete safePatch.street;
            delete safePatch.city;
            delete safePatch.postalCode;
            delete safePatch.country;
          }
          if (Object.keys(safePatch).length === 0) {
            return jsonResponse(
              { error: "Only the contact details can be changed for this order" },
              400,
            );
          }

          const updatedAddress = {
            ...(content.address && typeof content.address === "object"
              ? content.address
              : {}),
            ...safePatch,
          };
          const updatedContent = {
            ...content,
            address: updatedAddress,
            deliveryEditedAt: new Date().toISOString(),
          };
          const updateRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-hasura-admin-secret": adminSecret,
            },
            body: JSON.stringify({
              query: `mutation UpdateOrderDelivery($id: uuid!, $content: jsonb!) {
                update_orders_in_progress_by_pk(pk_columns: { id: $id }, _set: { content: $content }) { id }
              }`,
              variables: { id: orderId, content: updatedContent },
            }),
          });
          if (!updateRes.ok) {
            return jsonResponse({ error: "Could not update order" }, 502);
          }
          return jsonResponse({ ok: true, order: updatedContent }, 200);
        } catch {
          return jsonResponse({ error: "Order update failed" }, 500);
        }
      }

      // PayPal Checkout: public non-secret configuration for frontend SDK
      // In production, regular checkout uses LIVE only; SANDBOX is exposed ONLY to privileged admins when Test is checked.
      if (method === "GET" && pathname === "/api/payments/paypal/config") {
        const paypalEnv = { ...(workerEnv || {}), ...(env || {}) };
        const isProdRuntime = String(paypalEnv?.ENVIRONMENT || "").toLowerCase() === "production";
        const preLaunchBlocked =
          String(paypalEnv?.PRE_LAUNCH_MODE || "").toLowerCase() === "true";
        const publicCfg = isProdRuntime
          ? getPayPalConfig(paypalEnv, { modeOverride: "live" })
          : getPayPalConfig(paypalEnv);
        const session = await getVerifiedSession(request, env);
        const admin = isPrivilegedSession(session);
        const sandboxCfg = admin
          ? getPayPalConfig(paypalEnv, { modeOverride: "sandbox" })
          : null;
        return jsonResponse(
          {
            enabled: publicCfg.configured && !preLaunchBlocked,
            configured: publicCfg.configured,
            clientId: publicCfg.configured ? publicCfg.clientId : "",
            environment: publicCfg.environment,
            currency: "EUR",
            ...(admin && sandboxCfg
              ? {
                  sandbox: {
                    enabled: sandboxCfg.configured && !preLaunchBlocked,
                    configured: sandboxCfg.configured,
                    clientId: sandboxCfg.configured ? sandboxCfg.clientId : "",
                  },
                }
              : {}),
          },
          200,
        );
      }

      // PayPal Checkout: server-side order calculation, DB persistence (orders_in_progress), and PayPal Orders v2 creation
      if (method === "POST" && pathname === "/api/payments/paypal/create-order") {
        const paypalEnv = { ...(workerEnv || {}), ...(env || {}) };
        if (String(paypalEnv?.PRE_LAUNCH_MODE || "").toLowerCase() === "true") {
          return jsonResponse(
            {
              error:
                "Al-Warda is currently in pre-launch testing and is not accepting orders or payments.",
              code: "PRE_LAUNCH_ORDERS_DISABLED",
            },
            503,
          );
        }
        try {
          const session = await getVerifiedSession(request, env);
          const body = await request.json().catch(() => null);
          if (!body || typeof body !== "object" || Array.isArray(body)) {
            return jsonResponse({ error: "Invalid PayPal order request body" }, 400);
          }
          const requestedTestMode = Boolean(body.testMode);
          if (requestedTestMode && !isPrivilegedSession(session)) {
            return jsonResponse(
              { error: "Sandbox test mode requires admin privileges", code: "FORBIDDEN_TEST_MODE" },
              403,
            );
          }
          const isProdRuntime = String(paypalEnv?.ENVIRONMENT || "").toLowerCase() === "production";
          const modeOverride = requestedTestMode ? "sandbox" : isProdRuntime ? "live" : "";
          const ppCfg = getPayPalConfig(paypalEnv, { modeOverride });
          if (!ppCfg.configured) {
            return jsonResponse(
              { error: "PayPal Checkout is not configured", code: "PAYPAL_NOT_CONFIGURED" },
              503,
            );
          }
          if (body.consents?.terms?.accepted !== true) {
            return jsonResponse({ error: "Terms and Conditions acceptance is required" }, 400);
          }
          const rawItems = Array.isArray(body.items) ? body.items : [];
          if (rawItems.length === 0 || rawItems.length > 50) {
            return jsonResponse({ error: "Order must contain between 1 and 50 items" }, 400);
          }
          for (const it of rawItems) {
            const qty = Number(it?.quantity);
            if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
              return jsonResponse({ error: "Invalid item quantity" }, 400);
            }
          }

          const idempotencyKey = String(body.idempotencyKey || "").trim();
          const ownerScope = session ? String(session.uid) : "guest";
          const scopedIdemKey = idempotencyKey ? `paypal:${ownerScope}:${idempotencyKey}` : "";
          const payloadFingerprint = JSON.stringify({
            items: rawItems.map((i) => ({ id: String(i.id), q: Number(i.quantity) })),
            couponCode: body.couponCode ? String(body.couponCode).trim().toUpperCase() : null,
            paymentMethod: "paypal",
          });

          if (scopedIdemKey && PROCESSED_ORDER_KEYS.has(scopedIdemKey)) {
            const existing = PROCESSED_ORDER_KEYS.get(scopedIdemKey);
            if (existing.pending) {
              return jsonResponse({ error: "Concurrent duplicate PayPal order request in progress" }, 409);
            }
            if (existing.fingerprint !== payloadFingerprint) {
              return jsonResponse(
                { error: "Idempotency key reused with incompatible order contents" },
                409,
              );
            }
            return jsonResponse(
              {
                ok: true,
                duplicate: true,
                paypalOrderId: existing.order?.paypal?.orderId,
                order: existing.order,
              },
              200,
            );
          }

          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Order database unavailable" }, 503);
          }

          if (scopedIdemKey) {
            PROCESSED_ORDER_KEYS.set(scopedIdemKey, { pending: true, fingerprint: payloadFingerprint });
          }

          const stockLookup = await resolveAuthoritativeOrderStocks(graphqlUrl, adminSecret, rawItems, {
            env: paypalEnv,
            locale: body.locale || "",
            bypassComplianceForAdminTest: requestedTestMode && isPrivilegedSession(session),
          });
          if (stockLookup.error) {
            if (scopedIdemKey) PROCESSED_ORDER_KEYS.delete(scopedIdemKey);
            return jsonResponse(
              {
                error: stockLookup.error,
                ...(stockLookup.code ? { code: stockLookup.code } : {}),
                ...(stockLookup.unverifiedStockIds
                  ? { unverifiedStockIds: stockLookup.unverifiedStockIds }
                  : {}),
              },
              stockLookup.status || 400,
            );
          }
          const { itemsSubtotal, verifiedItems } = stockLookup;

          const addr = body.address && typeof body.address === "object" ? body.address : {};
          const resolvedCountryCode = normalizeDeliveryCountryCode(
            addr.country || "",
            addr.countryIso || "",
          );
          if (!isDestinationCountryAllowed(resolvedCountryCode, OPERATOR_CONFIG)) {
            if (scopedIdemKey) PROCESSED_ORDER_KEYS.delete(scopedIdemKey);
            return jsonResponse(
              {
                error:
                  resolvedCountryCode === "HU"
                    ? "Delivery to Hungary is currently disabled pending shipping, tax, and legal verification."
                    : "Delivery is currently supported only in Bulgaria, Romania, and Greece.",
                code: "UNSUPPORTED_DESTINATION_COUNTRY",
                countryCode: resolvedCountryCode,
              },
              400,
            );
          }
          // Server-side delivery point & courier address verification (never trust frontend office details)
          const deliveryCheck = await resolveAndValidateOrderDelivery({
            deliveryMethodId: body.deliveryMethodId || "",
            deliverySelection: body.deliverySelection || body.delivery || null,
            address: addr,
            countryCode: resolvedCountryCode,
            env,
          });
          if (!deliveryCheck.ok) {
            if (scopedIdemKey) PROCESSED_ORDER_KEYS.delete(scopedIdemKey);
            return jsonResponse(
              {
                error: deliveryCheck.error || "Invalid delivery selection",
                code: deliveryCheck.code || "DELIVERY_VALIDATION_FAILED",
              },
              deliveryCheck.status || 400,
            );
          }
          const verifiedDelivery = deliveryCheck.delivery;
          const canonicalAddr =
            verifiedDelivery?.delivery_type === "office" ||
            verifiedDelivery?.delivery_type === "locker"
              ? {
                  ...addr,
                  city: verifiedDelivery.delivery_city || addr.city || "",
                  street:
                    verifiedDelivery.delivery_full_address ||
                    verifiedDelivery.delivery_office_name ||
                    addr.street ||
                    "",
                  postalCode: verifiedDelivery.postCode || addr.postalCode || "",
                  officeId: verifiedDelivery.delivery_office_id,
                  officeCode: verifiedDelivery.delivery_office_code,
                  officeName: verifiedDelivery.delivery_office_name,
                  deliveryProvider: verifiedDelivery.delivery_provider,
                  deliveryType: verifiedDelivery.delivery_type,
                }
              : addr;

          const shippingQuote = calculateBlazoShippingQuote({
            country: canonicalAddr.country || "",
            countryIso: canonicalAddr.countryIso || "",
            city: canonicalAddr.city || "",
            street: canonicalAddr.street || "",
            methodId: body.deliveryMethodId || "",
            subtotalEur: itemsSubtotal,
            hasPickupPoint: Boolean(verifiedDelivery?.delivery_office_id),
          });
          let shippingCost = Number((shippingQuote?.shippingCostEur ?? 0).toFixed(2));

          let couponDeduction = 0;
          let appliedCouponSnapshot = null;
          if (body.couponCode) {
            const cleanCode = String(body.couponCode).trim().toUpperCase();
            const couponRes = await fetch(graphqlUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-hasura-admin-secret": adminSecret,
              },
              body: JSON.stringify({
                query: `query LookupCoupon($code: String!) {
                  coupons(where: { code: { _eq: $code } }, limit: 1) {
                    id code name starts_at ends_at action
                  }
                }`,
                variables: { code: cleanCode },
              }),
            });
            const couponJson = couponRes.ok ? await couponRes.json().catch(() => null) : null;
            const dbCoupon =
              couponJson?.data?.coupons?.[0] ||
              (isTestOneCentCode(cleanCode)
                ? {
                    id: "builtin-test-001",
                    code: cleanCode,
                    name: "Test €0.01",
                    action: { type: "test_one_cent", applyToShipping: true, usageType: "unlimited" },
                  }
                : null);
            const validation = validateCouponForCart({
              coupon: dbCoupon,
              itemsSubtotal,
              shippingCost,
              user: session
                ? { id: session.uid, status: session.status, roles: session.roles }
                : null,
              language: "en",
            });
            if (!validation.valid) {
              if (scopedIdemKey) PROCESSED_ORDER_KEYS.delete(scopedIdemKey);
              return jsonResponse({ error: validation.error || "Invalid coupon" }, 400);
            }
            if (validation.isTestOneCent) {
              shippingCost = 0;
              couponDeduction = Number(Math.max(0, itemsSubtotal - 0.01).toFixed(2));
            } else if (validation.isFreeShipping) {
              couponDeduction = shippingCost;
              shippingCost = 0;
            } else {
              couponDeduction = Number((validation.deduction || 0).toFixed(2));
            }
            appliedCouponSnapshot = {
              id: dbCoupon.id,
              code: dbCoupon.code,
              deductionEur: couponDeduction,
              isFreeShipping: Boolean(validation.isFreeShipping),
            };
          }

          const effectiveDiscount = appliedCouponSnapshot?.isFreeShipping ? 0 : couponDeduction;
          const finalTotal = Number(Math.max(0, itemsSubtotal + shippingCost - effectiveDiscount).toFixed(2));
          if (finalTotal <= 0) {
            if (scopedIdemKey) PROCESSED_ORDER_KEYS.delete(scopedIdemKey);
            return jsonResponse({ error: "PayPal order total must be greater than €0.00" }, 400);
          }

          const orderNumber = `AW-${Math.floor(100000 + Math.random() * 900000)}`;
          const paypalOrder = await createPayPalOrder(paypalEnv, {
            orderNumber,
            currency: "EUR",
            itemsSubtotalEur: itemsSubtotal,
            shippingCostEur: shippingCost,
            couponDeductionEur: effectiveDiscount,
            finalTotalEur: finalTotal,
            items: verifiedItems,
            requestId: scopedIdemKey || orderNumber,
            modeOverride,
            locale: body.locale || "en",
          });

          const priceSnapshot = {
            currency: "EUR",
            itemsSubtotal,
            shippingCost,
            couponDeduction,
            finalTotal,
            calculatedAt: new Date().toISOString(),
            immutable: true,
          };

          const aromadealCartUrl = buildAromadealAddToCartUrl(verifiedItems);

          const ppNowIso = new Date().toISOString();
          const orderRecord = {
            orderNumber,
            isTest: requestedTestMode,
            user_id: session ? session.uid : null,
            status: "pending",
            statusHistory: [
              { status: "pending", at: ppNowIso, by: "system" },
            ],
            paymentMethod: "paypal",
            paymentStatus: "payment_pending",
            items: verifiedItems,
            aromadealCartUrl: aromadealCartUrl || null,
            address: canonicalAddr,
            delivery: verifiedDelivery,
            delivery_provider: verifiedDelivery.delivery_provider,
            delivery_type: verifiedDelivery.delivery_type,
            delivery_office_id: verifiedDelivery.delivery_office_id,
            delivery_office_code: verifiedDelivery.delivery_office_code,
            delivery_office_name: verifiedDelivery.delivery_office_name,
            delivery_city: verifiedDelivery.delivery_city,
            delivery_full_address: verifiedDelivery.delivery_full_address,
            delivery_latitude: verifiedDelivery.delivery_latitude,
            delivery_longitude: verifiedDelivery.delivery_longitude,
            delivery_service_name: verifiedDelivery.delivery_service_name,
            delivery_validation_status: verifiedDelivery.delivery_validation_status,
            coupon: appliedCouponSnapshot,
            priceSnapshot,
            consents: body.consents,
            idempotencyKey: idempotencyKey || null,
            paypal: {
              orderId: paypalOrder.paypalOrderId,
              captureId: null,
              status: paypalOrder.status || "CREATED",
              environment: paypalOrder.environment,
              createdAt: new Date().toISOString(),
            },
          };

          const insertRes = await fetch(graphqlUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-hasura-admin-secret": adminSecret,
            },
            body: JSON.stringify({
              query: `mutation InsertOrder($obj: orders_in_progress_insert_input!) {
                insert_orders_in_progress_one(object: $obj) { id }
              }`,
              variables: {
                obj: {
                  user_id: orderRecord.user_id,
                  status: "pending",
                  ...(aromadealCartUrl ? { link: aromadealCartUrl } : {}),
                  content: {
                    ...orderRecord,
                    idempotencyKey: idempotencyKey || null,
                    payloadHash: payloadFingerprint,
                  },
                },
              },
            }),
          });
          if (!insertRes.ok) {
            if (scopedIdemKey) PROCESSED_ORDER_KEYS.delete(scopedIdemKey);
            return jsonResponse({ error: "Could not persist PayPal order" }, 502);
          }
          const insertJson = await insertRes.json().catch(() => null);
          const dbRowId = insertJson?.data?.insert_orders_in_progress_one?.id || null;
          orderRecord.dbId = dbRowId;

          PAYPAL_ORDER_CACHE.set(paypalOrder.paypalOrderId, {
            dbRowId,
            ownerUid: orderRecord.user_id,
            order: orderRecord,
          });
          if (scopedIdemKey) {
            PROCESSED_ORDER_KEYS.set(scopedIdemKey, {
              pending: false,
              fingerprint: payloadFingerprint,
              order: orderRecord,
            });
          }

          return jsonResponse(
            {
              ok: true,
              paypalOrderId: paypalOrder.paypalOrderId,
              order: orderRecord,
            },
            201,
          );
        } catch (err) {
          return jsonResponse(
            { error: err?.message || "PayPal order creation failed" },
            502,
          );
        }
      }

      // PayPal Checkout: server-side payment capture & verification
      if (method === "POST" && pathname === "/api/payments/paypal/capture-order") {
        const paypalEnv = { ...(workerEnv || {}), ...(env || {}) };
        if (String(paypalEnv?.PRE_LAUNCH_MODE || "").toLowerCase() === "true") {
          return jsonResponse(
            {
              error:
                "Al-Warda is currently in pre-launch testing and is not accepting orders or payments.",
              code: "PRE_LAUNCH_ORDERS_DISABLED",
            },
            503,
          );
        }
        try {
          const session = await getVerifiedSession(request, env);
          const body = await request.json().catch(() => null);
          const paypalOrderId = String(body?.paypalOrderId || "").trim();
          if (!paypalOrderId || !/^[A-Z0-9-]{8,64}$/i.test(paypalOrderId)) {
            return jsonResponse({ error: "Invalid PayPal Order ID" }, 400);
          }

          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (!graphqlUrl || !adminSecret) {
            return jsonResponse({ error: "Order database unavailable" }, 503);
          }

          // Locate existing order in cache or Nhost orders_in_progress
          let cached = PAYPAL_ORDER_CACHE.get(paypalOrderId) || null;
          if (!cached) {
            const lookupRes = await fetch(graphqlUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-hasura-admin-secret": adminSecret,
              },
              body: JSON.stringify({
                query: `query FindPayPalOrder($contains: jsonb!) {
                  orders_in_progress(where: { content: { _contains: $contains } }, limit: 1) {
                    id user_id content
                  }
                }`,
                variables: { contains: { paypal: { orderId: paypalOrderId } } },
              }),
            });
            const lookupJson = lookupRes.ok ? await lookupRes.json().catch(() => null) : null;
            const row = lookupJson?.data?.orders_in_progress?.[0] || null;
            if (row) {
              cached = { dbRowId: row.id, ownerUid: row.user_id, order: row.content };
              PAYPAL_ORDER_CACHE.set(paypalOrderId, cached);
            }
          }

          if (!cached?.order) {
            return jsonResponse({ error: "Matching order not found for PayPal Order ID" }, 404);
          }

          if (cached.ownerUid && (!session || String(session.uid) !== String(cached.ownerUid))) {
            return jsonResponse({ error: "Forbidden: order belongs to another customer" }, 403);
          }

          // Idempotency: if already captured & paid, return existing order without double capture
          if (
            cached.order.paymentStatus === "payment_received" &&
            cached.order.paypal?.captureId
          ) {
            return jsonResponse({ ok: true, duplicate: true, order: cached.order }, 200);
          }

          const isProdRuntime = String(paypalEnv?.ENVIRONMENT || "").toLowerCase() === "production";
          const useSandbox = Boolean(
            cached.order.isTest || cached.order.paypal?.environment === "sandbox",
          );
          const modeOverride = useSandbox ? "sandbox" : isProdRuntime ? "live" : "";
          const ppCfg = getPayPalConfig(paypalEnv, { modeOverride });
          if (!ppCfg.configured) {
            return jsonResponse(
              { error: "PayPal Checkout is not configured", code: "PAYPAL_NOT_CONFIGURED" },
              503,
            );
          }

          const capture = await capturePayPalOrder(paypalEnv, {
            paypalOrderId,
            requestId: `capture:${paypalOrderId}`,
            modeOverride,
          });

          const expectedTotal = Number(cached.order.priceSnapshot?.finalTotal || 0);
          const expectedCurrency = String(cached.order.priceSnapshot?.currency || "EUR").toUpperCase();
          const amountMatches =
            capture.capturedAmount !== null &&
            Math.abs(capture.capturedAmount - expectedTotal) < 0.01 &&
            String(capture.capturedCurrency || "").toUpperCase() === expectedCurrency;

          const isPendingValidCapture =
            capture.status === "PENDING" &&
            Boolean(capture.captureId) &&
            amountMatches;

          if ((!capture.completed && !isPendingValidCapture) || !amountMatches) {
            const failedOrder = {
              ...cached.order,
              paymentStatus: "payment_failed",
              paypal: {
                ...(cached.order.paypal || {}),
                orderId: paypalOrderId,
                captureId: capture.captureId || null,
                status: capture.status || "FAILED",
                failureReason: !capture.completed
                  ? "Capture not completed by PayPal"
                  : "Captured amount or currency mismatch",
                updatedAt: new Date().toISOString(),
              },
            };
            if (cached.dbRowId) {
              await fetch(graphqlUrl, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "x-hasura-admin-secret": adminSecret,
                },
                body: JSON.stringify({
                  query: `mutation UpdateOrderContent($id: uuid!, $content: jsonb!) {
                    update_orders_in_progress_by_pk(pk_columns: { id: $id }, _set: { content: $content }) { id }
                  }`,
                  variables: { id: cached.dbRowId, content: failedOrder },
                }),
              }).catch(() => {});
            }
            PAYPAL_ORDER_CACHE.set(paypalOrderId, { ...cached, order: failedOrder });
            return jsonResponse(
              { error: "PayPal payment could not be verified as completed", order: failedOrder },
              402,
            );
          }

          const paidOrder = {
            ...cached.order,
            paymentStatus: capture.completed ? "payment_received" : "payment_pending",
            paypal: {
              ...(cached.order.paypal || {}),
              orderId: paypalOrderId,
              captureId: capture.captureId,
              status: capture.completed ? "COMPLETED" : "PENDING",
              capturedAmount: capture.capturedAmount,
              capturedCurrency: capture.capturedCurrency,
              capturedAt: new Date().toISOString(),
            },
          };

          if (cached.dbRowId) {
            const updateRes = await fetch(graphqlUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-hasura-admin-secret": adminSecret,
              },
              body: JSON.stringify({
                query: `mutation UpdateOrderContent($id: uuid!, $content: jsonb!) {
                  update_orders_in_progress_by_pk(pk_columns: { id: $id }, _set: { content: $content }) { id }
                }`,
                variables: { id: cached.dbRowId, content: paidOrder },
              }),
            });
            if (!updateRes.ok) {
              return jsonResponse({ error: "Payment captured but failed to update order status" }, 502);
            }
          }

          PAYPAL_ORDER_CACHE.set(paypalOrderId, { ...cached, order: paidOrder });

          // Best-effort customer order confirmation email (never blocks or fails capture)
          const recipientEmail = session?.email || capture.payerEmail || "";
          if (
            paidOrder.paymentStatus === "payment_received" &&
            recipientEmail &&
            isEmailJsConfigured(paypalEnv)
          ) {
            const paidDiscount = Number(paidOrder.priceSnapshot?.discountAmount || 0);
            const emailPromise = sendEmailJsEmail({
              to: recipientEmail,
              template: "order_confirmation",
              data: {
                customerName: paidOrder.address?.recipientName || session?.firstName || "",
                orderId: paidOrder.orderNumber,
                orderNumber: paidOrder.orderNumber,
                orderUrl: `${urlObj.origin}/orders/current?order=${encodeURIComponent(paidOrder.orderNumber)}`,
                language: String(paidOrder.locale || paidOrder.language || "ru"),
                items: (paidOrder.items || []).map((it) => ({
                  name: it.name,
                  quantity: it.quantity,
                  price: `€${Number(it.lineTotalEur ?? it.unitPriceEur ?? 0).toFixed(2)}`,
                })),
                subtotal: `€${Number(paidOrder.priceSnapshot?.itemsSubtotal || 0).toFixed(2)}`,
                shipping: `€${Number(paidOrder.priceSnapshot?.shippingCost || 0).toFixed(2)}`,
                ...(paidDiscount > 0 ? { discount: `€${paidDiscount.toFixed(2)}` } : {}),
                total: `€${Number(paidOrder.priceSnapshot?.finalTotal || 0).toFixed(2)}`,
                paymentMethod: "PayPal",
              },
              env: paypalEnv,
              skipLogging: true,
            }).catch(() => {});
            if (typeof ctx?.waitUntil === "function") {
              ctx.waitUntil(emailPromise);
            }
          }

          // Best-effort owner fulfillment alert with 1-click Aromadeal add-to-cart link
          const ownerAlertEmail = paypalEnv?.SUPPORT_EMAIL || "alwardaperf@gmail.com";
          const paidAromadealUrl =
            paidOrder.aromadealCartUrl || buildAromadealAddToCartUrl(paidOrder.items || []);
          if (
            paidOrder.paymentStatus === "payment_received" &&
            !paidOrder.isTest &&
            isEmailJsConfigured(paypalEnv)
          ) {
            const itemsSummary = (paidOrder.items || [])
              .map((it) => `• ${it.name} × ${it.quantity} (€${Number(it.lineTotalEur ?? 0).toFixed(2)})`)
              .join("\n");
            const deliveryLine = [
              paidOrder.delivery_service_name || paidOrder.delivery_provider,
              paidOrder.delivery_office_name,
              paidOrder.delivery_full_address || paidOrder.address?.street,
              paidOrder.delivery_city || paidOrder.address?.city,
            ]
              .filter(Boolean)
              .join(" — ");
            const ownerEmailPromise = sendEmailJsEmail({
              to: ownerAlertEmail,
              subject: `Новый оплаченный заказ #${paidOrder.orderNumber} — Добавить в корзину Aromadeal`,
              html: `
                <h2>Новый оплаченный заказ #${paidOrder.orderNumber}</h2>
                <p><strong>Сумма:</strong> €${Number(paidOrder.priceSnapshot?.finalTotal || 0).toFixed(2)} (PayPal)</p>
                <p><strong>Доставка:</strong> ${deliveryLine || "—"}</p>
                <p><strong>Телефон:</strong> ${paidOrder.address?.phone || "—"}</p>
                <pre style="font-family:inherit;white-space:pre-wrap;">${itemsSummary}</pre>
                ${
                  paidAromadealUrl
                    ? `<p style="margin-top:16px;"><a href="${paidAromadealUrl}" style="display:inline-block;padding:12px 20px;background:#d4af37;color:#120d08;text-decoration:none;border-radius:8px;font-weight:700;">Добавить все духи заказа в корзину Aromadeal ↗</a></p>`
                    : ""
                }
              `,
              env: paypalEnv,
              skipLogging: true,
            }).catch(() => {});
            if (typeof ctx?.waitUntil === "function") {
              ctx.waitUntil(ownerEmailPromise);
            }
          }

          return jsonResponse({ ok: true, order: paidOrder }, 200);
        } catch (err) {
          return jsonResponse(
            { error: err?.message || "PayPal payment capture failed" },
            502,
          );
        }
      }

      // PayPal Checkout: cancel pending payment cleanly
      if (method === "POST" && pathname === "/api/payments/paypal/cancel-order") {
        try {
          const session = await getVerifiedSession(request, env);
          const body = await request.json().catch(() => null);
          const paypalOrderId = String(body?.paypalOrderId || "").trim();
          if (!paypalOrderId || !/^[A-Z0-9-]{8,64}$/i.test(paypalOrderId)) {
            return jsonResponse({ error: "Invalid PayPal Order ID" }, 400);
          }

          const cached = PAYPAL_ORDER_CACHE.get(paypalOrderId) || null;
          if (!cached?.order) {
            return jsonResponse({ ok: true, status: "cancelled" }, 200);
          }
          if (cached.ownerUid && (!session || String(session.uid) !== String(cached.ownerUid))) {
            return jsonResponse({ error: "Forbidden" }, 403);
          }
          // Never overwrite an already-paid order
          if (cached.order.paymentStatus === "payment_received") {
            return jsonResponse({ error: "Cannot cancel an already captured order" }, 409);
          }

          const cancelledOrder = {
            ...cached.order,
            paymentStatus: "cancellation",
            paypal: {
              ...(cached.order.paypal || {}),
              status: "CANCELLED",
              cancelledAt: new Date().toISOString(),
            },
          };
          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);
          if (cached.dbRowId && graphqlUrl && adminSecret) {
            await fetch(graphqlUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-hasura-admin-secret": adminSecret,
              },
              body: JSON.stringify({
                query: `mutation UpdateOrderContent($id: uuid!, $content: jsonb!) {
                  update_orders_in_progress_by_pk(pk_columns: { id: $id }, _set: { content: $content }) { id }
                }`,
                variables: { id: cached.dbRowId, content: cancelledOrder },
              }),
            }).catch(() => {});
          }
          PAYPAL_ORDER_CACHE.set(paypalOrderId, { ...cached, order: cancelledOrder });
          return jsonResponse({ ok: true, order: cancelledOrder }, 200);
        } catch {
          return jsonResponse({ error: "Could not cancel PayPal order" }, 500);
        }
      }

      // PayPal Webhook: cryptographically verified, uses existing orders_in_progress.content JSONB (no new tables required)
      if (method === "POST" && pathname === "/api/payments/paypal/webhook") {
        try {
          const webhookEvent = await request.json().catch(() => null);
          if (!webhookEvent || typeof webhookEvent !== "object") {
            return jsonResponse({ error: "Invalid webhook payload" }, 400);
          }

          const paypalEnv = { ...(workerEnv || {}), ...(env || {}) };
          const isProdWh = String(paypalEnv?.ENVIRONMENT || "").toLowerCase() === "production";
          const certUrlHeader = String(request.headers.get("paypal-cert-url") || "");
          const isSandboxCert = /sandbox\.paypal\.com/i.test(certUrlHeader);
          const whModeOverride = isSandboxCert ? "sandbox" : isProdWh ? "live" : "";
          const verification = await verifyPayPalWebhookSignature(paypalEnv, {
            headers: request.headers,
            webhookEvent,
            modeOverride: whModeOverride,
          });
          if (!verification.verified) {
            return jsonResponse(
              { error: "Invalid PayPal webhook signature", reason: verification.reason },
              401,
            );
          }

          const eventId = String(webhookEvent.id || "").trim();
          const eventType = String(webhookEvent.event_type || "").toUpperCase();
          const resource = webhookEvent.resource || {};
          const paypalOrderId =
            resource?.supplementary_data?.related_ids?.order_id ||
            (eventType.startsWith("CHECKOUT.ORDER.") ? resource?.id : null);
          const captureId = resource?.id || null;
          const { graphqlUrl, adminSecret } = resolveNhostConfig(env);

          // Optional DB-backed webhook event idempotency log (gracefully skipped if table not migrated)
          let webhookTableTracked = false;
          if (eventId && graphqlUrl && adminSecret) {
            const insWhRes = await fetch(graphqlUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-hasura-admin-secret": adminSecret,
              },
              body: JSON.stringify({
                query: `mutation InsertPayPalWebhookEvent($obj: paypal_webhook_events_insert_input!) {
                  insert_paypal_webhook_events_one(object: $obj) { event_id status }
                }`,
                variables: {
                  obj: {
                    event_id: eventId,
                    event_type: eventType,
                    paypal_order_id: paypalOrderId,
                    status: "processing",
                  },
                },
              }),
            }).catch(() => null);
            const insWhJson = insWhRes?.ok ? await insWhRes.json().catch(() => null) : null;
            if (insWhJson?.data?.insert_paypal_webhook_events_one?.event_id) {
              webhookTableTracked = true;
            } else if (
              insWhJson?.errors?.some((e) =>
                String(e?.message || "").toLowerCase().includes("uniqueness"),
              )
            ) {
              webhookTableTracked = true;
              const lookWhRes = await fetch(graphqlUrl, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "x-hasura-admin-secret": adminSecret,
                },
                body: JSON.stringify({
                  query: `query LookupPayPalWebhookEvent($eventId: String!) {
                    paypal_webhook_events_by_pk(event_id: $eventId) { event_id status }
                  }`,
                  variables: { eventId },
                }),
              }).catch(() => null);
              const lookWhJson = lookWhRes?.ok ? await lookWhRes.json().catch(() => null) : null;
              const existingStatus = lookWhJson?.data?.paypal_webhook_events_by_pk?.status;
              if (existingStatus === "processed") {
                return jsonResponse({ ok: true, duplicate: true }, 200);
              }
              if (existingStatus === "failed") {
                const claimRes = await fetch(graphqlUrl, {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "x-hasura-admin-secret": adminSecret,
                  },
                  body: JSON.stringify({
                    query: `mutation ClaimFailedPayPalWebhookEvent($eventId: String!) {
                      update_paypal_webhook_events(
                        where: { event_id: { _eq: $eventId }, status: { _eq: "failed" } }
                        _set: { status: "processing", error_message: null }
                      ) { affected_rows }
                    }`,
                    variables: { eventId },
                  }),
                }).catch(() => null);
                const claimJson = claimRes?.ok ? await claimRes.json().catch(() => null) : null;
                if (!claimJson?.data?.update_paypal_webhook_events?.affected_rows) {
                  return jsonResponse({ error: "Concurrent webhook event in progress" }, 409);
                }
              } else {
                return jsonResponse({ error: "Concurrent webhook event in progress" }, 409);
              }
            }
          }

          if (paypalOrderId) {
            let cached = PAYPAL_ORDER_CACHE.get(paypalOrderId) || null;
            if (!cached && graphqlUrl && adminSecret) {
              const lookupRes = await fetch(graphqlUrl, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "x-hasura-admin-secret": adminSecret,
                },
                body: JSON.stringify({
                  query: `query FindPayPalOrder($contains: jsonb!) {
                    orders_in_progress(where: { content: { _contains: $contains } }, limit: 1) {
                      id user_id content
                    }
                  }`,
                  variables: { contains: { paypal: { orderId: paypalOrderId } } },
                }),
              }).catch(() => null);
              const lookupJson = lookupRes?.ok ? await lookupRes.json().catch(() => null) : null;
              const row = lookupJson?.data?.orders_in_progress?.[0] || null;
              if (row) {
                cached = { dbRowId: row.id, ownerUid: row.user_id, order: row.content };
              }
            }

            if (cached?.order) {
              if (eventId && cached.order.paypal?.lastWebhookEventId === eventId) {
                return jsonResponse({ ok: true, duplicate: true }, 200);
              }
              let nextPaymentStatus = cached.order.paymentStatus;
              let nextPpStatus = cached.order.paypal?.status || "";

              if (eventType === "PAYMENT.CAPTURE.COMPLETED") {
                nextPaymentStatus = "payment_received";
                nextPpStatus = "COMPLETED";
              } else if (
                eventType === "PAYMENT.CAPTURE.DENIED" ||
                eventType === "PAYMENT.CAPTURE.DECLINED"
              ) {
                if (nextPaymentStatus !== "payment_received") {
                  nextPaymentStatus = "payment_failed";
                  nextPpStatus = "DECLINED";
                }
              } else if (
                eventType === "PAYMENT.CAPTURE.REFUNDED" ||
                eventType === "PAYMENT.CAPTURE.REVERSED"
              ) {
                nextPaymentStatus = "refund";
                nextPpStatus = "REFUNDED";
              }

              const updatedOrder = {
                ...cached.order,
                paymentStatus: nextPaymentStatus,
                paypal: {
                  ...(cached.order.paypal || {}),
                  orderId: paypalOrderId,
                  captureId: cached.order.paypal?.captureId || captureId,
                  status: nextPpStatus,
                  lastWebhookEventId: eventId || null,
                  lastWebhookEventType: eventType,
                  updatedAt: new Date().toISOString(),
                },
              };

              if (cached.dbRowId && graphqlUrl && adminSecret) {
                const updRes = await fetch(graphqlUrl, {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "x-hasura-admin-secret": adminSecret,
                  },
                  body: JSON.stringify({
                    query: `mutation UpdateOrderContent($id: uuid!, $content: jsonb!) {
                      update_orders_in_progress_by_pk(pk_columns: { id: $id }, _set: { content: $content }) { id }
                    }`,
                    variables: { id: cached.dbRowId, content: updatedOrder },
                  }),
                });
                const updJson = await updRes.json().catch(() => null);
                if (!updRes.ok || updJson?.errors?.length) {
                  if (webhookTableTracked && eventId) {
                    await fetch(graphqlUrl, {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        "x-hasura-admin-secret": adminSecret,
                      },
                      body: JSON.stringify({
                        query: `mutation FailPayPalWebhookEvent($eventId: String!, $errMsg: String!) {
                          update_paypal_webhook_events_by_pk(
                            pk_columns: { event_id: $eventId }
                            _set: { status: "failed", error_message: $errMsg }
                          ) { event_id }
                        }`,
                        variables: {
                          eventId,
                          errMsg: String(updJson?.errors?.[0]?.message || `HTTP ${updRes.status}`),
                        },
                      }),
                    }).catch(() => {});
                  }
                  return jsonResponse({ error: "Failed to persist webhook order update" }, 500);
                }
              }
              PAYPAL_ORDER_CACHE.set(paypalOrderId, { ...cached, order: updatedOrder });
            }
          }

          if (webhookTableTracked && eventId && graphqlUrl && adminSecret) {
            await fetch(graphqlUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-hasura-admin-secret": adminSecret,
              },
              body: JSON.stringify({
                query: `mutation CompletePayPalWebhookEvent($eventId: String!) {
                  update_paypal_webhook_events_by_pk(
                    pk_columns: { event_id: $eventId }
                    _set: { status: "processed" }
                  ) { event_id }
                }`,
                variables: { eventId },
              }),
            }).catch(() => {});
          }

          return jsonResponse({ ok: true, eventType }, 200);
        } catch {
          return jsonResponse({ error: "Webhook processing failed" }, 500);
        }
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

      // GEO: /llms.txt summary for AI assistants
      if ((method === "GET" || method === "HEAD") && pathname === "/llms.txt") {
        const headers = new Headers({
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
          "Access-Control-Allow-Origin": "*",
        });
        applySecurityHeaders(headers);
        return new Response(method === "HEAD" ? null : LLMS_TXT_BODY, {
          status: 200,
          headers,
        });
      }

      // GEO: /llms-full.txt full live Markdown catalog & policies for AI assistants
      if ((method === "GET" || method === "HEAD") && pathname === "/llms-full.txt") {
        const md = await buildLlmsFullTxt(env);
        const headers = new Headers({
          "Content-Type": "text/markdown; charset=utf-8",
          "Cache-Control": "public, max-age=1800, stale-while-revalidate=86400",
          "Access-Control-Allow-Origin": "*",
        });
        applySecurityHeaders(headers);
        return new Response(method === "HEAD" ? null : md, {
          status: 200,
          headers,
        });
      }

      // GEO: /catalog.json machine-readable public catalog for AI agents & crawlers
      if ((method === "GET" || method === "HEAD") && pathname === "/catalog.json") {
        const items = await fetchPublicAiCatalog(env, { limit: 600 });
        const payload = JSON.stringify({
          store: OPERATOR_CONFIG.tradingName,
          website: SITE_ORIGIN,
          targetCountries: OPERATOR_CONFIG.supportedCountries.map((c) => c.code),
          currency: "EUR",
          updatedAt: new Date().toISOString(),
          count: items.length,
          items,
        });
        const headers = new Headers({
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=1800, stale-while-revalidate=86400",
          "Access-Control-Allow-Origin": "*",
        });
        applySecurityHeaders(headers);
        return new Response(method === "HEAD" ? null : payload, {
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
          } else if (/^\/(?:featured|shop|sets|about)\/?$/i.test(pathname)) {
            const items = /^\/about\/?$/i.test(pathname)
              ? []
              : await fetchPublicAiCatalog(env, { limit: 200 });
            htmlBody = injectCatalogOrAboutSsrIntoHtml(htmlBody, pathname, items);
          } else {
            htmlBody = injectLegalSsrIntoHtml(htmlBody, pathname);
          }

          if (finalStatus === 200) {
            const visitorCountry = String(
              request.cf?.country || request.headers.get("cf-ipcountry") || "",
            )
              .trim()
              .toUpperCase();
            if (/^[A-Z]{2}$/.test(visitorCountry)) {
              htmlBody = htmlBody.replace(
                /<\/head>/i,
                `  <script>window.__WARDA_GEO_COUNTRY__=${JSON.stringify(visitorCountry)};</script>\n  </head>`,
              );
            }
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

  async scheduled(event, env) {
    // Dispatch throttled guest email notifications on every cron tick.
    await dispatchQueuedGuestEmails(env);

    // Run the 30-day chat retention cleanup only on the daily cron.
    if (event.cron !== "0 3 * * *") return;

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
