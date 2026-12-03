import { useState } from "react";
import { Link } from "react-router";
import {
  LEGAL_PAGE_REGISTRY,
  MODEL_WITHDRAWAL_FORM_TEXT,
} from "../../data/legalPagesData";
import { OPERATOR_CONFIG } from "../../data/operatorConfig";
import { openCookieSettings } from "../../utils/cookieConsent";
import "./LegalPage.css";

function DraftStatusBanner({ meta }) {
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
        Draft document — awaiting confirmed seller business details and legal
        review before final publication. Bracketed fields (such as{" "}
        <code>[FULL LEGAL NAME]</code>) are unresolved placeholders and are not
        verified information.
      </p>
    </div>
  );
}

function LegalNavSidebar({ currentSlug }) {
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
          {page.title}
        </Link>
      ))}
      <button
        type="button"
        className="warda-legal-nav__btn"
        onClick={openCookieSettings}
      >
        Cookie Settings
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

  const buildFilledText = () =>
    `Model Withdrawal Form

To: [FULL LEGAL SELLER NAME]
Address: [SELLER POSTAL ADDRESS]
Email: alwardaperf@gmail.com

I hereby give notice that I withdraw from my contract of sale of the following goods:

- Product name: ${formState.productName}
- Order number: ${formState.orderNumber}
- Date of order: ${formState.orderDate}
- Date of receipt: ${formState.receiptDate}
- Consumer name: ${formState.consumerName}
- Consumer address: ${formState.consumerAddress}
- Consumer email: ${formState.consumerEmail}

Signature (only if this form is submitted on paper):

Date: ${formState.date}

This form is optional. Customers may exercise their right of withdrawal through another unequivocal statement.`;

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
    setGeneratedText(buildFilledText());
  };

  return (
    <section className="warda-withdrawal-section" id="model-withdrawal-form">
      <h2>Model Withdrawal Form</h2>

      <div className="warda-legal-card">
        <p>
          <strong>To:</strong> [FULL LEGAL SELLER NAME]
          <br />
          <strong>Address:</strong> [SELLER POSTAL ADDRESS]
          <br />
          <strong>Email:</strong> alwardaperf@gmail.com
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

function TermsContent() {
  return (
    <>
      <div className="warda-legal-card" role="note">
        <p>
          <strong>Pre-Launch &amp; Testing Notice:</strong> Al-Warda is
          currently in its pre-launch and demand-measurement stage. The business
          entity has <strong>not yet been registered</strong>, and{" "}
          <strong>
            no commercial orders, contracts of sale, or payments are currently
            being accepted
          </strong>{" "}
          through this website. Submitting a pre-launch notification email is
          not a purchase or order. The commercial terms below are draft terms
          prepared for review prior to future commercial launch.
        </p>
      </div>

      <p>
        <strong>Version:</strong> 1.0
        <br />
        <strong>Last updated:</strong> [DATE]
      </p>

      <h2>1. About these Terms</h2>
      <p>
        These Terms and Conditions govern the use of the Al-Warda website and
        the purchase of products through our online store.
      </p>
      <p>The website is operated by:</p>
      <div className="warda-legal-card">
        <p>
          <strong>Seller:</strong> [FULL LEGAL NAME]
          <br />
          <strong>Legal form:</strong> [LEGAL FORM]
          <br />
          <strong>Company registration number (EIK):</strong> [EIK, IF
          APPLICABLE]
          <br />
          <strong>VAT number:</strong> [VAT NUMBER, IF APPLICABLE]
          <br />
          <strong>Registered address:</strong> [REGISTERED ADDRESS]
          <br />
          <strong>Email:</strong> alwardaperf@gmail.com
          <br />
          <strong>Telephone:</strong> [PHONE NUMBER, IF APPLICABLE]
        </p>
      </div>
      <p>
        In these Terms, “Al-Warda”, “we”, “us” and “our” refer to the seller
        identified above.
      </p>
      <p>
        By using the website, you agree to comply with these Terms. A purchase
        contract is concluded in accordance with the ordering and confirmation
        process described below.
      </p>

      <h2>2. Products</h2>
      <p>Al-Warda offers perfumes and other cosmetic products.</p>
      <p>
        We make reasonable efforts to ensure that product descriptions,
        photographs, prices and availability information are accurate.
      </p>
      <p>
        Product photographs are provided for identification and presentation
        purposes. Minor differences in packaging, printing, colour or
        presentation may occur due to manufacturer updates or screen settings,
        provided that the product supplied remains the product ordered and
        complies with applicable law.
      </p>
      <p>
        We do not knowingly offer counterfeit products. Product authenticity and
        supply-chain documentation must be supported by our suppliers and
        purchase records.
      </p>
      <p>Product availability is subject to stock confirmation.</p>

      <h2>3. Prices and additional costs</h2>
      <p>
        All prices displayed on the website are expressed in the currency
        indicated at checkout.
      </p>
      <p>
        The applicable tax treatment depends on the seller&apos;s VAT status and
        the rules applicable to the transaction.
      </p>
      <p>
        Any delivery charges and other additional costs will be displayed before
        the customer submits the order.
      </p>
      <p>
        The customer must be able to review the final total before placing an
        order.
      </p>
      <p>
        We reserve the right to correct obvious technical or pricing errors
        before an order is accepted. If an order is affected by an obvious
        error, we will inform the customer and provide the legally applicable
        options.
      </p>

      <h2>4. Placing an order</h2>
      <p>
        To place an order, the customer selects products, adds them to the
        shopping cart and completes the checkout process.
      </p>
      <p>Before submitting an order, the customer can review:</p>
      <ul>
        <li>The selected products.</li>
        <li>Product quantities.</li>
        <li>Prices.</li>
        <li>Delivery information.</li>
        <li>Payment method.</li>
        <li>Delivery charges.</li>
        <li>The total amount payable.</li>
      </ul>
      <p>
        The customer is responsible for providing accurate contact and delivery
        information.
      </p>
      <p>
        An order confirmation message acknowledging receipt of the order does
        not necessarily mean that payment has been received.
      </p>
      <p>
        The purchase contract is concluded when the seller accepts the order and
        sends an order acceptance confirmation, subject to applicable law.
      </p>
      <p>
        The website must clearly identify the final order-submission action as
        an action that creates an obligation to pay.
      </p>

      <h2>5. Payment</h2>
      <p>
        The payment methods actually available for an order are displayed at
        checkout.
      </p>
      <p>Depending on availability, these may include:</p>
      <ul>
        <li>Online card payment.</li>
        <li>Cash on delivery.</li>
      </ul>
      <p>
        Online payments are processed through the payment provider identified
        during checkout.
      </p>
      <p>
        Al-Warda does not store full payment card details unless a legally
        compliant payment arrangement explicitly provides for such processing.
      </p>
      <p>
        An order paid by cash on delivery is not considered paid until the
        payment has actually been received.
      </p>
      <p>
        If an online payment fails, is cancelled or remains unconfirmed, the
        order must not be represented as successfully paid.
      </p>

      <h2>6. Delivery</h2>
      <p>
        Available delivery methods, estimated delivery periods and charges are
        displayed during checkout or in the{" "}
        <Link to="/shipping">Shipping Policy</Link>.
      </p>
      <p>
        Delivery estimates are indicative unless a specific delivery date has
        been expressly agreed.
      </p>
      <p>
        The customer must provide a complete and accurate delivery address.
      </p>
      <p>
        Risk of loss or damage passes to the customer in accordance with
        applicable consumer-protection law. Where the seller arranges delivery,
        risk generally remains with the seller until the customer or a person
        designated by the customer acquires physical possession of the goods,
        subject to applicable legal exceptions.
      </p>

      <h2>7. Right of withdrawal</h2>
      <p>
        Consumers purchasing online generally have the right to withdraw from
        the contract within 14 days without giving a reason, subject to
        statutory exceptions.
      </p>
      <p>
        For goods, the withdrawal period generally begins on the day the
        consumer or a third party indicated by the consumer, other than the
        carrier, acquires physical possession of the goods.
      </p>
      <p>
        The detailed procedure and applicable exceptions are described in the{" "}
        <Link to="/returns-refunds">Returns and Refunds Policy</Link>.
      </p>
      <p>Nothing in these Terms removes mandatory consumer rights.</p>

      <h2>8. Legal guarantee and defective products</h2>
      <p>
        Consumers benefit from the mandatory legal remedies and conformity
        rights provided by applicable consumer-protection law.
      </p>
      <p>
        Where applicable, the seller is responsible for a lack of conformity
        that becomes apparent within the statutory period.
      </p>
      <p>Nothing in these Terms limits or excludes mandatory statutory rights.</p>

      <h2>9. Product authenticity and compliance</h2>
      <p>
        Products offered by Al-Warda must comply with applicable EU cosmetics
        legislation.
      </p>
      <p>
        Product information, labelling and safety information are provided as
        required by the applicable rules.
      </p>
      <p>
        Customers should follow the product manufacturer&apos;s instructions and
        warnings.
      </p>
      <p>
        Do not use a product if its packaging is damaged in a way that raises
        safety concerns or if there is reason to believe that the product has
        been tampered with.
      </p>

      <h2>10. Website use</h2>
      <p>Customers must not:</p>
      <ul>
        <li>Use the website for unlawful purposes.</li>
        <li>
          Attempt to gain unauthorized access to accounts, databases or
          administrative systems.
        </li>
        <li>Interfere with website security.</li>
        <li>Introduce malicious code.</li>
        <li>Submit fraudulent orders.</li>
        <li>Misuse website functionality.</li>
      </ul>
      <p>
        We may restrict access where necessary to protect the website, customers
        or our legitimate interests, subject to applicable law.
      </p>

      <h2>11. Intellectual property</h2>
      <p>
        Website content, branding, design elements, text, photographs and other
        materials are protected by applicable intellectual-property laws unless
        otherwise stated.
      </p>
      <p>
        No material may be copied, redistributed or commercially reused without
        appropriate authorization.
      </p>
      <p>
        Third-party trademarks and product names remain the property of their
        respective owners.
      </p>

      <h2>12. Complaints and customer support</h2>
      <p>
        Customers may contact us using the details shown on the{" "}
        <Link to="/contact">Contact page</Link>.
      </p>
      <p>
        We will review complaints and respond within the applicable legal
        timeframe.
      </p>
      <p>
        Mandatory consumer rights and available dispute-resolution procedures
        remain unaffected.
      </p>

      <h2>13. Applicable law</h2>
      <p>
        These Terms are governed by the laws applicable to the seller and the
        transaction, without depriving consumers of mandatory protections
        granted by the law of their country of habitual residence where such
        protections apply.
      </p>

      <h2>14. Changes to these Terms</h2>
      <p>We may update these Terms when necessary.</p>
      <p>
        The version applicable to an order is the version that was made
        available to the customer at the relevant time, subject to mandatory
        law.
      </p>

      <h2>15. Contact</h2>
      <p>For questions about these Terms, contact:</p>
      <p>
        alwardaperf@gmail.com
        <br />
        [POSTAL ADDRESS]
      </p>
    </>
  );
}

function PrivacyPolicyContent() {
  return (
    <>
      <p>
        <strong>Last updated:</strong> 3 December 2026
      </p>

      <div className="warda-legal-card" role="note">
        <p>
          <strong>Current Operational Stage (Pre-Launch / Testing):</strong>{" "}
          Al-Warda is currently in a pre-launch and demand-measurement stage
          prior to company registration.{" "}
          <strong>No commercial orders or payments are currently accepted.</strong>{" "}
          During this pre-launch stage, personal data is processed only for
          essential website operation, voluntary pre-launch launch-notification
          requests, direct enquiries, and — only where you grant explicit opt-in
          consent — optional analytics or marketing technologies. Sections
          describing orders, delivery, and accounting records apply only once
          commercial operations officially commence after company registration.
        </p>
      </div>

      <h2>1. Data controller</h2>
      <p>
        The controller responsible for personal data processed through the
        Al-Warda website is:
      </p>
      <div className="warda-legal-card">
        <ul>
          <li>
            <strong>Legal name:</strong> {OPERATOR_CONFIG.legalName}
          </li>
          <li>
            <strong>Legal form:</strong> {OPERATOR_CONFIG.legalForm}
          </li>
          <li>
            <strong>Registered/business address:</strong>{" "}
            {OPERATOR_CONFIG.postalAddress}
          </li>
          <li>
            <strong>Email:</strong> {OPERATOR_CONFIG.contactEmail}
          </li>
          <li>
            <strong>Registration number:</strong>{" "}
            {OPERATOR_CONFIG.registrationNumber}
          </li>
        </ul>
      </div>
      <p>
        For privacy-related questions or requests, contact us at{" "}
        {OPERATOR_CONFIG.privacyEmail}.
      </p>
      <p>
        <strong>Data Protection Officer:</strong> {OPERATOR_CONFIG.dpoDetails}
      </p>

      <h2>2. Personal data we process</h2>
      <p>Depending on how you use the website, we may process:</p>
      <ul>
        <li>
          <strong>Account information:</strong> [IDENTIFY THE ACTUAL FIELDS,
          e.g. name and email address].
        </li>
        <li>
          <strong>Order information:</strong> [ACTUAL ORDER, DELIVERY AND
          CONTACT FIELDS].
        </li>
        <li>
          <strong>Payment information:</strong> [EXPLAIN WHETHER PAYMENT DETAILS
          ARE PROCESSED BY A PAYMENT PROVIDER AND WHETHER THE WEBSITE RECEIVES
          ANY PAYMENT DATA].
        </li>
        <li>
          <strong>Customer communications:</strong> information you send through
          [ACTUAL CONTACT CHANNELS].
        </li>
        <li>
          <strong>Technical information:</strong> [ACTUAL SERVER LOGS, IP
          ADDRESSES, DEVICE/BROWSER DATA, SECURITY EVENTS].
        </li>
        <li>
          <strong>Preferences:</strong> [ACTUAL COOKIE, LOCAL STORAGE OR OTHER
          PREFERENCE DATA].
        </li>
      </ul>
      <p>
        We do not intentionally request personal data that is unnecessary for
        the relevant service.
      </p>

      <h2>3. Purposes and legal bases</h2>
      <p>
        We process personal data only where a legal basis under Article 6 GDPR
        applies.
      </p>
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
              <td>[ACTUAL ACCOUNT FIELDS]</td>
              <td>
                Performance of a contract or steps requested before entering
                into a contract — Article 6(1)(b) GDPR
              </td>
            </tr>
            <tr>
              <td>Processing orders, delivery and customer requests</td>
              <td>[ACTUAL ORDER AND CONTACT FIELDS]</td>
              <td>Performance of a contract — Article 6(1)(b) GDPR</td>
            </tr>
            <tr>
              <td>Accounting, tax and other legally required records</td>
              <td>[ACTUAL REQUIRED RECORDS]</td>
              <td>Compliance with a legal obligation — Article 6(1)(c) GDPR</td>
            </tr>
            <tr>
              <td>Website security, fraud prevention and troubleshooting</td>
              <td>[ACTUAL TECHNICAL DATA]</td>
              <td>Legitimate interests — Article 6(1)(f) GDPR, where applicable</td>
            </tr>
            <tr>
              <td>Responding to enquiries</td>
              <td>[ACTUAL COMMUNICATION DATA]</td>
              <td>
                Steps taken at your request before a contract, performance of a
                contract, or legitimate interests, depending on the enquiry
              </td>
            </tr>
            <tr>
              <td>Optional analytics, advertising or marketing</td>
              <td>[ONLY IF ACTUALLY USED]</td>
              <td>Consent — Article 6(1)(a) GDPR, where required</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Where we rely on legitimate interests, those interests are: [DESCRIBE
        THE SPECIFIC INTERESTS, e.g. protecting the website against abuse]. You
        may object as explained below.
      </p>
      <p>
        We will not use personal data for a materially different purpose without
        providing the information required by data protection law.
      </p>

      <h2>4. Recipients and service providers</h2>
      <p>
        We may disclose personal data only where necessary and lawful, including
        to the following technical service providers integrated in the current
        application:
      </p>
      <ul>
        <li>
          <strong>Website hosting, edge proxy &amp; KV storage:</strong>{" "}
          Cloudflare (serves the website, API edge routing, session revocation,
          and pre-launch notification storage).
        </li>
        <li>
          <strong>Database &amp; backend infrastructure:</strong> Nhost
          (PostgreSQL / Hasura in <code>eu-central-1</code>).
        </li>
        <li>
          <strong>Transactional email delivery:</strong> Resend (for support and
          GDPR request correspondence, where configured).
        </li>
        <li>
          <strong>Optional AI fragrance assistant:</strong> Google Gemini API
          (receives only PII-redacted fragrance queries when enabled; can be
          disabled via <code>DISABLE_EXTERNAL_AI</code>).
        </li>
        <li>
          <strong>Payment &amp; delivery providers:</strong> Not active during
          the pre-launch stage (no commercial orders or payments are accepted).
        </li>
        <li>
          <strong>Professional advisers and public authorities:</strong> where
          necessary to comply with law or establish, exercise or defend legal
          claims.
        </li>
      </ul>
      <p>We do not sell personal data.</p>

      <h2>5. International transfers</h2>
      <p>
        Where a provider processes personal data outside the European Economic
        Area (EEA), we will use a lawful transfer mechanism where required, such
        as an applicable European Commission adequacy decision or appropriate
        safeguards under GDPR Articles 46–49.
      </p>
      <p>
        Relevant countries, providers and safeguards: [LIST ACTUAL TRANSFERS AND
        SAFEGUARDS, OR STATE THAT NO SUCH TRANSFERS ARE MADE AFTER VERIFYING
        THIS].
      </p>

      <h2>6. How long we keep personal data</h2>
      <p>
        We retain personal data only for as long as necessary for the purpose
        for which it was collected, subject to statutory retention requirements.
      </p>
      <div className="warda-legal-table-wrap">
        <table className="warda-legal-table">
          <thead>
            <tr>
              <th>Data category</th>
              <th>Retention period or criteria</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Pre-launch notification email &amp; campaign UTM attribution</td>
              <td>
                Your email address and associated pre-launch registration data
                will be automatically deleted 30 days after submission, unless
                you unsubscribe earlier.
              </td>
            </tr>
            <tr>
              <td>Customer account data</td>
              <td>
                [AWAITING LEGAL REVIEW — e.g. until account deletion, subject to
                legal claims]
              </td>
            </tr>
            <tr>
              <td>Order and accounting records (future commercial stage only)</td>
              <td>[AWAITING ACCOUNTANT CONFIRMATION UNDER BULGARIAN LAW]</td>
            </tr>
            <tr>
              <td>Customer support messages</td>
              <td>[AWAITING LEGAL REVIEW]</td>
            </tr>
            <tr>
              <td>Security and server logs</td>
              <td>[AWAITING CLOUDFLARE LOG RETENTION CONFIRMATION]</td>
            </tr>
            <tr>
              <td>Cookie consent preferences</td>
              <td>Stored in your browser until you change or clear them.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        When data is no longer needed, it will be deleted or anonymised unless
        retention is required by law.
      </p>

      <h2>7. Your rights</h2>
      <p>
        Subject to the conditions and exceptions in the GDPR, you may have the
        right to:
      </p>
      <ul>
        <li>
          <strong>Access (Article 15):</strong> obtain confirmation whether we
          process your personal data and receive a copy.
        </li>
        <li>
          <strong>Rectification (Article 16):</strong> correct inaccurate or
          incomplete data.
        </li>
        <li>
          <strong>Erasure (Article 17):</strong> request deletion of personal
          data where the legal conditions are met.
        </li>
        <li>
          <strong>Restriction (Article 18):</strong> request that we limit
          processing in certain circumstances.
        </li>
        <li>
          <strong>Data portability (Article 20):</strong> receive certain data
          you provided in a structured, commonly used and machine-readable
          format and, where technically feasible, have it transmitted to another
          controller.
        </li>
        <li>
          <strong>Object (Article 21):</strong> object to processing based on
          legitimate interests. You have an absolute right to object to direct
          marketing processing.
        </li>
      </ul>
      <p>
        To exercise a right, contact alwardaperf@gmail.com. We may need to
        verify your identity before responding. We will respond within the
        period required by the GDPR.
      </p>

      <h2>8. Withdrawal of consent</h2>
      <p>
        Where processing is based on your consent, you may withdraw it at any
        time. Withdrawal does not affect the lawfulness of processing carried
        out before withdrawal.
      </p>
      <p>
        To withdraw consent, use{" "}
        <button
          type="button"
          className="warda-legal-inline-link"
          onClick={openCookieSettings}
        >
          Cookie Settings
        </button>{" "}
        or contact alwardaperf@gmail.com.
      </p>

      <h2>9. Right to lodge a complaint</h2>
      <p>
        You have the right to lodge a complaint with a competent data protection
        supervisory authority, in particular the authority in the EU Member
        State of your habitual residence, place of work, or place of the alleged
        infringement.
      </p>
      <p>
        If the controller is established in Bulgaria, the supervisory authority
        is:
      </p>
      <div className="warda-legal-card">
        <p>
          <strong>Commission for Personal Data Protection (CPDP / КЗЛД)</strong>
          <br />
          Website:{" "}
          <a
            href="https://cpdp.bg/"
            target="_blank"
            rel="noopener noreferrer"
          >
            https://cpdp.bg/
          </a>
          <br />
          Address and current contact details: see the authority&apos;s official
          website.
        </p>
      </div>
      <p>
        You may also contact us first, although this does not limit your right
        to complain to a supervisory authority.
      </p>

      <h2>10. Whether providing data is required (GDPR Article 13(2)(e))</h2>
      <p>
        Whether the provision of personal data is a statutory or contractual
        requirement, or a requirement necessary to enter into a contract,
        depends on the feature you use:
      </p>
      <ul>
        <li>
          <strong>Pre-launch notification &amp; enquiries:</strong> providing
          your email address is voluntary, but required if you want us to send a
          one-time launch notification or reply to your enquiry. If you do not
          provide it, we cannot send the notification or respond.
        </li>
        <li>
          <strong>Future commercial orders (once launched):</strong> providing
          name, contact, and delivery details will be a contractual and
          statutory (tax/accounting) requirement. Failure to provide required
          fields means we cannot complete the order or arrange delivery.
        </li>
        <li>
          <strong>Optional cookies, analytics, and marketing:</strong> entirely
          voluntary. Refusing consent has no negative consequence on browsing
          the website.
        </li>
      </ul>

      <h2>11. Automated decision-making and profiling</h2>
      <p>
        During the current pre-launch stage, we do not make decisions based
        solely on automated processing, including profiling, that produce legal
        effects concerning you or similarly significantly affect you within the
        meaning of Article 22 GDPR. If such processing is ever introduced in the
        future, we will update this policy before activation with the
        information required by Article 13(2)(f) GDPR.
      </p>

      <h2>12. Security</h2>
      <p>
        We use appropriate technical and organisational measures designed to
        protect personal data against unauthorised access, alteration,
        disclosure, loss or destruction. No method of internet transmission or
        storage can be guaranteed to be completely secure.
      </p>

      <h2>13. Changes to this policy</h2>
      <p>
        We may update this Privacy Policy when our processing activities or
        legal requirements change. The latest version and its update date will
        be published on this page.
      </p>

      <h2>14. Contact</h2>
      <p>For questions or requests concerning this Privacy Policy, contact:</p>
      <p>
        [LEGAL NAME]
        <br />
        [POSTAL ADDRESS]
        <br />
        alwardaperf@gmail.com
      </p>
    </>
  );
}

function CookiePolicyContent() {
  return (
    <>
      <p>
        <strong>Last updated:</strong> 3 December 2026
      </p>

      <h2>1. About this policy</h2>
      <p>
        This Cookie Policy explains how the Al-Warda website uses cookies and
        similar technologies, including local storage and session storage.
      </p>
      <p>
        A cookie is a small text file stored on your device. Similar
        technologies may store information in your browser or access information
        already stored there.
      </p>

      <h2>2. Technologies used on this website</h2>
      <p>
        The website&apos;s storage technologies must be reviewed periodically.
        The following entries have been identified during a preliminary
        source-code review and must be verified against the live website before
        this table is treated as complete.
      </p>
      <div className="warda-legal-table-wrap">
        <table className="warda-legal-table">
          <thead>
            <tr>
              <th>Name/key</th>
              <th>Storage type</th>
              <th>Provider</th>
              <th>Purpose</th>
              <th>Duration</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>alwarda_session</code></td>
              <td>Cookie (HttpOnly, Secure, SameSite=Lax)</td>
              <td>First-party Al-Warda website</td>
              <td>Account authentication and signed user session</td>
              <td>7 days</td>
            </tr>
            <tr>
              <td><code>alwarda_theme</code></td>
              <td>Cookie</td>
              <td>First-party Al-Warda website</td>
              <td>Remembering the user&apos;s display theme</td>
              <td>365 days</td>
            </tr>
            <tr>
              <td><code>warda_currency</code></td>
              <td>Cookie</td>
              <td>First-party Al-Warda website</td>
              <td>Remembering the selected currency</td>
              <td>365 days</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        This table is not a guarantee that these are the only technologies used.
        The website must be tested in a clean browser session and its cookies,
        local storage and session storage inspected.
      </p>

      <h2>3. Categories and consent</h2>
      <p>
        Technologies that are strictly necessary to provide a service explicitly
        requested by the visitor may be used without consent where the legal
        exception applies.
      </p>
      <p>
        Technologies used for analytics, advertising, behavioural tracking or
        other non-essential purposes must not be activated before valid consent
        where consent is required.
      </p>
      <p>
        At the time of the latest website scan, no trackers were detected. This
        does not replace a technical audit of the live website.
      </p>

      <h2>4. Managing and withdrawing consent</h2>
      <p>
        You can change or withdraw your consent at any time by selecting{" "}
        <button
          type="button"
          className="warda-legal-inline-link"
          onClick={openCookieSettings}
        >
          Cookie Settings
        </button>
        , available in the footer on every page.
      </p>
      <p>
        Withdrawing consent must be as easy as giving it. It will not affect
        processing that took place lawfully before withdrawal.
      </p>

      <h2>5. How to block or delete cookies in your browser</h2>
      <p>
        You can usually view, block or delete cookies through your
        browser&apos;s privacy or security settings. The exact steps depend on
        your browser version.
      </p>
      <ul>
        <li>
          <strong>Google Chrome:</strong> Settings → Privacy and security →
          Third-party cookies or Site settings → See all site data and
          permissions.
        </li>
        <li>
          <strong>Microsoft Edge:</strong> Settings → Cookies and site
          permissions → Manage and delete cookies and site data.
        </li>
        <li>
          <strong>Mozilla Firefox:</strong> Settings → Privacy &amp; Security →
          Cookies and Site Data.
        </li>
        <li>
          <strong>Safari on macOS:</strong> Safari → Settings → Privacy → Manage
          Website Data.
        </li>
        <li>
          <strong>Safari on iPhone/iPad:</strong> Settings → Apps → Safari →
          Advanced → Website Data.
        </li>
      </ul>
      <p>
        Blocking all cookies or clearing website storage may affect account
        login, saved preferences, shopping-basket functionality or other website
        features.
      </p>
      <p>
        Browser controls do not necessarily withdraw consent recorded separately
        by a website. Where a consent mechanism is provided, use the
        website&apos;s own settings as well.
      </p>

      <h2>6. Third-party technologies</h2>
      <p>
        [LIST EACH VERIFIED THIRD-PARTY COOKIE OR SIMILAR TECHNOLOGY, ITS
        PROVIDER, PURPOSE AND DURATION. IF NONE ARE USED, STATE THIS ONLY AFTER
        VERIFYING THE LIVE SITE.]
      </p>

      <h2>7. Changes and contact</h2>
      <p>
        We may update this policy when the website&apos;s technologies change.
        The latest update date is shown at the top of this page.
      </p>
      <p>Questions about this policy: alwardaperf@gmail.com.</p>
    </>
  );
}

function ReturnsRefundsContent() {
  return (
    <>
      <p>
        <strong>Version:</strong> 1.0
        <br />
        <strong>Last updated:</strong> [DATE]
      </p>

      <h2>1. Your right to withdraw</h2>
      <p>
        If you are a consumer purchasing online, you generally have the right to
        withdraw from your purchase within 14 days without giving a reason,
        subject to statutory exceptions.
      </p>
      <p>
        For goods, the withdrawal period generally begins on the day you or a
        third party indicated by you, other than the carrier, acquires physical
        possession of the goods.
      </p>
      <p>
        To exercise your right of withdrawal, you must inform us of your
        decision through an unequivocal statement.
      </p>
      <p>Contact:</p>
      <p>
        alwardaperf@gmail.com
        <br />
        [RETURN POSTAL ADDRESS]
      </p>

      <h2>2. Returning products</h2>
      <p>
        After notifying us of your withdrawal, you must send or hand over the
        goods without undue delay and no later than 14 days from the day on
        which you informed us of your decision to withdraw, unless applicable
        law provides otherwise.
      </p>
      <p>
        You may be responsible for the direct cost of returning the goods where
        the law permits this and where you were properly informed before the
        purchase.
      </p>
      <p>
        You are responsible for any diminished value resulting from handling
        beyond what is necessary to establish the nature, characteristics and
        functioning of the goods, subject to applicable law.
      </p>

      <h2>3. Sealed cosmetics and hygiene exceptions</h2>
      <p>
        Certain sealed goods may be excluded from the right of withdrawal after
        delivery if they are not suitable for return for reasons of health
        protection or hygiene and were unsealed after delivery.
      </p>
      <p>
        This exception applies only where the legal conditions are satisfied.
      </p>
      <p>
        It does not mean that every perfume or cosmetic product is automatically
        non-returnable.
      </p>
      <p>
        The exception does not remove rights relating to defective, damaged,
        incorrect or non-conforming goods.
      </p>

      <h2>4. Refunds</h2>
      <p>
        Where a valid withdrawal applies, we will reimburse payments received
        from you, including the cost of standard delivery where required by law.
      </p>
      <p>
        We may withhold reimbursement until we have received the goods back or
        you have supplied evidence of having sent them back, whichever occurs
        first, unless applicable law requires otherwise.
      </p>
      <p>
        Refunds will be made using the same payment method used for the original
        transaction unless you expressly agree otherwise and provided that no
        additional fees arise for you.
      </p>
      <p>
        Where the law permits, the reimbursement of additional delivery costs
        resulting from your choice of a more expensive delivery method is not
        required.
      </p>

      <h2>5. Defective, damaged or incorrect products</h2>
      <p>
        If you receive a damaged, defective, incorrect or non-conforming
        product, contact us as soon as reasonably possible.
      </p>
      <p>Provide:</p>
      <ul>
        <li>Your order number.</li>
        <li>A description of the problem.</li>
        <li>Photographs where relevant.</li>
      </ul>
      <p>This information helps us investigate the issue.</p>
      <p>Your statutory consumer rights remain unaffected.</p>

      <h2>6. Legal guarantee</h2>
      <p>
        Consumers benefit from the mandatory legal guarantee and conformity
        remedies provided by applicable law.
      </p>
      <p>
        The seller remains responsible for statutory conformity obligations.
      </p>
      <p>Nothing in this Policy limits mandatory consumer rights.</p>

      <h2>7. How to contact us</h2>
      <p>
        Email: alwardaperf@gmail.com
        <br />
        Postal address: [RETURN POSTAL ADDRESS]
      </p>

      <ModelWithdrawalFormBlock />
    </>
  );
}

function ShippingContent() {
  return (
    <>
      <p>
        <strong>Version:</strong> 1.0
        <br />
        <strong>Last updated:</strong> [DATE]
      </p>

      <h2>1. Delivery destinations</h2>
      <p>
        Al-Warda delivers to the destinations currently available at checkout.
      </p>
      <p>
        The countries available for delivery may change depending on courier
        availability and operational restrictions.
      </p>
      <p>
        Do not advertise delivery to a country unless the store can actually
        fulfil orders to that destination.
      </p>

      <h2>2. Delivery methods</h2>
      <p>Available delivery methods are displayed during checkout.</p>
      <p>The available options may depend on:</p>
      <ul>
        <li>Destination country.</li>
        <li>Delivery address.</li>
        <li>Product availability.</li>
        <li>Courier service.</li>
        <li>Order characteristics.</li>
      </ul>

      <h2>3. Delivery costs</h2>
      <p>
        Delivery charges are displayed before the customer confirms the order.
      </p>
      <p>
        The final order total includes the applicable delivery charges shown at
        checkout.
      </p>
      <p>
        No undisclosed delivery fee should be added after the order is
        submitted.
      </p>

      <h2>4. Delivery estimates</h2>
      <p>
        Estimated delivery times will be displayed where reliable information is
        available.
      </p>
      <p>
        Delivery estimates are not guaranteed unless expressly confirmed as
        guaranteed.
      </p>
      <p>The store must not display invented delivery times.</p>

      <h2>5. Order processing</h2>
      <p>
        Orders are processed after the required order checks and payment steps.
      </p>
      <p>Processing may be affected by:</p>
      <ul>
        <li>Stock availability.</li>
        <li>Payment confirmation.</li>
        <li>Incorrect delivery details.</li>
        <li>Courier restrictions.</li>
        <li>Public holidays.</li>
        <li>Circumstances outside our reasonable control.</li>
      </ul>
      <p>
        If a significant delay occurs, we will inform the customer and provide
        the options required by applicable law.
      </p>

      <h2>6. Tracking</h2>
      <p>
        Where tracking is available, tracking information may be sent to the
        customer using the contact details provided at checkout.
      </p>

      <h2>7. Incorrect delivery information</h2>
      <p>
        Customers are responsible for providing accurate delivery details.
      </p>
      <p>
        If incorrect information causes a failed delivery, contact customer
        support.
      </p>
      <p>
        Any additional costs will be handled in accordance with applicable law
        and the circumstances of the order.
      </p>

      <h2>8. Damaged parcels</h2>
      <p>
        If a parcel appears damaged on delivery, customers should document the
        damage and contact us.
      </p>
      <p>This does not limit statutory consumer rights.</p>

      <h2>9. Contact</h2>
      <p>For delivery questions:</p>
      <p>
        alwardaperf@gmail.com
        <br />
        [PHONE NUMBER, IF AVAILABLE]
      </p>
    </>
  );
}

function LegalInformationContent() {
  return (
    <>
      <p>
        <strong>Last updated:</strong> 3 December 2026
      </p>

      <h2>1. Website operator</h2>
      <p>This website, Al-Warda, is operated by:</p>
      <div className="warda-legal-card">
        <ul>
          <li>
            <strong>Full legal name / operator name:</strong>{" "}
            {OPERATOR_CONFIG.legalName}
          </li>
          <li>
            <strong>Legal status:</strong> {OPERATOR_CONFIG.legalForm}
          </li>
          <li>
            <strong>Postal address:</strong> {OPERATOR_CONFIG.postalAddress}
          </li>
          <li>
            <strong>Email address:</strong> {OPERATOR_CONFIG.contactEmail}
          </li>
          <li>
            <strong>Telephone:</strong> {OPERATOR_CONFIG.phone}
          </li>
        </ul>
      </div>

      <h2>2. Registration details</h2>
      <ul>
        <li>
          <strong>Register:</strong> {OPERATOR_CONFIG.commercialRegister}
        </li>
        <li>
          <strong>Registration number:</strong>{" "}
          {OPERATOR_CONFIG.registrationNumber}
        </li>
      </ul>

      <h2>3. VAT information</h2>
      <ul>
        <li>
          <strong>VAT identification number:</strong> {OPERATOR_CONFIG.vatNumber}
        </li>
      </ul>
      <p>
        Al-Warda is currently in its pre-launch demand-testing stage prior to
        company registration. No commercial sales, orders, or payments are
        currently accepted. Official company registration and VAT details (if
        applicable) will be published here before any commercial sales begin.
      </p>

      <h2>4. Responsible for website content</h2>
      <p>The website is operated by the person or entity identified above.</p>
      <p>
        For questions about the website or its content, contact:{" "}
        {OPERATOR_CONFIG.contactEmail}.
      </p>

      <h2>5. Prices and delivery</h2>
      <p>
        Where prices are displayed, the applicable taxes and delivery costs will
        be identified before the customer places an order, as required by
        applicable law. The final amount payable and any delivery charges will
        be shown during checkout before the order is submitted.
      </p>
      <p>[ADAPT THIS SECTION TO THE ACTUAL CHECKOUT AND TAX TREATMENT.]</p>

      <h2>6. Related legal documents</h2>
      <ul>
        <li>
          Privacy Policy: <Link to="/privacy-policy">/privacy-policy</Link>
        </li>
        <li>
          Cookie Policy: <Link to="/cookie-policy">/cookie-policy</Link>
        </li>
        <li>
          Terms of Sale: <Link to="/terms">/terms</Link>
        </li>
        <li>
          Returns and withdrawal information:{" "}
          <Link to="/returns-refunds">/returns-refunds</Link>
        </li>
        <li>Accessibility Statement: [LINK, IF AVAILABLE]</li>
      </ul>
    </>
  );
}

function ContactLegalContent() {
  return (
    <>
      <h2>Customer Support</h2>
      <p>
        For questions about products, orders, payments, delivery, returns or
        other matters, contact us:
      </p>
      <div className="warda-legal-card">
        <p>
          <strong>Email:</strong> alwardaperf@gmail.com
          <br />
          <strong>Telephone:</strong> [PHONE NUMBER, IF AVAILABLE]
          <br />
          <strong>Postal address:</strong> [POSTAL ADDRESS]
        </p>
        <p>
          <strong>Customer support availability:</strong> [CONFIRMED WORKING
          HOURS]
        </p>
      </div>
      <p>
        We aim to respond to customer inquiries as soon as reasonably possible.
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
            <ContentComponent />
          </div>
        </article>
      </div>
    </div>
  );
}
