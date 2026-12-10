/**
 * Server-Side Rendered (SSR) fallback HTML for all 7 legal pages so compliance
 * scanners, search engines, and non-JS crawlers read accurate legal texts on
 * /terms, /privacy-policy, /cookie-policy, /returns-refunds, /shipping,
 * /legal-information, and /contact without needing client-side JavaScript.
 *
 * React hydrates and replaces #root cleanly in normal browsers.
 * Pulls all operator details from the single authoritative OPERATOR_CONFIG.
 */

import { OPERATOR_CONFIG } from "../src/data/operatorConfig.js";
import { LEGAL_PAGE_REGISTRY } from "../src/data/legalPagesData.js";

const SITE_ORIGIN = OPERATOR_CONFIG.websiteUrl;

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getMeta(slug) {
  return LEGAL_PAGE_REGISTRY.find((p) => p.slug === slug) || LEGAL_PAGE_REGISTRY[0];
}

const LEGAL_FOOTER_NAV = `
  <footer aria-label="Legal and compliance links">
    <nav>
      <a href="/terms">Terms and Conditions</a> |
      <a href="/privacy-policy">Privacy Policy</a> |
      <a href="/cookie-policy">Cookie Policy</a> |
      <a href="/returns-refunds">Returns and Refunds</a> |
      <a href="/shipping">Shipping and Delivery</a> |
      <a href="/legal-information">Legal Information</a> |
      <a href="/contact">Contact</a>
    </nav>
  </footer>
`;

function buildTermsSsr() {
  const meta = getMeta("terms");
  return `
  <main class="warda-ssr-fallback" style="max-width:960px;margin:0 auto;padding:2rem;color:#f7ede2;">
    <h1>Terms and Conditions</h1>
    <p><strong>Publication status:</strong> ${esc(meta.publicationStatus)} | <strong>Version:</strong> ${esc(meta.version)} | <strong>Last updated:</strong> ${esc(meta.lastUpdated)}</p>
    <h2>1. Operator &amp; Seller</h2>
    <ul>
      <li><strong>Operator:</strong> ${esc(OPERATOR_CONFIG.legalName)} (${esc(OPERATOR_CONFIG.tradingName)})</li>
      <li><strong>Legal form:</strong> ${esc(OPERATOR_CONFIG.legalForm)}</li>
      <li><strong>Registration number (EIK):</strong> ${esc(OPERATOR_CONFIG.registrationNumber)}</li>
      <li><strong>VAT number:</strong> ${esc(OPERATOR_CONFIG.vatNumber)}</li>
      <li><strong>Address:</strong> ${esc(OPERATOR_CONFIG.postalAddress)}</li>
      <li><strong>Email:</strong> ${esc(OPERATOR_CONFIG.contactEmail)}</li>
      <li><strong>Telephone:</strong> ${esc(OPERATOR_CONFIG.phone)}</li>
    </ul>
    <h2>2. Payment &amp; Delivery Scope</h2>
    <p>Online payment is processed exclusively via PayPal (${esc(OPERATOR_CONFIG.paymentProviderName)}). Cash on delivery is not offered. Target delivery markets are Bulgaria, Romania, and Greece (Hungary is currently disabled). Commercial sales commence only after Bulgarian company registration, confirmed courier contracts, and EU cosmetics compliance verification.</p>
    <h2>3. Consumer Rights</h2>
    <p>Consumers have a 14-day statutory right of withdrawal (Directive 2011/83/EU and Bulgarian ZZP) and a 2-year statutory legal guarantee of conformity (Directive (EU) 2019/771).</p>
    ${LEGAL_FOOTER_NAV}
  </main>
`;
}

function buildPrivacySsr() {
  const meta = getMeta("privacy-policy");
  return `
  <main class="warda-ssr-fallback" style="max-width:960px;margin:0 auto;padding:2rem;color:#f7ede2;">
    <h1>Privacy Policy</h1>
    <p><strong>Publication status:</strong> ${esc(meta.publicationStatus)} | <strong>Version:</strong> ${esc(meta.version)} | <strong>Last updated:</strong> ${esc(meta.lastUpdated)}</p>
    <h2>1. Data controller</h2>
    <ul>
      <li><strong>Operator / Controller:</strong> ${esc(OPERATOR_CONFIG.legalName)}</li>
      <li><strong>Legal status:</strong> ${esc(OPERATOR_CONFIG.legalForm)}</li>
      <li><strong>Address:</strong> ${esc(OPERATOR_CONFIG.postalAddress)}</li>
      <li><strong>Email:</strong> ${esc(OPERATOR_CONFIG.privacyEmail)}</li>
      <li><strong>Telephone:</strong> ${esc(OPERATOR_CONFIG.phone)}</li>
      <li><strong>Registration number:</strong> ${esc(OPERATOR_CONFIG.registrationNumber)}</li>
    </ul>
    <p><strong>Data Protection Officer:</strong> ${esc(OPERATOR_CONFIG.dpoDetails)}</p>
    <h2>2. Technical Providers &amp; Retention</h2>
    <p>Data is processed using Cloudflare (hosting, edge routing, KV), Nhost (PostgreSQL/Hasura in eu-central-1), PayPal (${esc(OPERATOR_CONFIG.paymentProviderName)}), EmailJS (transactional email), and optional PII-redacted Google Gemini API. Google Tag Manager and Google Analytics 4 load only after explicit analytics consent; Meta Pixel loads only after explicit marketing consent. Accounting and tax/OSS records are retained for 10 years from 1 January of the following year (Art. 12 Bulgarian Accountancy Act); pre-launch notifications are deleted after 30 days.</p>
    <h2>3. Your GDPR Rights</h2>
    <p>You have rights under GDPR Article 15 (Access), Article 16 (Rectification), Article 17 (Erasure), Article 18 (Restriction), Article 20 (Portability), and Article 21 (Object), plus the right to complain to the Bulgarian Commission for Personal Data Protection (CPDP / КЗЛД): <a href="https://cpdp.bg/">https://cpdp.bg/</a>.</p>
    ${LEGAL_FOOTER_NAV}
  </main>
`;
}

function buildCookieSsr() {
  const meta = getMeta("cookie-policy");
  return `
  <main class="warda-ssr-fallback" style="max-width:960px;margin:0 auto;padding:2rem;color:#f7ede2;">
    <h1>Cookie Policy</h1>
    <p><strong>Publication status:</strong> ${esc(meta.publicationStatus)} | <strong>Version:</strong> ${esc(meta.version)} | <strong>Last updated:</strong> ${esc(meta.lastUpdated)}</p>
    <h2>1. Technologies Used</h2>
    <ul>
      <li><code>alwarda_session</code> — Strictly necessary HttpOnly, Secure, SameSite=Lax authentication cookie (7 days).</li>
      <li><code>alwarda_cookie_consent</code> — Strictly necessary <code>localStorage</code> entry (with 180-day cookie fallback) recording your cookie consent choices, Privacy Policy acknowledgment, policy versions, and timestamp.</li>
      <li><code>alwarda_theme</code> &amp; <code>warda_currency</code> — Strictly necessary UI preferences (365 days).</li>
      <li><code>warda_language</code> &amp; <code>alwarda_cart</code> — Strictly necessary localStorage for language and shopping bag.</li>
      <li>PayPal checkout cookies — Strictly necessary payment security cookies loaded only on Checkout.</li>
      <li>Google Tag Manager / Google Analytics 4 — Optional analytics; blocked until explicit analytics consent. Meta Pixel — Optional marketing; blocked until explicit marketing consent.</li>
    </ul>
    <p>Manage or withdraw consent at any time via <strong>Cookie Settings</strong> in the footer. Contact: ${esc(OPERATOR_CONFIG.privacyEmail)}.</p>
    ${LEGAL_FOOTER_NAV}
  </main>
`;
}

function buildReturnsSsr() {
  const meta = getMeta("returns-refunds");
  return `
  <main class="warda-ssr-fallback" style="max-width:960px;margin:0 auto;padding:2rem;color:#f7ede2;">
    <h1>Returns and Refunds</h1>
    <p><strong>Publication status:</strong> ${esc(meta.publicationStatus)} | <strong>Version:</strong> ${esc(meta.version)} | <strong>Last updated:</strong> ${esc(meta.lastUpdated)}</p>
    <section aria-labelledby="online-withdrawal">
      <h2 id="online-withdrawal">Exercise your right of withdrawal online</h2>
      <p>You may submit a withdrawal statement without giving a reason. The online process is an additional way to contact us and does not limit other valid ways to exercise your rights.</p>
      <p><a href="/orders/returns?type=withdrawal">Exercise my right of withdrawal</a> · <a href="/returns/guest">Continue as a guest customer</a></p>
    </section>
    <p>Consumers have a 14-day right of withdrawal under Directive 2011/83/EU and the Bulgarian Consumer Protection Act (ЗЗП). Perfumes are not categorically non-returnable; the Article 16(e) hygiene exception applies only to sealed goods unsuitable for return for health/hygiene reasons that were unsealed after delivery. Refunds are issued within 14 days via the original payment method (PayPal). Mandatory 2-year legal guarantee applies to defective or non-conforming goods.</p>
    <p>Withdrawal notices: ${esc(OPERATOR_CONFIG.legalName)}, ${esc(OPERATOR_CONFIG.postalAddress)}, ${esc(OPERATOR_CONFIG.returnsEmail)}.</p>
    ${LEGAL_FOOTER_NAV}
  </main>
`;
}

function buildShippingSsr() {
  const meta = getMeta("shipping");
  return `
  <main class="warda-ssr-fallback" style="max-width:960px;margin:0 auto;padding:2rem;color:#f7ede2;">
    <h1>Shipping and Delivery</h1>
    <p><strong>Publication status:</strong> ${esc(meta.publicationStatus)} | <strong>Version:</strong> ${esc(meta.version)} | <strong>Last updated:</strong> ${esc(meta.lastUpdated)}</p>
    <p>Target delivery destinations: Bulgaria (BG), Romania (RO), and Greece (GR). Hungary is currently disabled. ${esc(OPERATOR_CONFIG.shippingContractStatus)}</p>
    <p>Contact: ${esc(OPERATOR_CONFIG.contactEmail)} | ${esc(OPERATOR_CONFIG.phone)}.</p>
    ${LEGAL_FOOTER_NAV}
  </main>
`;
}

function buildLegalInfoSsr() {
  const meta = getMeta("legal-information");
  return `
  <main class="warda-ssr-fallback" style="max-width:960px;margin:0 auto;padding:2rem;color:#f7ede2;">
    <h1>Legal Information</h1>
    <p><strong>Publication status:</strong> ${esc(meta.publicationStatus)} | <strong>Version:</strong> ${esc(meta.version)} | <strong>Last updated:</strong> ${esc(meta.lastUpdated)}</p>
    <h2>1. Website operator</h2>
    <ul>
      <li><strong>Full legal name / operator name:</strong> ${esc(OPERATOR_CONFIG.legalName)}</li>
      <li><strong>Legal status:</strong> ${esc(OPERATOR_CONFIG.legalForm)}</li>
      <li><strong>Postal address:</strong> ${esc(OPERATOR_CONFIG.postalAddress)}</li>
      <li><strong>Email address:</strong> ${esc(OPERATOR_CONFIG.contactEmail)}</li>
      <li><strong>Telephone:</strong> ${esc(OPERATOR_CONFIG.phone)}</li>
    </ul>
    <h2>2. Registration &amp; VAT information</h2>
    <ul>
      <li><strong>Register:</strong> ${esc(OPERATOR_CONFIG.commercialRegister)}</li>
      <li><strong>Registration number:</strong> ${esc(OPERATOR_CONFIG.registrationNumber)}</li>
      <li><strong>VAT identification number:</strong> ${esc(OPERATOR_CONFIG.vatNumber)}</li>
      <li><strong>NRA e-shop registration:</strong> ${esc(OPERATOR_CONFIG.nraEshopRegistration)}</li>
    </ul>
    ${LEGAL_FOOTER_NAV}
  </main>
`;
}

function buildContactSsr() {
  const meta = getMeta("contact");
  return `
  <main class="warda-ssr-fallback" style="max-width:960px;margin:0 auto;padding:2rem;color:#f7ede2;">
    <h1>Contact Al-Warda</h1>
    <p><strong>Operator:</strong> ${esc(OPERATOR_CONFIG.legalName)} (${esc(OPERATOR_CONFIG.tradingName)})</p>
    <p><strong>Email:</strong> ${esc(OPERATOR_CONFIG.contactEmail)} | <strong>Telephone:</strong> ${esc(OPERATOR_CONFIG.phone)}</p>
    <p><strong>Postal address:</strong> ${esc(OPERATOR_CONFIG.postalAddress)}</p>
    <p><strong>Support availability:</strong> ${esc(OPERATOR_CONFIG.workingHours)}</p>
    ${LEGAL_FOOTER_NAV}
  </main>
`;
}

const LEGAL_SSR_PAGES = {
  "/terms": {
    title: "Terms and Conditions | Al-Warda Parfumes",
    description:
      "Terms and Conditions of sale for Al-Warda Parfumes in Bulgaria, Romania, and Greece.",
    buildHtml: buildTermsSsr,
  },
  "/privacy-policy": {
    title: "Privacy Policy | Al-Warda Parfumes",
    description:
      "Privacy Policy for Al-Warda Parfumes covering GDPR Articles 13–21, data controller, purposes, legal bases, recipients, retention, and your rights.",
    buildHtml: buildPrivacySsr,
  },
  "/cookie-policy": {
    title: "Cookie Policy | Al-Warda Parfumes",
    description:
      "Cookie Policy for Al-Warda Parfumes listing verified cookies and storage technologies, purposes, durations, consent management, and browser controls.",
    buildHtml: buildCookieSsr,
  },
  "/returns-refunds": {
    title: "Returns and Refunds | Al-Warda Parfumes",
    description:
      "Online withdrawal, statutory right of withdrawal, sealed cosmetics hygiene exception, 2-year legal guarantee, and Model Withdrawal Form for Al-Warda Parfumes.",
    buildHtml: buildReturnsSsr,
  },
  "/shipping": {
    title: "Shipping and Delivery | Al-Warda Parfumes",
    description:
      "Shipping and delivery destinations (Bulgaria, Romania, Greece) and fragrance transport compliance for Al-Warda Parfumes.",
    buildHtml: buildShippingSsr,
  },
  "/legal-information": {
    title: "Legal Information | Al-Warda Parfumes",
    description:
      "Legal Information and operator notice for Al-Warda Parfumes under E-Commerce Directive 2000/31/EC and Bulgarian Electronic Commerce Act.",
    buildHtml: buildLegalInfoSsr,
  },
  "/contact": {
    title: "Contact | Al-Warda Parfumes",
    description:
      "Confirmed customer support email, telephone, and postal address for Al-Warda Parfumes.",
    buildHtml: buildContactSsr,
  },
};

export function injectLegalSsrIntoHtml(html, pathname) {
  const cleanPath = String(pathname || "").replace(/\/+$/, "") || "/";
  const entry = LEGAL_SSR_PAGES[cleanPath];
  if (!entry || typeof html !== "string") return html;

  const canonicalUrl = `${SITE_ORIGIN}${cleanPath}`;
  let out = html
    .replace(/<title>[^<]*<\/title>/i, `<title>${entry.title}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${entry.description}" />`,
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${canonicalUrl}" />`,
    );

  const mainHtml = entry.buildHtml();
  if (/<main\s+class="warda-ssr-fallback"[\s\S]*?<\/main>/i.test(out)) {
    out = out.replace(
      /<main\s+class="warda-ssr-fallback"[\s\S]*?<\/main>/i,
      mainHtml,
    );
  } else {
    out = out.replace(/<div\s+id="root"[^>]*>/i, (m) => `${m}\n${mainHtml}`);
  }
  return out;
}
