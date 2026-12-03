/**
 * Server-Side Rendered (SSR) fallback HTML for legal pages so compliance
 * scanners, search engines, and non-JS crawlers read the exact legal texts
 * on /privacy-policy, /cookie-policy, and /legal-information without needing
 * client-side JavaScript execution.
 *
 * React hydrates and replaces #root cleanly in normal browsers.
 * Never invents seller/company data — preserves all [PLACEHOLDERS] verbatim.
 */

const SITE_ORIGIN = "https://al-warda.egor-grebennykov.workers.dev";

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

const PRIVACY_POLICY_SSR = `
  <main class="warda-ssr-fallback" style="max-width:960px;margin:0 auto;padding:2rem;color:#f7ede2;">
    <h1>Privacy Policy</h1>
    <p><strong>Publication status:</strong> Awaiting business information (Draft)</p>
    <p><strong>Last updated:</strong> 3 December 2026</p>
    <p><strong>Current Operational Stage (Pre-Launch / Testing):</strong> Al-Warda is currently in a pre-launch and demand-measurement stage prior to company registration. No commercial orders or payments are currently accepted. Sections describing orders, delivery, and accounting records apply only once commercial operations officially commence after company registration.</p>

    <h2>1. Data controller</h2>
    <p>The controller responsible for personal data processed through the Al-Warda website is:</p>
    <ul>
      <li><strong>Legal name:</strong> [FULL LEGAL NAME OF THE INDIVIDUAL OR COMPANY]</li>
      <li><strong>Legal form:</strong> [LEGAL FORM, IF APPLICABLE]</li>
      <li><strong>Registered/business address:</strong> [FULL POSTAL ADDRESS]</li>
      <li><strong>Email:</strong> [OFFICIAL CONTACT EMAIL]</li>
      <li><strong>Registration number:</strong> [COMPANY/TRADE REGISTER NUMBER, IF APPLICABLE]</li>
    </ul>
    <p>For privacy-related questions or requests, contact us at [PRIVACY CONTACT EMAIL].</p>
    <p><strong>Data Protection Officer:</strong> [DPO NAME AND CONTACT DETAILS, IF A DPO IS LEGALLY REQUIRED OR HAS BEEN APPOINTED]. If no DPO is required or appointed, this section should be removed.</p>

    <h2>2. Personal data we process</h2>
    <p>Depending on how you use the website, we may process:</p>
    <ul>
      <li><strong>Account information:</strong> [IDENTIFY THE ACTUAL FIELDS, e.g. name and email address].</li>
      <li><strong>Order information:</strong> [ACTUAL ORDER, DELIVERY AND CONTACT FIELDS].</li>
      <li><strong>Payment information:</strong> [EXPLAIN WHETHER PAYMENT DETAILS ARE PROCESSED BY A PAYMENT PROVIDER AND WHETHER THE WEBSITE RECEIVES ANY PAYMENT DATA].</li>
      <li><strong>Customer communications:</strong> information you send through [ACTUAL CONTACT CHANNELS].</li>
      <li><strong>Technical information:</strong> [ACTUAL SERVER LOGS, IP ADDRESSES, DEVICE/BROWSER DATA, SECURITY EVENTS].</li>
      <li><strong>Preferences:</strong> [ACTUAL COOKIE, LOCAL STORAGE OR OTHER PREFERENCE DATA].</li>
    </ul>
    <p>We do not intentionally request personal data that is unnecessary for the relevant service.</p>

    <h2>3. Purposes and legal bases</h2>
    <p>We process personal data only where a legal basis under Article 6 GDPR applies.</p>
    <table>
      <thead>
        <tr><th>Purpose</th><th>Data concerned</th><th>Legal basis</th></tr>
      </thead>
      <tbody>
        <tr><td>Creating and maintaining a customer account</td><td>[ACTUAL ACCOUNT FIELDS]</td><td>Performance of a contract or steps requested before entering into a contract — Article 6(1)(b) GDPR</td></tr>
        <tr><td>Processing orders, delivery and customer requests</td><td>[ACTUAL ORDER AND CONTACT FIELDS]</td><td>Performance of a contract — Article 6(1)(b) GDPR</td></tr>
        <tr><td>Accounting, tax and other legally required records</td><td>[ACTUAL REQUIRED RECORDS]</td><td>Compliance with a legal obligation — Article 6(1)(c) GDPR</td></tr>
        <tr><td>Website security, fraud prevention and troubleshooting</td><td>[ACTUAL TECHNICAL DATA]</td><td>Legitimate interests — Article 6(1)(f) GDPR, where applicable</td></tr>
        <tr><td>Responding to enquiries</td><td>[ACTUAL COMMUNICATION DATA]</td><td>Steps taken at your request before a contract, performance of a contract, or legitimate interests, depending on the enquiry</td></tr>
        <tr><td>Optional analytics, advertising or marketing</td><td>[ONLY IF ACTUALLY USED]</td><td>Consent — Article 6(1)(a) GDPR, where required</td></tr>
      </tbody>
    </table>
    <p>Where we rely on legitimate interests, those interests are: [DESCRIBE THE SPECIFIC INTERESTS, e.g. protecting the website against abuse]. You may object as explained below.</p>
    <p>We will not use personal data for a materially different purpose without providing the information required by data protection law.</p>

    <h2>4. Recipients and service providers</h2>
    <p>We may disclose personal data only where necessary and lawful, including to:</p>
    <ul>
      <li><strong>Website hosting and infrastructure providers:</strong> [ACTUAL PROVIDER NAME AND ROLE].</li>
      <li><strong>Database and authentication providers:</strong> [ACTUAL PROVIDER NAME AND ROLE].</li>
      <li><strong>Payment providers:</strong> [ACTUAL PROVIDER NAME AND ROLE, IF USED].</li>
      <li><strong>Delivery and fulfilment providers:</strong> [ACTUAL PROVIDER NAME AND ROLE, IF USED].</li>
      <li><strong>Email and customer-support providers:</strong> [ACTUAL PROVIDER NAME AND ROLE, IF USED].</li>
      <li><strong>Professional advisers and public authorities:</strong> where necessary to comply with law or establish, exercise or defend legal claims.</li>
    </ul>
    <p>The actual providers used by this website are: [INSERT VERIFIED PROVIDER LIST AND WHAT DATA EACH RECEIVES].</p>
    <p>We do not sell personal data.</p>

    <h2>5. International transfers</h2>
    <p>Where a provider processes personal data outside the European Economic Area (EEA), we will use a lawful transfer mechanism where required, such as an applicable European Commission adequacy decision or appropriate safeguards under GDPR Articles 46–49.</p>
    <p>Relevant countries, providers and safeguards: [LIST ACTUAL TRANSFERS AND SAFEGUARDS, OR STATE THAT NO SUCH TRANSFERS ARE MADE AFTER VERIFYING THIS].</p>

    <h2>6. How long we keep personal data</h2>
    <p>We retain personal data only for as long as necessary for the purpose for which it was collected, subject to statutory retention requirements.</p>
    <table>
      <thead>
        <tr><th>Data category</th><th>Retention period or criteria</th></tr>
      </thead>
      <tbody>
        <tr><td>Customer account data</td><td>[ACTUAL PERIOD OR CRITERIA; e.g. until account deletion, subject to legal claims]</td></tr>
        <tr><td>Order and accounting records</td><td>[PERIOD REQUIRED UNDER APPLICABLE BULGARIAN LAW]</td></tr>
        <tr><td>Customer support messages</td><td>[ACTUAL PERIOD OR CRITERIA]</td></tr>
        <tr><td>Security and server logs</td><td>[ACTUAL PERIOD]</td></tr>
        <tr><td>Consent records, if any</td><td>[ACTUAL PERIOD]</td></tr>
        <tr><td>Other data</td><td>[ACTUAL PERIOD OR CRITERIA]</td></tr>
      </tbody>
    </table>
    <p>When data is no longer needed, it will be deleted or anonymised unless retention is required by law.</p>

    <h2>7. Your rights</h2>
    <p>Subject to the conditions and exceptions in the GDPR, you may have the right to:</p>
    <ul>
      <li><strong>Access (Article 15):</strong> obtain confirmation whether we process your personal data and receive a copy.</li>
      <li><strong>Rectification (Article 16):</strong> correct inaccurate or incomplete data.</li>
      <li><strong>Erasure (Article 17):</strong> request deletion of personal data where the legal conditions are met.</li>
      <li><strong>Restriction (Article 18):</strong> request that we limit processing in certain circumstances.</li>
      <li><strong>Data portability (Article 20):</strong> receive certain data you provided in a structured, commonly used and machine-readable format and, where technically feasible, have it transmitted to another controller.</li>
      <li><strong>Object (Article 21):</strong> object to processing based on legitimate interests. You have an absolute right to object to direct marketing processing.</li>
    </ul>
    <p>To exercise a right, contact [PRIVACY CONTACT EMAIL]. We may need to verify your identity before responding. We will respond within the period required by the GDPR.</p>

    <h2>8. Withdrawal of consent</h2>
    <p>Where processing is based on your consent, you may withdraw it at any time. Withdrawal does not affect the lawfulness of processing carried out before withdrawal.</p>
    <p>To withdraw consent, use Cookie Settings or contact [PRIVACY CONTACT EMAIL].</p>

    <h2>9. Right to lodge a complaint</h2>
    <p>You have the right to lodge a complaint with a competent data protection supervisory authority, in particular the authority in the EU Member State of your habitual residence, place of work, or place of the alleged infringement.</p>
    <p>If the controller is established in Bulgaria, the supervisory authority is: Commission for Personal Data Protection (CPDP / КЗЛД), Website: <a href="https://cpdp.bg/">https://cpdp.bg/</a>. Address and current contact details: see the authority's official website.</p>
    <p>You may also contact us first, although this does not limit your right to complain to a supervisory authority.</p>

    <h2>10. Whether providing data is required (GDPR Article 13(2)(e))</h2>
    <p>Whether the provision of personal data is a statutory or contractual requirement, or a requirement necessary to enter into a contract, depends on the feature you use. Providing your email for pre-launch notification or enquiries is voluntary, but if you do not provide it we cannot notify you or reply. For future commercial orders after launch, contact and delivery data will be a contractual and statutory requirement, and failure to provide it means we cannot complete the order. Optional cookies, analytics, and marketing are voluntary and refusing them has no consequence on browsing.</p>

    <h2>11. Automated decision-making and profiling</h2>
    <p>[CHOOSE AND COMPLETE ONE OPTION]</p>
    <ul>
      <li><strong>Option A:</strong> We do not make decisions based solely on automated processing, including profiling, that produce legal effects concerning you or similarly significantly affect you within the meaning of Article 22 GDPR.</li>
      <li><strong>Option B:</strong> We use the following automated decision-making or profiling: [DESCRIBE THE LOGIC, DATA USED, SIGNIFICANCE AND EXPECTED CONSEQUENCES, AND EXPLAIN AVAILABLE RIGHTS].</li>
    </ul>
    <p>Do not use Option A until you have checked the actual website, advertising, fraud-prevention and order-processing systems.</p>

    <h2>12. Security</h2>
    <p>We use appropriate technical and organisational measures designed to protect personal data against unauthorised access, alteration, disclosure, loss or destruction. No method of internet transmission or storage can be guaranteed to be completely secure.</p>

    <h2>13. Changes to this policy</h2>
    <p>We may update this Privacy Policy when our processing activities or legal requirements change. The latest version and its update date will be published on this page.</p>

    <h2>14. Contact</h2>
    <p>For questions or requests concerning this Privacy Policy, contact: [LEGAL NAME], [POSTAL ADDRESS], [PRIVACY CONTACT EMAIL].</p>
    ${LEGAL_FOOTER_NAV}
  </main>
`;

const COOKIE_POLICY_SSR = `
  <main class="warda-ssr-fallback" style="max-width:960px;margin:0 auto;padding:2rem;color:#f7ede2;">
    <h1>Cookie Policy</h1>
    <p><strong>Publication status:</strong> Awaiting business information (Draft)</p>
    <p><strong>Last updated:</strong> 3 December 2026</p>

    <h2>1. About this policy</h2>
    <p>This Cookie Policy explains how the Al-Warda website uses cookies and similar technologies, including local storage and session storage.</p>
    <p>A cookie is a small text file stored on your device. Similar technologies may store information in your browser or access information already stored there.</p>

    <h2>2. Technologies used on this website</h2>
    <p>The website's storage technologies must be reviewed periodically. The following entries have been identified during a preliminary source-code review and must be verified against the live website before this table is treated as complete.</p>
    <table>
      <thead>
        <tr><th>Name/key</th><th>Storage type</th><th>Provider</th><th>Purpose</th><th>Duration</th></tr>
      </thead>
      <tbody>
        <tr><td><code>alwarda_session</code></td><td>Cookie (HttpOnly, Secure, SameSite=Lax)</td><td>First-party Al-Warda website</td><td>Account authentication and signed user session (strictly necessary / technical)</td><td>7 days</td></tr>
        <tr><td><code>alwarda_theme</code></td><td>Cookie</td><td>First-party Al-Warda website</td><td>Remembering the user's display theme (functional preference)</td><td>365 days</td></tr>
        <tr><td><code>warda_currency</code></td><td>Cookie</td><td>First-party Al-Warda website</td><td>Remembering the selected currency (functional preference)</td><td>365 days</td></tr>
      </tbody>
    </table>
    <p>This table is not a guarantee that these are the only technologies used. The website must be tested in a clean browser session and its cookies, local storage and session storage inspected.</p>

    <h2>3. Categories and consent</h2>
    <p>Technologies that are strictly necessary (technical) to provide a service explicitly requested by the visitor may be used without consent where the legal exception applies.</p>
    <p>Technologies used for analytics, advertising, behavioural tracking or other non-essential purposes must not be activated before valid consent where consent is required.</p>
    <p>At the time of the latest website scan, no trackers were detected. This does not replace a technical audit of the live website.</p>

    <h2>4. Managing and withdrawing consent</h2>
    <p>You can change or withdraw your consent at any time by selecting <strong>Cookie Settings</strong>, available in the footer on every page.</p>
    <p>Withdrawing consent must be as easy as giving it. It will not affect processing that took place lawfully before withdrawal.</p>

    <h2>5. How to block or delete cookies in your browser</h2>
    <p>You can usually view, block or delete cookies through your browser's privacy or security settings. The exact steps depend on your browser version.</p>
    <ul>
      <li><strong>Google Chrome:</strong> Settings → Privacy and security → Third-party cookies or Site settings → See all site data and permissions.</li>
      <li><strong>Microsoft Edge:</strong> Settings → Cookies and site permissions → Manage and delete cookies and site data.</li>
      <li><strong>Mozilla Firefox:</strong> Settings → Privacy &amp; Security → Cookies and Site Data.</li>
      <li><strong>Safari on macOS:</strong> Safari → Settings → Privacy → Manage Website Data.</li>
      <li><strong>Safari on iPhone/iPad:</strong> Settings → Apps → Safari → Advanced → Website Data.</li>
    </ul>
    <p>Blocking all cookies or clearing website storage may affect account login, saved preferences, shopping-basket functionality or other website features.</p>
    <p>Browser controls do not necessarily withdraw consent recorded separately by a website. Where a consent mechanism is provided, use the website's own settings as well.</p>

    <h2>6. Third-party technologies</h2>
    <p>[LIST EACH VERIFIED THIRD-PARTY COOKIE OR SIMILAR TECHNOLOGY, ITS PROVIDER, PURPOSE AND DURATION. IF NONE ARE USED, STATE THIS ONLY AFTER VERIFYING THE LIVE SITE.]</p>

    <h2>7. Changes and contact</h2>
    <p>We may update this policy when the website's technologies change. The latest update date is shown at the top of this page.</p>
    <p>Questions about this policy: [OFFICIAL CONTACT EMAIL].</p>
    ${LEGAL_FOOTER_NAV}
  </main>
`;

const LEGAL_INFORMATION_SSR = `
  <main class="warda-ssr-fallback" style="max-width:960px;margin:0 auto;padding:2rem;color:#f7ede2;">
    <h1>Legal Information</h1>
    <p><strong>Publication status:</strong> Awaiting business information (Draft)</p>
    <p><strong>Last updated:</strong> 3 December 2026</p>

    <h2>1. Website operator</h2>
    <p>This website, Al-Warda, is operated by:</p>
    <ul>
      <li><strong>Full legal name / company name:</strong> [EXACT NAME AS SHOWN IN OFFICIAL DOCUMENTS]</li>
      <li><strong>Legal form:</strong> [LEGAL FORM, IF APPLICABLE]</li>
      <li><strong>Registered or establishment address:</strong> [FULL POSTAL ADDRESS: STREET, NUMBER, POSTCODE, CITY, COUNTRY]</li>
      <li><strong>Email address:</strong> [OFFICIAL EMAIL ADDRESS]</li>
      <li><strong>Telephone:</strong> [TELEPHONE NUMBER, IF YOU CHOOSE TO PROVIDE ONE]</li>
    </ul>

    <h2>2. Registration details</h2>
    <ul>
      <li><strong>Register:</strong> [NAME OF THE OFFICIAL REGISTER, IF REGISTERED]</li>
      <li><strong>Registration number:</strong> [OFFICIAL REGISTRATION NUMBER, IF APPLICABLE]</li>
    </ul>

    <h2>3. VAT information</h2>
    <ul>
      <li><strong>VAT identification number:</strong> [VALID VAT ID, IF THE ACTIVITY IS SUBJECT TO VAT]</li>
    </ul>
    <p>If the activity is not subject to VAT or no VAT identification number is legally applicable, do not insert a made-up number. Confirm the correct disclosure with a qualified Bulgarian accountant or lawyer.</p>

    <h2>4. Responsible for website content</h2>
    <p>The website is operated by the person or entity identified above.</p>
    <p>For questions about the website or its content, contact: [OFFICIAL EMAIL ADDRESS].</p>

    <h2>5. Prices and delivery</h2>
    <p>Where prices are displayed, the applicable taxes and delivery costs will be identified before the customer places an order, as required by applicable law. The final amount payable and any delivery charges will be shown during checkout before the order is submitted.</p>
    <p>[ADAPT THIS SECTION TO THE ACTUAL CHECKOUT AND TAX TREATMENT.]</p>

    <h2>6. Related legal documents</h2>
    <ul>
      <li>Privacy Policy: <a href="/privacy-policy">/privacy-policy</a></li>
      <li>Cookie Policy: <a href="/cookie-policy">/cookie-policy</a></li>
      <li>Terms of Sale: <a href="/terms">/terms</a></li>
      <li>Returns and withdrawal information: <a href="/returns-refunds">/returns-refunds</a></li>
      <li>Accessibility Statement: [LINK, IF AVAILABLE]</li>
    </ul>
    ${LEGAL_FOOTER_NAV}
  </main>
`;

const LEGAL_SSR_PAGES = {
  "/privacy-policy": {
    title: "Privacy Policy | Al-Warda Parfumes",
    description:
      "Privacy Policy for Al-Warda Parfumes covering GDPR Articles 13–21, data controller, purposes, legal bases, recipients, retention, and your rights.",
    mainHtml: PRIVACY_POLICY_SSR,
  },
  "/cookie-policy": {
    title: "Cookie Policy | Al-Warda Parfumes",
    description:
      "Cookie Policy for Al-Warda Parfumes listing cookies and storage technologies, purposes, durations, consent management, and browser controls.",
    mainHtml: COOKIE_POLICY_SSR,
  },
  "/legal-information": {
    title: "Legal Information | Al-Warda Parfumes",
    description:
      "Legal Information and operator notice for Al-Warda Parfumes under E-Commerce Directive 2000/31/EC.",
    mainHtml: LEGAL_INFORMATION_SSR,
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

  if (/<main\s+class="warda-ssr-fallback"[\s\S]*?<\/main>/i.test(out)) {
    out = out.replace(
      /<main\s+class="warda-ssr-fallback"[\s\S]*?<\/main>/i,
      entry.mainHtml,
    );
  } else {
    out = out.replace(/<div\s+id="root"[^>]*>/i, (m) => `${m}\n${entry.mainHtml}`);
  }
  return out;
}
