import { useState } from "react";
import { Link } from "react-router";
import { useLanguage } from "../../context/languageContext";
import {
  LEGAL_PAGE_REGISTRY,
  MODEL_WITHDRAWAL_FORM_TEXT,
  buildModelWithdrawalFormText,
} from "../../data/legalPagesData";
import {
  OPERATOR_CONFIG,
  evaluateLaunchReadiness,
} from "../../data/operatorConfig";
import { openCookieSettings } from "../../utils/cookieConsent";
import "./LegalPage.css";

function DraftStatusBanner({ meta }) {
  const readiness = evaluateLaunchReadiness(OPERATOR_CONFIG);
  if (readiness.canAcceptLivePublicOrders && meta.publicationStatus === "Approved for publication") {
    return null;
  }

  return (
    <div className="warda-legal-draft-banner" role="note">
      <div className="warda-legal-draft-banner__row">
        <span className="warda-legal-draft-badge">
          Publication status: {meta.publicationStatus}
        </span>
        <span className="warda-legal-meta-pill">Version: {meta.version}</span>
        <span className="warda-legal-meta-pill">
          Last updated: {meta.lastUpdated}
        </span>
      </div>
      <p className="warda-legal-draft-banner__note">
        Al-Warda is currently in its legal setup stage prior to commercial
        launch in Bulgaria, Romania, and Greece. Company registration (EIK),
        courier agreements for fragrance shipments, and final legal review are
        in progress and will be updated here before public commercial orders
        begin.
      </p>
    </div>
  );
}

const LEGAL_NAV_LABELS = {
  ru: {
    terms: "Условия использования",
    "privacy-policy": "Политика конфиденциальности",
    "cookie-policy": "Политика файлов cookie",
    "returns-refunds": "Возврат и возмещение",
    shipping: "Доставка и оплата",
    "legal-information": "Юридическая информация",
    contact: "Связаться с Al-Warda",
    cookieSettings: "Настройки cookie",
  },
  bg: {
    terms: "Общи условия",
    "privacy-policy": "Политика за поверителност",
    "cookie-policy": "Политика за бисквитки",
    "returns-refunds": "Връщане и възстановяване",
    shipping: "Доставка",
    "legal-information": "Правна информация",
    contact: "Свържете се с Al-Warda",
    cookieSettings: "Настройки за бисквитки",
  },
  ro: {
    terms: "Termeni și condiții",
    "privacy-policy": "Politica de confidențialitate",
    "cookie-policy": "Politica privind modulele cookie",
    "returns-refunds": "Retururi și rambursări",
    shipping: "Livrare și expediere",
    "legal-information": "Informații legale",
    contact: "Contactați Al-Warda",
    cookieSettings: "Setări cookie",
  },
  el: {
    terms: "Όροι και Προϋποθέσεις",
    "privacy-policy": "Πολιτική Απορρήτου",
    "cookie-policy": "Πολιτική Cookies",
    "returns-refunds": "Επιστροφές και Επιστροφές Χρημάτων",
    shipping: "Αποστολή και Παράδοση",
    "legal-information": "Νομικές Πληροφορίες",
    contact: "Επικοινωνία με Al-Warda",
    cookieSettings: "Ρυθμίσεις Cookies",
  },
  hu: {
    terms: "Általános Szerződési Feltételek",
    "privacy-policy": "Adatvédelmi tájékoztató",
    "cookie-policy": "Süti szabályzat",
    "returns-refunds": "Visszaküldés és visszatérítés",
    shipping: "Szállítás és kézbesítés",
    "legal-information": "Jogi információk",
    contact: "Kapcsolat az Al-Warda-val",
    cookieSettings: "Süti beállítások",
  },
  en: {
    terms: "Terms and Conditions",
    "privacy-policy": "Privacy Policy",
    "cookie-policy": "Cookie Policy",
    "returns-refunds": "Returns and Refunds",
    shipping: "Shipping and Delivery",
    "legal-information": "Legal Information",
    contact: "Contact Al-Warda",
    cookieSettings: "Cookie Settings",
  },
};

function LegalNavSidebar({ currentSlug }) {
  const { language } = useLanguage();
  const labels = LEGAL_NAV_LABELS[language] || LEGAL_NAV_LABELS.en;

  return (
    <nav className="warda-legal-nav" aria-label="Legal pages navigation">
      {LEGAL_PAGE_REGISTRY.map((page) => (
        <Link
          key={page.slug}
          to={page.route}
          className={`warda-legal-nav__link ${
            page.slug === currentSlug ? "warda-legal-nav__link--active" : ""
          }`}
        >
          {labels[page.slug] || page.title}
        </Link>
      ))}
      <button
        type="button"
        className="warda-legal-nav__btn"
        onClick={openCookieSettings}
      >
        {labels.cookieSettings}
      </button>
    </nav>
  );
}

function ModelWithdrawalFormBlock() {
  const [formState, setFormState] = useState({
    productName: "",
    orderNumber: "",
    orderDate: "",
    receiptDate: "",
    consumerName: "",
    consumerAddress: "",
    consumerEmail: "",
    date: "",
  });
  const [generatedText, setGeneratedText] = useState("");

  const handleDownload = (text) => {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "al-warda-model-withdrawal-form.txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleGenerate = (e) => {
    e.preventDefault();
    setGeneratedText(buildModelWithdrawalFormText(formState));
  };

  return (
    <section className="warda-withdrawal-section" id="model-withdrawal-form">
      <h2>Model Withdrawal Form</h2>

      <div className="warda-legal-card">
        <p>
          <strong>To:</strong> {OPERATOR_CONFIG.legalName} (
          {OPERATOR_CONFIG.tradingName})
          <br />
          <strong>Address:</strong> {OPERATOR_CONFIG.postalAddress}
          <br />
          <strong>Email:</strong> {OPERATOR_CONFIG.returnsEmail}
        </p>
        <p>
          I hereby give notice that I withdraw from my contract of sale of the
          following goods:
        </p>
        <ul>
          <li>Product name:</li>
          <li>Order number:</li>
          <li>Date of order:</li>
          <li>Date of receipt:</li>
          <li>Consumer name:</li>
          <li>Consumer address:</li>
          <li>Consumer email:</li>
        </ul>
        <p>Signature (only if this form is submitted on paper):</p>
        <p>Date:</p>
        <p>
          This form is optional. Customers may exercise their right of
          withdrawal through another unequivocal statement.
        </p>
        <button
          type="button"
          className="warda-legal-action-btn"
          onClick={() => handleDownload(MODEL_WITHDRAWAL_FORM_TEXT)}
        >
          Download blank Model Withdrawal Form (.txt)
        </button>
      </div>

      <form className="warda-withdrawal-form" onSubmit={handleGenerate}>
        <h3>Prepare withdrawal statement online (optional)</h3>
        <div className="warda-withdrawal-grid">
          <label>
            Product name
            <input
              type="text"
              value={formState.productName}
              onChange={(e) =>
                setFormState((s) => ({ ...s, productName: e.target.value }))
              }
            />
          </label>
          <label>
            Order number
            <input
              type="text"
              value={formState.orderNumber}
              onChange={(e) =>
                setFormState((s) => ({ ...s, orderNumber: e.target.value }))
              }
            />
          </label>
          <label>
            Date of order
            <input
              type="date"
              value={formState.orderDate}
              onChange={(e) =>
                setFormState((s) => ({ ...s, orderDate: e.target.value }))
              }
            />
          </label>
          <label>
            Date of receipt
            <input
              type="date"
              value={formState.receiptDate}
              onChange={(e) =>
                setFormState((s) => ({ ...s, receiptDate: e.target.value }))
              }
            />
          </label>
          <label>
            Consumer name
            <input
              type="text"
              value={formState.consumerName}
              onChange={(e) =>
                setFormState((s) => ({ ...s, consumerName: e.target.value }))
              }
            />
          </label>
          <label>
            Consumer address
            <input
              type="text"
              value={formState.consumerAddress}
              onChange={(e) =>
                setFormState((s) => ({ ...s, consumerAddress: e.target.value }))
              }
            />
          </label>
          <label>
            Consumer email
            <input
              type="email"
              value={formState.consumerEmail}
              onChange={(e) =>
                setFormState((s) => ({ ...s, consumerEmail: e.target.value }))
              }
            />
          </label>
          <label>
            Date
            <input
              type="date"
              value={formState.date}
              onChange={(e) =>
                setFormState((s) => ({ ...s, date: e.target.value }))
              }
            />
          </label>
        </div>

        <div className="warda-withdrawal-actions">
          <button type="submit" className="warda-legal-action-btn">
            Generate withdrawal statement
          </button>
          {generatedText && (
            <button
              type="button"
              className="warda-legal-action-btn warda-legal-action-btn--secondary"
              onClick={() => handleDownload(generatedText)}
            >
              Download filled form (.txt)
            </button>
          )}
        </div>

        {generatedText && (
          <pre className="warda-withdrawal-preview">{generatedText}</pre>
        )}
      </form>
    </section>
  );
}

function TermsContent({ meta }) {
  return (
    <>
      <div className="warda-legal-card" role="note">
        <p>
          <strong>Current Legal Setup Notice:</strong>{" "}
          {OPERATOR_CONFIG.tradingName} is currently completing Bulgarian
          commercial entity registration, courier contracts for perfume
          shipments, and per-SKU EU cosmetics documentation checks. Commercial
          sales will commence only once these statutory registrations and
          verifications are finalized.
        </p>
      </div>

      <p>
        <strong>Version:</strong> {meta.version}
        <br />
        <strong>Last updated:</strong> {meta.lastUpdated}
      </p>

      <h2>1. About these Terms</h2>
      <p>
        These Terms and Conditions govern the use of the{" "}
        {OPERATOR_CONFIG.tradingName} website and the purchase of products
        through our online store.
      </p>
      <p>The website is operated by:</p>
      <div className="warda-legal-card">
        <p>
          <strong>Operator / Seller:</strong> {OPERATOR_CONFIG.legalName}
          <br />
          <strong>Trading name:</strong> {OPERATOR_CONFIG.tradingName}
          <br />
          <strong>Legal form:</strong> {OPERATOR_CONFIG.legalForm}
          <br />
          <strong>Company registration number (EIK):</strong>{" "}
          {OPERATOR_CONFIG.registrationNumber}
          <br />
          <strong>VAT number:</strong> {OPERATOR_CONFIG.vatNumber}
          <br />
          <strong>Address:</strong> {OPERATOR_CONFIG.postalAddress}
          <br />
          <strong>Email:</strong> {OPERATOR_CONFIG.contactEmail}
          <br />
          <strong>Telephone:</strong> {OPERATOR_CONFIG.phone}
        </p>
      </div>
      <p>
        In these Terms, “Al-Warda”, “we”, “us” and “our” refer to the operator
        identified above.
      </p>
      <p>
        By using the website, you agree to comply with these Terms. A purchase
        contract is concluded in accordance with the ordering and confirmation
        process described below.
      </p>

      <h2>2. Products</h2>
      <p>
        Al-Warda offers original full-size perfumes, official discovery/gift
        sets, and official manufacturer samples. We do not sell decants or
        repackaged liquids.
      </p>
      <p>
        We make reasonable efforts to ensure that product descriptions,
        photographs, prices, and availability information are accurate. Minor
        differences in outer packaging, printing, or colour may occur due to
        manufacturer updates or screen settings, provided that the product
        supplied remains the authentic product ordered and complies with
        applicable EU law.
      </p>
      <p>
        Products are made available for commercial purchase only after
        verification of required EU cosmetics labelling and supply-chain
        traceability documentation. Product availability is subject to stock
        confirmation.
      </p>

      <h2>3. Prices and additional costs</h2>
      <p>
        All prices displayed on the website are expressed in EUR (with optional
        indicative display in local currency where selected; final settlement at
        checkout is in EUR).
      </p>
      <p>
        Applicable tax treatment follows Bulgarian and EU VAT legislation based
        on the seller&apos;s registration status at the time of sale. All
        applicable taxes and delivery charges are displayed clearly before you
        submit your order.
      </p>
      <p>
        We reserve the right to correct obvious technical or pricing errors
        before an order is accepted. If an order is affected by an obvious
        error, we will inform you and provide the legally applicable options.
      </p>

      <h2>4. Placing an order</h2>
      <p>
        To place an order, you select products, add them to the shopping bag,
        and complete the checkout process. Before submitting an order, you can
        review:
      </p>
      <ul>
        <li>The selected products and quantities.</li>
        <li>Unit prices and subtotal.</li>
        <li>Delivery destination and available shipping method.</li>
        <li>Payment method (PayPal).</li>
        <li>Delivery charges and the final total amount payable.</li>
      </ul>
      <p>
        You are responsible for providing accurate contact and delivery
        information. The final order-submission button is clearly labelled to
        indicate that placing the order creates an obligation to pay.
      </p>
      <p>
        An order acknowledgment confirms receipt of your order request and does
        not constitute confirmation of payment unless payment has actually been
        captured by our payment processor. The purchase contract is concluded
        upon order acceptance confirmation, subject to applicable law.
      </p>

      <h2>5. Payment</h2>
      <p>
        The only online payment method currently integrated at checkout is{" "}
        <strong>PayPal</strong>, processed by{" "}
        <strong>{OPERATOR_CONFIG.paymentProviderName}</strong>.
      </p>
      <ul>
        <li>
          <strong>PayPal Business Checkout:</strong> Payments are authorized and
          captured server-side via PayPal Orders v2. Depending on PayPal&apos;s
          availability in your country, you may pay using your PayPal balance or
          supported funding instruments offered within PayPal&apos;s interface.
        </li>
      </ul>
      <p>
        Al-Warda does not collect, process, or store your payment card numbers
        or PayPal credentials. Cash on delivery and direct standalone card
        gateways are not currently offered.
      </p>
      <p>
        If a PayPal payment fails, is cancelled, or remains pending/unconfirmed,
        the order is never marked as paid until verified server-side capture or
        signed PayPal webhook confirmation is received.
      </p>

      <h2>6. Delivery</h2>
      <p>
        Al-Warda&apos;s initial target delivery markets are{" "}
        <strong>Bulgaria, Romania, and Greece</strong>. Orders to unsupported
        destinations (including Hungary, which is currently disabled) cannot be
        placed at checkout.
      </p>
      <p>
        Available delivery methods, verified charges, and realistic delivery
        estimates are displayed at checkout and in our{" "}
        <Link to="/shipping">Shipping and Delivery Policy</Link> once courier
        contracts are confirmed.
      </p>
      <p>
        Under EU and Bulgarian consumer-protection law, where the seller
        arranges delivery, risk of loss or damage passes to the consumer only
        when the consumer (or a third party indicated by the consumer, other
        than the carrier) acquires physical possession of the goods.
      </p>

      <h2>7. Right of withdrawal (14 days)</h2>
      <p>
        Consumers purchasing online have a statutory right to withdraw from the
        distance contract within <strong>14 days</strong> without giving any
        reason, subject to narrow statutory exceptions under Directive
        2011/83/EU and the Bulgarian Consumer Protection Act (ЗЗП).
      </p>
      <p>
        The 14-day withdrawal period begins on the day you (or a third party
        indicated by you, other than the carrier) acquire physical possession of
        the goods. Full instructions, the sealed-goods hygiene exception, and
        the Model Withdrawal Form are set out in our{" "}
        <Link to="/returns-refunds">Returns and Refunds Policy</Link>.
      </p>

      <h2>8. Legal guarantee and defective products</h2>
      <p>
        Consumers benefit from the mandatory <strong>2-year statutory legal
        guarantee of conformity</strong> under Directive (EU) 2019/771 and
        applicable Bulgarian consumer law. Nothing in these Terms limits or
        excludes mandatory statutory consumer rights.
      </p>

      <h2>9. Product authenticity and cosmetics compliance</h2>
      <p>
        All perfumes offered commercially by Al-Warda must comply with{" "}
        <strong>Regulation (EC) No 1223/2009</strong> on cosmetic products,
        including EU Responsible Person identification, INCI ingredient lists,
        batch codes, and mandatory warnings in the official language of the
        destination country (Bulgarian, Romanian, or Greek).
      </p>
      <p>
        Customers should follow all manufacturer instructions and flammability
        warnings. Do not use a product if its packaging appears damaged or
        tampered with.
      </p>

      <h2>10. Website use</h2>
      <p>Visitors and customers must not:</p>
      <ul>
        <li>Use the website for unlawful or fraudulent purposes.</li>
        <li>
          Attempt to gain unauthorized access to accounts, databases, or
          administrative endpoints.
        </li>
        <li>Interfere with website security or introduce malicious code.</li>
        <li>Submit fraudulent orders or misuse promotional codes.</li>
      </ul>

      <h2>11. Intellectual property</h2>
      <p>
        Website content, branding, design elements, and original materials are
        protected by applicable intellectual-property laws. Third-party
        fragrance trademarks and brand names remain the property of their
        respective owners and are used solely to identify genuine products.
      </p>

      <h2>12. Complaints and dispute resolution</h2>
      <p>
        For complaints or support, contact us via the{" "}
        <Link to="/contact">Contact page</Link> or at{" "}
        {OPERATOR_CONFIG.contactEmail}. We review complaints promptly and in
        accordance with statutory timeframes.
      </p>
      <p>
        Consumers in Bulgaria may also contact the{" "}
        <strong>Commission for Consumer Protection (КЗП / KZP)</strong> (
        <a href="https://kzp.bg/" target="_blank" rel="noopener noreferrer">
          https://kzp.bg/
        </a>
        ) and its Conciliation Commissions for alternative dispute resolution.
        Mandatory consumer rights in Romania and Greece remain unaffected.
      </p>

      <h2>13. Applicable law</h2>
      <p>
        These Terms are governed by the laws of the Republic of Bulgaria,
        without depriving consumers residing in Romania, Greece, or another EU
        Member State of mandatory consumer protections granted by the law of
        their country of habitual residence (Article 6(2) Rome I Regulation).
      </p>

      <h2>14. Changes to these Terms</h2>
      <p>
        We may update these Terms when our legal status, operational
        arrangements, or applicable law change. The version in force at the time
        an order is submitted applies to that order.
      </p>

      <h2>15. Contact</h2>
      <p>
        {OPERATOR_CONFIG.legalName} ({OPERATOR_CONFIG.tradingName})
        <br />
        {OPERATOR_CONFIG.postalAddress}
        <br />
        Email: {OPERATOR_CONFIG.contactEmail}
        <br />
        Telephone: {OPERATOR_CONFIG.phone}
      </p>
    </>
  );
}

function PrivacyPolicyContent({ meta }) {
  return (
    <>
      <p>
        <strong>Version:</strong> {meta.version}
        <br />
        <strong>Last updated:</strong> {meta.lastUpdated}
      </p>

      <h2>1. Data controller</h2>
      <p>
        The controller responsible for personal data processed through the{" "}
        {OPERATOR_CONFIG.tradingName} website under Regulation (EU) 2016/679
        (GDPR) is:
      </p>
      <div className="warda-legal-card">
        <ul>
          <li>
            <strong>Operator / Controller:</strong> {OPERATOR_CONFIG.legalName}
          </li>
          <li>
            <strong>Legal status:</strong> {OPERATOR_CONFIG.legalForm}
          </li>
          <li>
            <strong>Address:</strong> {OPERATOR_CONFIG.postalAddress}
          </li>
          <li>
            <strong>Email:</strong> {OPERATOR_CONFIG.contactEmail}
          </li>
          <li>
            <strong>Telephone:</strong> {OPERATOR_CONFIG.phone}
          </li>
          <li>
            <strong>Registration number:</strong>{" "}
            {OPERATOR_CONFIG.registrationNumber}
          </li>
        </ul>
      </div>
      <p>
        For privacy inquiries or to exercise your GDPR rights, contact{" "}
        <strong>{OPERATOR_CONFIG.privacyEmail}</strong>.
      </p>
      <p>
        <strong>Data Protection Officer:</strong> {OPERATOR_CONFIG.dpoDetails}
      </p>

      <h2>2. Personal data we process</h2>
      <p>
        Based on our actual application architecture, we process only the
        personal data necessary for the features you use:
      </p>
      <ul>
        <li>
          <strong>Account information:</strong> first name, last name, email
          address, salted password hash (stored securely server-side and never
          exposed to the browser), saved delivery addresses, and saved phone
          numbers.
        </li>
        <li>
          <strong>Order &amp; checkout information:</strong> recipient name,
          delivery country/city/street/postal code, phone number, selected
          products, order totals, coupon code (if used), and checkout consent
          timestamps.
        </li>
        <li>
          <strong>Payment information:</strong> online payments are processed by{" "}
          {OPERATOR_CONFIG.paymentProviderName}. We receive only PayPal
          transaction references (PayPal Order ID, Capture ID, payment status,
          currency, amount, and payer email if returned by PayPal). We never
          receive or store card numbers or PayPal passwords.
        </li>
        <li>
          <strong>Customer communications &amp; GDPR requests:</strong> name,
          email address, message content, and request type sent via our contact,
          support, or privacy-rights forms.
        </li>
        <li>
          <strong>Pre-launch notification requests (when used):</strong> email
          address, explicit consent flags, timestamp, and non-PII campaign UTM
          parameters.
        </li>
        <li>
          <strong>Technical &amp; security data:</strong> signed{" "}
          <code>HttpOnly</code> session tokens, Cloudflare edge security/abuse
          protection metadata, and server error logs (with PII redaction).
        </li>
        <li>
          <strong>Preferences &amp; consent records:</strong> your cookie
          consent choices and Privacy Policy acknowledgment (policy versions,
          selected categories, and timestamp) stored locally in your browser&apos;s{" "}
          <code>localStorage</code> (<code>alwarda_cookie_consent</code>, with a
          matching technical cookie fallback), along with selected language,
          currency, and display theme.
        </li>
      </ul>

      <h2>3. Purposes and legal bases (Article 6 GDPR)</h2>
      <div className="warda-legal-table-wrap">
        <table className="warda-legal-table">
          <thead>
            <tr>
              <th>Purpose</th>
              <th>Data concerned</th>
              <th>Legal basis</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Creating and maintaining a customer account</td>
              <td>Name, email, password hash, saved addresses/phones</td>
              <td>Performance of a contract — Article 6(1)(b) GDPR</td>
            </tr>
            <tr>
              <td>Processing orders, payments (PayPal), and delivery</td>
              <td>
                Order items, recipient name, delivery address, phone, PayPal
                order/capture IDs
              </td>
              <td>Performance of a contract — Article 6(1)(b) GDPR</td>
            </tr>
            <tr>
              <td>Accounting, tax, VAT/OSS, and statutory record-keeping</td>
              <td>
                Invoices, order totals, payment confirmations, customer
                location/delivery proof
              </td>
              <td>Compliance with a legal obligation — Article 6(1)(c) GDPR</td>
            </tr>
            <tr>
              <td>Website security, session integrity, and fraud prevention</td>
              <td>
                Signed session cookies, revocation tokens, Cloudflare edge
                security logs
              </td>
              <td>
                Legitimate interests (protecting the storefront, accounts, and
                payment endpoints against abuse) — Article 6(1)(f) GDPR
              </td>
            </tr>
            <tr>
              <td>Responding to customer inquiries and GDPR requests</td>
              <td>Name, email, inquiry details, verification correspondence</td>
              <td>
                Article 6(1)(b) (pre-contractual/contractual), Article 6(1)(c)
                (GDPR compliance), or Article 6(1)(f) GDPR
              </td>
            </tr>
            <tr>
              <td>
                Optional marketing emails, analytics (GA4), or advertising
                (Meta Pixel)
              </td>
              <td>
                Email (for newsletter) or non-PII browsing events (only if
                configured and explicitly consented)
              </td>
              <td>Explicit consent — Article 6(1)(a) GDPR</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>4. Recipients and technical service providers</h2>
      <p>
        We do not sell personal data. Personal data is shared only with
        necessary technical providers and, once commercial operations begin,
        payment and courier partners:
      </p>
      <ul>
        <li>
          <strong>Cloudflare, Inc.</strong> — website hosting, edge Worker
          routing, DDoS/WAF protection, and Cloudflare KV storage (session
          revocation and pre-launch notifications).
        </li>
        <li>
          <strong>Nhost (PostgreSQL / Hasura, region eu-central-1)</strong> —
          database hosting for customer accounts, carts, orders, and product
          catalog.
        </li>
        <li>
          <strong>{OPERATOR_CONFIG.paymentProviderName}</strong> — independent
          payment controller/processor for PayPal Checkout transactions.
        </li>
        <li>
          <strong>Resend</strong> — transactional email delivery for order,
          support, and GDPR correspondence (where configured).
        </li>
        <li>
          <strong>Google LLC (Gemini API)</strong> — optional AI fragrance
          assistant (&ldquo;Yasmin&rdquo;), which receives only PII-redacted
          fragrance queries (names, emails, phones, addresses, cards, and
          session tokens are stripped server-side before transmission).
        </li>
        <li>
          <strong>Optional analytics/advertising (Google Analytics 4 / Meta Pixel):</strong>{" "}
          disabled by default; loaded strictly after explicit opt-in consent and
          only when measurement IDs are configured.
        </li>
        <li>
          <strong>Courier partners (pending):</strong> once written courier
          contracts (e.g., Econt / Speedy) are concluded, recipient delivery
          details will be shared solely to fulfil shipments.
        </li>
      </ul>
      <p>
        <em>
          Compliance note: Owner verification and execution of applicable Data
          Processing Agreements (DPAs) with Cloudflare, Nhost, Resend, and
          Google is tracked as a mandatory pre-launch action.
        </em>
      </p>

      <h2>5. International data transfers</h2>
      <p>
        Primary database storage (Nhost PostgreSQL/Hasura) is located in the EEA
        (<code>eu-central-1</code>, Frankfurt, Germany). Certain technical
        providers (Cloudflare, Resend, Google, and — if consented — Meta) may
        process limited technical or communication data in the United States or
        other non-EEA jurisdictions. Where non-EEA transfers occur, they rely on
        the EU–U.S. Data Privacy Framework (where certified) and/or European
        Commission Standard Contractual Clauses (SCCs) under GDPR Article 46.
      </p>

      <h2>6. Retention periods</h2>
      <div className="warda-legal-table-wrap">
        <table className="warda-legal-table">
          <thead>
            <tr>
              <th>Data category</th>
              <th>Retention period and statutory basis</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Order, invoice, payment, and tax/OSS records</td>
              <td>
                <strong>10 years</strong> starting from 1 January of the year
                following the reporting period (Article 12(1) Bulgarian
                Accountancy Act and EU OSS VAT record-keeping rules).
              </td>
            </tr>
            <tr>
              <td>Customer account profile</td>
              <td>
                Retained while your account remains active, or deleted/anonymised
                upon verified erasure request (statutory accounting records are
                preserved separately as required by law).
              </td>
            </tr>
            <tr>
              <td>Authentication session &amp; revocation records</td>
              <td>
                Session cookie valid up to <strong>7 days</strong>; logout
                revocation markers expire automatically with the token lifetime.
              </td>
            </tr>
            <tr>
              <td>Pre-launch notification email &amp; UTM data</td>
              <td>
                Automatically deleted <strong>30 days</strong> after submission
                (enforced via KV TTL), or immediately upon unsubscribe.
              </td>
            </tr>
            <tr>
              <td>Customer support &amp; GDPR request logs</td>
              <td>
                Retained for up to <strong>3 years</strong> for legal defence
                and accountability (GDPR Article 5(2) and general limitation
                periods), unless longer retention is required by law.
              </td>
            </tr>
            <tr>
              <td>Cookie &amp; privacy consent preferences (<code>localStorage</code>)</td>
              <td>
                Stored locally in your browser&apos;s <code>localStorage</code>{" "}
                under <code>alwarda_cookie_consent</code> (and a technical
                cookie fallback valid up to <strong>180 days</strong>) until you
                change your preferences, clear browser storage, or the consent
                policy version updates.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>7. Your GDPR rights</h2>
      <p>Subject to GDPR Articles 15–22, you have the right to:</p>
      <ul>
        <li>
          <strong>Access (Article 15):</strong> obtain confirmation of
          processing and a copy of your personal data.
        </li>
        <li>
          <strong>Rectification (Article 16):</strong> correct inaccurate or
          incomplete data.
        </li>
        <li>
          <strong>Erasure (Article 17):</strong> request deletion of your
          account and personal data where statutory retention obligations do not
          require preservation.
        </li>
        <li>
          <strong>Restriction (Article 18):</strong> request restriction of
          processing in specified circumstances.
        </li>
        <li>
          <strong>Data portability (Article 20):</strong> receive data you
          provided in a structured, machine-readable format.
        </li>
        <li>
          <strong>Object (Article 21):</strong> object to processing based on
          legitimate interests or direct marketing.
        </li>
      </ul>
      <p>
        Logged-in users can submit requests directly from their{" "}
        <Link to="/profile">Profile &rarr; Privacy Rights</Link> section or by
        emailing <strong>{OPERATOR_CONFIG.privacyEmail}</strong>. We respond
        within one month in accordance with Article 12(3) GDPR.
      </p>

      <h2>8. Withdrawal of consent</h2>
      <p>
        You may withdraw cookie/analytics/marketing consent at any time via{" "}
        <button
          type="button"
          className="warda-legal-inline-link"
          onClick={openCookieSettings}
        >
          Cookie Settings
        </button>{" "}
        or by emailing {OPERATOR_CONFIG.privacyEmail}. Withdrawal does not
        affect the lawfulness of prior processing.
      </p>

      <h2>9. Right to lodge a complaint</h2>
      <p>
        You have the right to lodge a complaint with a competent EU data
        protection supervisory authority, in particular in Bulgaria:
      </p>
      <div className="warda-legal-card">
        <p>
          <strong>
            Commission for Personal Data Protection (CPDP / КЗЛД)
          </strong>
          <br />
          Website:{" "}
          <a
            href="https://cpdp.bg/"
            target="_blank"
            rel="noopener noreferrer"
          >
            https://cpdp.bg/
          </a>
        </p>
      </div>

      <h2>10. Automated decision-making and profiling</h2>
      <p>
        We do not make decisions based solely on automated processing, including
        profiling, that produce legal or similarly significant effects under
        Article 22 GDPR.
      </p>

      <h2>11. Security and data breach handling</h2>
      <p>
        We implement technical and organisational security measures including
        TLS encryption (HSTS), signed <code>HttpOnly</code> session cookies,
        server-side authorization and price calculation, CSP/security headers,
        PII redaction before external AI calls, and access controls. In the event
        of a personal data breach posing a risk to individuals&apos; rights and
        freedoms, we will notify the CPDP within 72 hours (Article 33 GDPR) and
        affected individuals without undue delay where high risk exists
        (Article 34 GDPR).
      </p>

      <h2>12. Contact</h2>
      <p>
        {OPERATOR_CONFIG.legalName} ({OPERATOR_CONFIG.tradingName})
        <br />
        {OPERATOR_CONFIG.postalAddress}
        <br />
        Email: {OPERATOR_CONFIG.privacyEmail}
        <br />
        Telephone: {OPERATOR_CONFIG.phone}
      </p>
    </>
  );
}

function CookiePolicyContent({ meta }) {
  return (
    <>
      <p>
        <strong>Version:</strong> {meta.version}
        <br />
        <strong>Last updated:</strong> {meta.lastUpdated}
      </p>

      <h2>1. About this policy</h2>
      <p>
        This Cookie Policy explains how {OPERATOR_CONFIG.tradingName} uses
        cookies and browser storage (<code>localStorage</code>) in accordance
        with the ePrivacy Directive (2002/58/EC Art. 5(3)), Bulgarian Electronic
        Communications Act, and GDPR.
      </p>

      <h2>2. First-party cookies and browser storage</h2>
      <div className="warda-legal-table-wrap">
        <table className="warda-legal-table">
          <thead>
            <tr>
              <th>Name / key</th>
              <th>Type</th>
              <th>Category</th>
              <th>Purpose</th>
              <th>Duration</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>alwarda_session</code>
              </td>
              <td>Cookie (HttpOnly, Secure, SameSite=Lax)</td>
              <td>Strictly necessary</td>
              <td>Authenticated user session and server-side authorization</td>
              <td>7 days</td>
            </tr>
            <tr>
              <td>
                <code>alwarda_cookie_consent</code>
              </td>
              <td><code>localStorage</code> (primary) &amp; Cookie fallback</td>
              <td>Strictly necessary</td>
              <td>
                Stores your cookie consent choices, Privacy Policy
                acknowledgment, policy versions, and timestamp so your decision
                persists across visits
              </td>
              <td>Until cleared or policy version changes (cookie fallback: 180 days)</td>
            </tr>
            <tr>
              <td>
                <code>alwarda_theme</code>
              </td>
              <td>Cookie / localStorage</td>
              <td>Strictly necessary (UI preference)</td>
              <td>Remembers selected display theme</td>
              <td>365 days</td>
            </tr>
            <tr>
              <td>
                <code>warda_currency</code>
              </td>
              <td>Cookie / localStorage</td>
              <td>Strictly necessary (UI preference)</td>
              <td>Remembers selected display currency</td>
              <td>365 days</td>
            </tr>
            <tr>
              <td>
                <code>warda_language</code> / <code>alwarda_cart</code>
              </td>
              <td>localStorage</td>
              <td>Strictly necessary (explicitly requested)</td>
              <td>Remembers interface language and shopping bag items</td>
              <td>Until cleared</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>3. Third-party technologies</h2>
      <div className="warda-legal-table-wrap">
        <table className="warda-legal-table">
          <thead>
            <tr>
              <th>Provider</th>
              <th>Category</th>
              <th>When loaded</th>
              <th>Purpose</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Cloudflare</td>
              <td>Strictly necessary (security)</td>
              <td>On request (edge)</td>
              <td>DDoS mitigation, bot protection, and TLS routing</td>
            </tr>
            <tr>
              <td>PayPal ({OPERATOR_CONFIG.paymentProviderName})</td>
              <td>Strictly necessary (checkout only)</td>
              <td>Only on Checkout page when PayPal is enabled</td>
              <td>Fraud prevention and secure PayPal payment processing</td>
            </tr>
            <tr>
              <td>Google Analytics 4 (<code>_ga</code>, <code>_ga_*</code>)</td>
              <td>Analytics (optional)</td>
              <td>
                <strong>Blocked by default.</strong> Loaded ONLY if configured
                AND you opt in to Analytics cookies.
              </td>
              <td>Aggregated traffic measurement (IP anonymised, no PII)</td>
            </tr>
            <tr>
              <td>Meta Pixel (<code>_fbp</code>)</td>
              <td>Marketing (optional)</td>
              <td>
                <strong>Blocked by default.</strong> Loaded ONLY if configured
                AND you opt in to Marketing cookies.
              </td>
              <td>Advertising measurement (no PII transmitted)</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>4. Managing and withdrawing consent</h2>
      <p>
        Non-essential analytics and marketing cookies are disabled by default
        and are never loaded until you grant explicit opt-in consent. Rejecting
        optional cookies is as easy as accepting them. You can change or
        withdraw your consent at any time via{" "}
        <button
          type="button"
          className="warda-legal-inline-link"
          onClick={openCookieSettings}
        >
          Cookie Settings
        </button>{" "}
        in the footer on every page. If our Cookie Policy version changes, you
        will be prompted to review your preferences again.
      </p>

      <h2>5. Browser controls</h2>
      <p>
        You can also view, block, or delete cookies in your browser settings
        (Chrome, Edge, Firefox, Safari). Blocking strictly necessary cookies may
        prevent login, shopping cart persistence, or checkout from functioning.
      </p>

      <h2>6. Contact</h2>
      <p>
        Questions about this Cookie Policy:{" "}
        <strong>{OPERATOR_CONFIG.privacyEmail}</strong>.
      </p>
    </>
  );
}

function ReturnsRefundsContent({ meta }) {
  return (
    <>
      <p>
        <strong>Version:</strong> {meta.version}
        <br />
        <strong>Last updated:</strong> {meta.lastUpdated}
      </p>

      <h2>1. Statutory 14-day right of withdrawal</h2>
      <p>
        Under EU Consumer Rights Directive 2011/83/EU and the Bulgarian Consumer
        Protection Act (ЗЗП), consumers purchasing online have the right to
        withdraw from the contract within <strong>14 calendar days</strong>{" "}
        without giving any reason, subject to the narrow statutory exception
        below.
      </p>
      <p>
        The 14-day period begins on the day you (or a third party indicated by
        you, other than the carrier) acquire physical possession of the goods
        (or the last item in a multi-item order).
      </p>
      <p>
        To exercise your right of withdrawal, send an unequivocal statement
        (for example, by email or using the optional Model Withdrawal Form
        below) to:
      </p>
      <div className="warda-legal-card">
        <p>
          <strong>Recipient:</strong> {OPERATOR_CONFIG.legalName} (
          {OPERATOR_CONFIG.tradingName})
          <br />
          <strong>Email:</strong> {OPERATOR_CONFIG.returnsEmail}
          <br />
          <strong>Postal address:</strong> {OPERATOR_CONFIG.postalAddress}
          <br />
          <strong>Telephone:</strong> {OPERATOR_CONFIG.phone}
        </p>
      </div>

      <h2>2. Returning goods &amp; return shipping costs</h2>
      <p>
        You must send back or hand over the goods without undue delay and no
        later than <strong>14 days</strong> from the day you notify us of your
        withdrawal.
      </p>
      <p>
        <strong>Direct cost of return:</strong> Unless the product is defective,
        damaged, or incorrect, the consumer bears the direct cost of returning
        the goods (Article 14(1) Directive 2011/83/EU). Because perfumes are
        fragile glass bottles containing alcohol, please pack returns securely
        and use a carrier that lawfully accepts fragrance parcels.
      </p>
      <p>
        You are only liable for any diminished value of the goods resulting from
        handling other than what is necessary to establish the nature,
        characteristics, and functioning of the goods.
      </p>

      <h2>3. Sealed cosmetics and hygiene exception (Article 16(e))</h2>
      <p>
        Perfumes are <strong>not</strong> categorically non-returnable. Under
        Article 16(e) of Directive 2011/83/EU and Article 57(5) of the Bulgarian
        Consumer Protection Act, the right of withdrawal is excluded{" "}
        <strong>only</strong> for sealed goods which are not suitable for return
        for reasons of health protection or hygiene{" "}
        <strong>and which were unsealed after delivery</strong>.
      </p>
      <ul>
        <li>
          Unopened, factory-sealed perfumes remain eligible for 14-day
          withdrawal.
        </li>
        <li>
          Where a factory hygiene/integrity seal on a cosmetic product has been
          broken or the fragrance atomiser has been unsealed/used after delivery
          such that the product cannot be hygienically resold, the statutory
          exception may apply.
        </li>
        <li>
          This exception <strong>never</strong> affects your rights regarding
          defective, damaged, leaked, incorrect, or non-conforming products.
        </li>
      </ul>

      <h2>4. Refunds</h2>
      <p>
        For valid withdrawals, we reimburse all payments received from you,
        including the cost of standard outbound delivery (excluding extra costs
        if you chose a non-standard delivery method), without undue delay and no
        later than <strong>14 days</strong> from the day we are informed of your
        withdrawal.
      </p>
      <p>
        We may withhold reimbursement until we have received the goods back or
        you have supplied evidence of having sent them back, whichever is
        earliest. Refunds are issued via the same payment method used for the
        original transaction (PayPal) with no refund fees charged to you.
      </p>

      <h2>5. Defective, damaged, or incorrect products &amp; 2-year guarantee</h2>
      <p>
        Consumers benefit from the mandatory <strong>2-year statutory legal
        guarantee of conformity</strong> under Directive (EU) 2019/771 and
        Bulgarian law. If you receive a damaged, leaked, defective, or incorrect
        item, contact <strong>{OPERATOR_CONFIG.returnsEmail}</strong> with your
        order number, a brief description, and photos where available. We will
        provide the statutory remedies (repair, replacement, price reduction, or
        full refund) at no cost to you.
      </p>

      <ModelWithdrawalFormBlock />
    </>
  );
}

function ShippingContent({ meta }) {
  return (
    <>
      <p>
        <strong>Version:</strong> {meta.version}
        <br />
        <strong>Last updated:</strong> {meta.lastUpdated}
      </p>

      <div className="warda-legal-card" role="note">
        <p>
          <strong>Shipping Contract Notice:</strong>{" "}
          {OPERATOR_CONFIG.shippingContractStatus}
        </p>
      </div>

      <h2>1. Target delivery destinations</h2>
      <p>
        Al-Warda&apos;s initial sales and delivery destinations are:
      </p>
      <ul>
        <li>
          <strong>Bulgaria (BG)</strong>
        </li>
        <li>
          <strong>Romania (RO)</strong>
        </li>
        <li>
          <strong>Greece (GR)</strong>
        </li>
      </ul>
      <p>
        Delivery to other countries (including Hungary) is currently{" "}
        <strong>disabled</strong> until applicable shipping, tax, and regulatory
        requirements are verified and explicitly enabled.
      </p>

      <h2>2. Courier partners &amp; fragrance transport compliance</h2>
      <p>
        Alcohol-based perfumes are classified as flammable liquids (UN 1266,
        Class 3) under road and air transport regulations (ADR / IATA). We are
        currently finalizing written B2B courier agreements (evaluating{" "}
        <strong>Econt</strong> and <strong>Speedy</strong> for road transport
        under Limited Quantity conditions where permitted).
      </p>
      <p>
        Specific courier services, delivery charges, and realistic transit
        estimates will be published here and at checkout only after written
        carrier approval and tariff confirmation. We do not advertise invented
        delivery dates or unverified rates.
      </p>

      <h2>3. Delivery costs &amp; order processing</h2>
      <p>
        When commercial shipping is enabled, exact delivery charges will be
        shown transparently at checkout before you confirm your order. No
        undisclosed shipping fee will ever be added after order submission.
      </p>
      <p>
        Orders are processed only after verified payment capture. If a delay
        occurs, we will notify you promptly and inform you of your statutory
        cancellation and refund rights.
      </p>

      <h2>4. Damaged parcels</h2>
      <p>
        If a parcel arrives visibly damaged or leaking, please document the
        condition with photos and contact us at{" "}
        <strong>{OPERATOR_CONFIG.contactEmail}</strong>. Risk of loss or damage
        in transit remains with the seller until you acquire physical possession
        of the goods, in accordance with EU and Bulgarian consumer law.
      </p>

      <h2>5. Contact</h2>
      <p>
        Email: {OPERATOR_CONFIG.contactEmail}
        <br />
        Telephone: {OPERATOR_CONFIG.phone}
      </p>
    </>
  );
}

function LegalInformationContent({ meta }) {
  return (
    <>
      <p>
        <strong>Version:</strong> {meta.version}
        <br />
        <strong>Last updated:</strong> {meta.lastUpdated}
      </p>

      <h2>1. Website operator</h2>
      <p>
        In accordance with the E-Commerce Directive (2000/31/EC) and the
        Bulgarian Electronic Commerce Act (ЗЕТ), this website (
        {OPERATOR_CONFIG.tradingName}) is operated by:
      </p>
      <div className="warda-legal-card">
        <ul>
          <li>
            <strong>Full legal name / operator:</strong>{" "}
            {OPERATOR_CONFIG.legalName}
          </li>
          <li>
            <strong>Legal status:</strong> {OPERATOR_CONFIG.legalForm}
          </li>
          <li>
            <strong>Address:</strong> {OPERATOR_CONFIG.postalAddress}
          </li>
          <li>
            <strong>Email address:</strong> {OPERATOR_CONFIG.contactEmail}
          </li>
          <li>
            <strong>Telephone:</strong> {OPERATOR_CONFIG.phone}
          </li>
        </ul>
      </div>
      <p>{OPERATOR_CONFIG.postalAddressNote}</p>

      <h2>2. Commercial registration &amp; NRA e-shop status</h2>
      <ul>
        <li>
          <strong>Commercial Register:</strong>{" "}
          {OPERATOR_CONFIG.commercialRegister}
        </li>
        <li>
          <strong>Registration number (EIK / BULSTAT):</strong>{" "}
          {OPERATOR_CONFIG.registrationNumber}
        </li>
        <li>
          <strong>NRA e-shop registration (Ordinance N-18):</strong>{" "}
          {OPERATOR_CONFIG.nraEshopRegistration}
        </li>
      </ul>

      <h2>3. VAT information</h2>
      <ul>
        <li>
          <strong>VAT identification number:</strong>{" "}
          {OPERATOR_CONFIG.vatNumber}
        </li>
      </ul>
      <p>
        Official Bulgarian company registration (EIK), VAT identification
        number (once registered), and NRA e-shop registration status will be
        updated on this page prior to accepting live public commercial orders.
      </p>

      <h2>4. Supervisory authorities</h2>
      <ul>
        <li>
          <strong>Consumer protection:</strong> Commission for Consumer
          Protection (КЗП / KZP) —{" "}
          <a href="https://kzp.bg/" target="_blank" rel="noopener noreferrer">
            https://kzp.bg/
          </a>
        </li>
        <li>
          <strong>Data protection:</strong> Commission for Personal Data
          Protection (КЗЛД / CPDP) —{" "}
          <a href="https://cpdp.bg/" target="_blank" rel="noopener noreferrer">
            https://cpdp.bg/
          </a>
        </li>
      </ul>

      <h2>5. Related legal documents</h2>
      <ul>
        <li>
          <Link to="/terms">Terms and Conditions</Link>
        </li>
        <li>
          <Link to="/privacy-policy">Privacy Policy</Link>
        </li>
        <li>
          <Link to="/cookie-policy">Cookie Policy</Link>
        </li>
        <li>
          <Link to="/returns-refunds">Returns and Refunds</Link>
        </li>
        <li>
          <Link to="/shipping">Shipping and Delivery</Link>
        </li>
        <li>
          <Link to="/contact">Contact</Link>
        </li>
      </ul>
    </>
  );
}

function ContactLegalContent({ meta }) {
  return (
    <>
      <p>
        <strong>Version:</strong> {meta.version}
        <br />
        <strong>Last updated:</strong> {meta.lastUpdated}
      </p>

      <h2>Customer Support &amp; Inquiries</h2>
      <p>
        For questions about products, orders, payments, delivery, returns,
        complaints, or privacy requests, contact us using the confirmed details
        below:
      </p>
      <div className="warda-legal-card">
        <p>
          <strong>Operator:</strong> {OPERATOR_CONFIG.legalName} (
          {OPERATOR_CONFIG.tradingName})
          <br />
          <strong>Email:</strong> {OPERATOR_CONFIG.contactEmail}
          <br />
          <strong>Telephone:</strong> {OPERATOR_CONFIG.phone}
          <br />
          <strong>Postal address:</strong> {OPERATOR_CONFIG.postalAddress}
          <br />
          <strong>Support availability:</strong> {OPERATOR_CONFIG.workingHours}
        </p>
      </div>
      <p>
        We aim to respond to customer inquiries promptly and handle statutory
        GDPR and consumer requests within applicable legal timeframes.
      </p>
    </>
  );
}

const CONTENT_MAP = {
  terms: TermsContent,
  "privacy-policy": PrivacyPolicyContent,
  "cookie-policy": CookiePolicyContent,
  "returns-refunds": ReturnsRefundsContent,
  shipping: ShippingContent,
  "legal-information": LegalInformationContent,
  contact: ContactLegalContent,
};

export default function LegalPage({ slug }) {
  const meta =
    LEGAL_PAGE_REGISTRY.find((p) => p.slug === slug) || LEGAL_PAGE_REGISTRY[0];
  const ContentComponent = CONTENT_MAP[meta.slug] || TermsContent;

  return (
    <div className="warda-legal-page container">
      <div className="warda-legal-layout">
        <aside className="warda-legal-sidebar">
          <LegalNavSidebar currentSlug={meta.slug} />
        </aside>

        <article className="warda-legal-article">
          <h1 className="warda-legal-title">{meta.title}</h1>
          <DraftStatusBanner meta={meta} />
          <div className="warda-legal-body">
            <ContentComponent meta={meta} />
          </div>
        </article>
      </div>
    </div>
  );
}
