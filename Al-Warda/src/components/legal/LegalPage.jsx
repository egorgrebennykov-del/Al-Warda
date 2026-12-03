import { useState } from "react";
import { Link } from "react-router";
import {
  LEGAL_PAGE_REGISTRY,
  MODEL_WITHDRAWAL_FORM_TEXT,
} from "../../data/legalPagesData";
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
Email: [RETURNS EMAIL]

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
          <strong>Email:</strong> [RETURNS EMAIL]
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
          <strong>Email:</strong> [OFFICIAL CUSTOMER SERVICE EMAIL]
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
        [OFFICIAL CUSTOMER SERVICE EMAIL]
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

      <h2>1. Data Controller</h2>
      <p>
        The controller responsible for processing personal data through this
        website is:
      </p>
      <div className="warda-legal-card">
        <ul>
          <li>
            <strong>Legal name:</strong> [FULL LEGAL NAME OR REGISTERED COMPANY
            NAME]
          </li>
          <li>
            <strong>Trading name:</strong> Al-Warda Parfumes
          </li>
          <li>
            <strong>Legal form:</strong> [LEGAL FORM]
          </li>
          <li>
            <strong>Registered postal address:</strong> [STREET, NUMBER,
            POSTCODE, CITY, COUNTRY]
          </li>
          <li>
            <strong>Registration number:</strong> [REGISTRATION NUMBER, IF
            APPLICABLE]
          </li>
          <li>
            <strong>VAT identification number:</strong> [VAT NUMBER, IF
            REGISTERED]
          </li>
          <li>
            <strong>Email address:</strong> [OFFICIAL CONTACT EMAIL]
          </li>
          <li>
            <strong>Website:</strong>{" "}
            <a
              href="https://al-warda.egor-grebennykov.workers.dev"
              target="_blank"
              rel="noopener noreferrer"
            >
              https://al-warda.egor-grebennykov.workers.dev
            </a>
          </li>
        </ul>
      </div>
      <p>
        For privacy-related enquiries, contact: [PRIVACY CONTACT EMAIL].
      </p>

      <h2>2. Data Protection Officer</h2>
      <p>
        [IF A DATA PROTECTION OFFICER HAS BEEN APPOINTED: PROVIDE THEIR CONTACT
        DETAILS.]
      </p>
      <p>
        [IF NO DATA PROTECTION OFFICER IS REQUIRED OR APPOINTED: NO DATA
        PROTECTION OFFICER HAS BEEN DESIGNATED. PRIVACY REQUESTS CAN BE SENT TO
        THE CONTACT ADDRESS IN SECTION 1.]
      </p>

      <h2>3. Personal Data We Collect</h2>
      <p>Depending on how you use the website, we may process:</p>
      <ul>
        <li>Identity information, including first and last name.</li>
        <li>
          Contact information, including email address and telephone number.
        </li>
        <li>Account information and authentication identifiers.</li>
        <li>Delivery and billing addresses.</li>
        <li>
          Order information, including products purchased and order history.
        </li>
        <li>Customer communications and enquiries.</li>
        <li>
          Technical information, including IP addresses, device information and
          security logs, where collected.
        </li>
        <li>
          Website preferences, including language, currency and display
          settings.
        </li>
        <li>
          Shopping-cart information and other information necessary to provide
          requested website functionality.
        </li>
      </ul>
      <p>
        We collect only information that is relevant to the purposes described
        in this policy.
      </p>

      <h2>4. Purposes and Legal Bases of Processing</h2>
      <p>We process personal data for the following purposes:</p>

      <h3>4.1 Account registration and management</h3>
      <p>
        Purpose: Creating customer accounts, authenticating users and
        maintaining account functionality.
      </p>
      <p>
        Legal basis: GDPR Article 6(1)(b), where processing is necessary to
        provide the account service requested by the customer.
      </p>

      <h3>4.2 Order processing and delivery</h3>
      <p>
        Purpose: Receiving and processing orders, arranging delivery,
        communicating about purchases and managing returns.
      </p>
      <p>
        Legal basis: GDPR Article 6(1)(b), performance of a contract or steps
        taken at the customer&apos;s request before entering into a contract.
      </p>

      <h3>4.3 Payments and accounting</h3>
      <p>
        Purpose: Processing payments, maintaining transaction records and
        complying with tax and accounting obligations.
      </p>
      <p>Legal bases:</p>
      <ul>
        <li>
          Article 6(1)(b), where processing is necessary to complete a purchase.
        </li>
        <li>
          Article 6(1)(c), where processing is necessary to comply with a legal
          obligation.
        </li>
      </ul>

      <h3>4.4 Customer support</h3>
      <p>
        Purpose: Responding to enquiries, complaints and customer requests.
      </p>
      <p>
        Legal basis: Article 6(1)(b) or Article 6(1)(f), depending on the nature
        of the enquiry.
      </p>

      <h3>4.5 Website security and operation</h3>
      <p>
        Purpose: Preventing fraud, protecting accounts, maintaining
        infrastructure and investigating security incidents.
      </p>
      <p>
        Legal basis: Article 6(1)(f), legitimate interests in maintaining a
        secure and reliable service, where applicable.
      </p>

      <h3>4.6 Marketing</h3>
      <p>
        Purpose: Sending promotional communications, where this functionality is
        introduced and lawfully used.
      </p>
      <p>Legal basis: Article 6(1)(a), consent, where consent is required.</p>
      <p>Consent may be withdrawn at any time.</p>

      <h2>5. Recipients and Service Providers</h2>
      <p>
        Personal information may be disclosed to service providers where
        necessary to operate the website and provide its services.
      </p>
      <p>
        The application includes integrations with the following services:
      </p>
      <ul>
        <li>Cloudflare — website hosting and infrastructure.</li>
        <li>Nhost — backend, database and application services.</li>
        <li>Resend — transactional email delivery.</li>
        <li>
          Google services — certain AI-assisted and translation functionality.
        </li>
      </ul>
      <p>
        The actual services receiving personal information, the categories of
        data involved and their contractual roles must be confirmed against the
        live configuration.
      </p>
      <p>
        Depending on the circumstances, providers may act as processors or
        independent controllers.
      </p>
      <p>
        Personal data may also be disclosed to public authorities where
        disclosure is required by law.
      </p>
      <p>We do not sell personal data.</p>

      <h2>6. International Transfers</h2>
      <p>
        Some service providers may process personal data outside the European
        Economic Area.
      </p>
      <p>
        Where an international transfer takes place, we will ensure that an
        appropriate GDPR transfer mechanism applies, including:
      </p>
      <ul>
        <li>An applicable European Commission adequacy decision;</li>
        <li>Standard Contractual Clauses; or</li>
        <li>Another lawful transfer mechanism under Chapter V GDPR.</li>
      </ul>
      <p>
        Information about applicable safeguards can be requested from [PRIVACY
        CONTACT EMAIL].
      </p>

      <h2>7. Data Retention</h2>
      <p>
        Personal data are retained only for as long as necessary for the
        purposes for which they were collected.
      </p>
      <p>The retention periods or criteria are:</p>
      <div className="warda-legal-table-wrap">
        <table className="warda-legal-table">
          <thead>
            <tr>
              <th>Data category</th>
              <th>Retention</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Customer account information</td>
              <td>[PERIOD OR CRITERIA]</td>
            </tr>
            <tr>
              <td>Order and transaction records</td>
              <td>[APPLICABLE STATUTORY PERIOD]</td>
            </tr>
            <tr>
              <td>Customer support communications</td>
              <td>[PERIOD]</td>
            </tr>
            <tr>
              <td>Security logs</td>
              <td>[PERIOD]</td>
            </tr>
            <tr>
              <td>Marketing consent records</td>
              <td>[PERIOD NECESSARY TO DOCUMENT CONSENT AND COMPLIANCE]</td>
            </tr>
            <tr>
              <td>Browser preferences</td>
              <td>[ACTUAL STORAGE DURATION]</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Where data must be retained to comply with legal obligations or
        establish, exercise or defend legal claims, they may be retained for the
        applicable period.
      </p>
      <p>
        After the relevant retention period, information will be deleted or
        anonymised where appropriate.
      </p>

      <h2>8. Your Rights Under the GDPR</h2>
      <p>Subject to applicable legal conditions, you have the following rights:</p>

      <h3>Right of access — Article 15</h3>
      <p>
        You may request confirmation of whether we process your personal data
        and obtain a copy of that information.
      </p>

      <h3>Right to rectification — Article 16</h3>
      <p>
        You may request correction of inaccurate or incomplete personal
        information.
      </p>

      <h3>Right to erasure — Article 17</h3>
      <p>
        You may request deletion of your personal information where the legal
        conditions for erasure are satisfied.
      </p>

      <h3>Right to restriction — Article 18</h3>
      <p>
        You may request restriction of processing in circumstances provided by
        the GDPR.
      </p>

      <h3>Right to data portability — Article 20</h3>
      <p>
        Where the legal conditions apply, you may receive personal data you
        provided to us in a structured, commonly used and machine-readable
        format and request their transmission to another controller.
      </p>

      <h3>Right to object — Article 21</h3>
      <p>
        You may object to processing based on legitimate interests, on grounds
        relating to your particular situation.
      </p>
      <p>
        You have an unconditional right to object to direct marketing
        processing.
      </p>

      <h3>Right to withdraw consent — Article 7(3)</h3>
      <p>
        Where processing is based on consent, you may withdraw that consent at
        any time.
      </p>
      <p>
        Withdrawal does not affect the lawfulness of processing carried out
        before withdrawal.
      </p>

      <h3>How to exercise your rights</h3>
      <p>Send your request to:</p>
      <p>[PRIVACY CONTACT EMAIL]</p>
      <p>
        We will respond within the time limits established by the GDPR, normally
        within one month of receiving the request. This period may be extended
        in circumstances permitted by law.
      </p>
      <p>
        We may request additional information where necessary to verify your
        identity.
      </p>

      <h2>9. Right to Lodge a Complaint</h2>
      <p>
        You have the right to lodge a complaint with a competent data protection
        supervisory authority, particularly in the EU Member State where you
        live, work or where an alleged infringement occurred.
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
            href="https://www.cpdp.bg/"
            target="_blank"
            rel="noopener noreferrer"
          >
            https://www.cpdp.bg/
          </a>
          <br />
          Address: [VERIFY CURRENT OFFICIAL AUTHORITY ADDRESS BEFORE
          PUBLICATION]
        </p>
      </div>

      <h2>10. Whether Providing Data Is Mandatory</h2>
      <p>
        Certain personal information is necessary to create an account, process
        an order, arrange delivery or respond to a request.
      </p>
      <p>
        If you do not provide the information required for a particular service,
        we may be unable to provide that service or complete the requested
        transaction.
      </p>
      <p>
        Other information, such as optional preferences or marketing consent, is
        voluntary.
      </p>
      <p>
        Where consent is requested, refusing consent will not affect services
        that do not depend on that consent.
      </p>

      <h2>11. Automated Decision-Making and Profiling</h2>
      <p>
        [VERIFY THE LIVE APPLICATION BEFORE SELECTING THE APPLICABLE STATEMENT.]
      </p>
      <p>
        If no automated decision-making or profiling within the meaning of
        Article 22 GDPR takes place:
      </p>
      <p>
        We do not make decisions concerning customers based solely on automated
        processing, including profiling, that produce legal effects or similarly
        significantly affect them.
      </p>
      <p>
        If such processing is introduced, we will provide the information
        required by Article 13(2)(f), including meaningful information about the
        logic involved and the significance and envisaged consequences.
      </p>

      <h2>12. Data Security</h2>
      <p>
        We implement appropriate technical and organisational measures to
        protect personal data against unauthorised access, alteration,
        disclosure, loss or destruction.
      </p>
      <p>No internet-based service can guarantee absolute security.</p>

      <h2>13. Children&apos;s Information</h2>
      <p>
        Our services are not intentionally directed towards children who cannot
        independently provide valid consent under applicable law.
      </p>
      <p>
        If we discover that personal data have been collected unlawfully from a
        child, we will take appropriate steps to address the situation.
      </p>

      <h2>14. Changes to This Policy</h2>
      <p>
        We may update this Privacy Policy to reflect changes in our services,
        technical systems or legal obligations.
      </p>
      <p>
        The latest version and its revision date will be available on this page.
      </p>

      <h2>15. Contact</h2>
      <p>For questions concerning this policy or your personal data:</p>
      <p>
        [FULL LEGAL NAME]
        <br />
        [REGISTERED POSTAL ADDRESS]
        <br />
        [PRIVACY CONTACT EMAIL]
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

      <h2>1. What Are Cookies and Similar Technologies?</h2>
      <p>
        Cookies are small text files stored on your device when you visit a
        website.
      </p>
      <p>
        Websites may also use similar technologies, including local storage and
        session storage, to remember preferences, maintain sessions and provide
        requested functionality.
      </p>

      <h2>2. Cookies Used by Al-Warda</h2>
      <p>
        The application code currently identifies the following first-party
        cookies:
      </p>
      <div className="warda-legal-table-wrap">
        <table className="warda-legal-table">
          <thead>
            <tr>
              <th>Cookie name</th>
              <th>Provider</th>
              <th>Purpose</th>
              <th>Duration</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>alwarda_session</code></td>
              <td>Al-Warda Parfumes</td>
              <td>Account authentication and user session identification (HttpOnly)</td>
              <td>7 days</td>
            </tr>
            <tr>
              <td><code>alwarda_theme</code></td>
              <td>Al-Warda Parfumes</td>
              <td>Stores the selected website appearance</td>
              <td>365 days</td>
            </tr>
            <tr>
              <td><code>warda_currency</code></td>
              <td>Al-Warda Parfumes</td>
              <td>Stores the selected currency preference</td>
              <td>365 days</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        These durations reflect the application code inspected on 3 December
        2026.
      </p>
      <p>
        The actual production inventory must be checked periodically, including
        cookies created by authentication, backend services and third-party
        integrations.
      </p>

      <h2>3. Other Browser Storage</h2>
      <p>
        The website also uses browser storage for application functionality.
      </p>
      <p>This may include:</p>
      <ul>
        <li>Shopping-cart information.</li>
        <li>User interface preferences.</li>
        <li>Currency and language preferences.</li>
        <li>Temporary application state.</li>
        <li>Technical caching.</li>
      </ul>
      <p>
        Browser storage is not always technically classified as a cookie, but
        technologies that access or store information on a user&apos;s device
        may fall within Article 5(3) of the ePrivacy Directive.
      </p>

      <h2>4. Third-Party Technologies</h2>
      <p>
        The automated scan dated 3 December 2026 reported no detected
        advertising or analytics trackers.
      </p>
      <p>
        This finding does not guarantee that no third-party cookies or similar
        storage technologies are present in every browser or under every
        application configuration.
      </p>
      <p>
        Where third-party storage technologies are introduced, their providers,
        purposes and durations will be documented here.
      </p>

      <h2>5. Consent and Legal Requirements</h2>
      <p>
        Technologies strictly necessary to provide a service explicitly
        requested by a visitor may qualify for an exemption from prior consent.
      </p>
      <p>
        Other technologies covered by Article 5(3) of the ePrivacy Directive
        must not be used until valid consent has been obtained.
      </p>
      <p>
        Where consent is required, it must be freely given, specific, informed
        and unambiguous.
      </p>

      <h2>6. Managing and Withdrawing Consent</h2>
      <p>
        Where the website uses technologies requiring consent, visitors can
        change or withdraw their consent at any time using the{" "}
        <button
          type="button"
          className="warda-legal-inline-link"
          onClick={openCookieSettings}
        >
          Cookie Settings
        </button>{" "}
        control (also available in the footer on every page).
      </p>
      <p>Withdrawing consent must be as easy as giving it.</p>
      <p>
        Withdrawal does not affect processing that took place lawfully before
        withdrawal.
      </p>

      <h2>7. Browser Settings</h2>
      <p>You can also manage cookies through your browser settings.</p>
      <p>Most modern browsers allow you to:</p>
      <ul>
        <li>View stored cookies.</li>
        <li>Delete individual cookies.</li>
        <li>Delete all cookies.</li>
        <li>Block third-party cookies.</li>
        <li>Block selected websites from storing cookies.</li>
        <li>Configure automatic deletion when the browser closes.</li>
      </ul>
      <p>
        Please note that blocking strictly necessary cookies may affect account
        authentication, shopping-cart functionality or other requested services.
      </p>

      <h2>8. Changes to This Policy</h2>
      <p>
        We may update this policy when the website introduces new functionality
        or changes its use of cookies and similar technologies.
      </p>
      <p>
        The latest version will be published on this page with its revision
        date.
      </p>

      <h2>9. Contact</h2>
      <p>For questions concerning cookies and similar technologies:</p>
      <p>
        [FULL LEGAL NAME]
        <br />
        [CONTACT EMAIL]
      </p>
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
        [RETURNS EMAIL]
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
        Email: [RETURNS EMAIL]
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
        [CUSTOMER SERVICE EMAIL]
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

      <h2>1. Website Operator</h2>
      <p>This website is operated by:</p>
      <div className="warda-legal-card">
        <ul>
          <li>
            <strong>Full legal name / company name:</strong> [FULL OFFICIAL
            LEGAL NAME]
          </li>
          <li>
            <strong>Trading name:</strong> Al-Warda Parfumes
          </li>
          <li>
            <strong>Legal form:</strong> [LEGAL FORM]
          </li>
          <li>
            <strong>Registered postal address:</strong> [STREET AND NUMBER,
            POSTCODE, CITY, COUNTRY]
          </li>
          <li>
            <strong>Country of establishment:</strong> [COUNTRY]
          </li>
          <li>
            <strong>Commercial register:</strong> [REGISTER NAME, IF APPLICABLE]
          </li>
          <li>
            <strong>Registration number:</strong> [OFFICIAL REGISTRATION NUMBER,
            IF APPLICABLE]
          </li>
          <li>
            <strong>VAT identification number:</strong> [VAT NUMBER, IF
            APPLICABLE]
          </li>
        </ul>
      </div>

      <h2>2. Contact Details</h2>
      <p>The operator can be contacted directly using:</p>
      <ul>
        <li>
          <strong>Email:</strong> [OFFICIAL BUSINESS EMAIL]
        </li>
        <li>
          <strong>Telephone:</strong> [BUSINESS TELEPHONE, IF APPLICABLE]
        </li>
        <li>
          <strong>Postal address:</strong> [FULL POSTAL ADDRESS]
        </li>
      </ul>

      <h2>3. Website</h2>
      <p>
        <a
          href="https://al-warda.egor-grebennykov.workers.dev"
          target="_blank"
          rel="noopener noreferrer"
        >
          https://al-warda.egor-grebennykov.workers.dev
        </a>
      </p>

      <h2>4. Nature of the Website</h2>
      <p>
        Al-Warda Parfumes is an online fragrance business offering [ACCURATE
        DESCRIPTION OF PRODUCTS AND SERVICES].
      </p>

      <h2>5. Intellectual Property</h2>
      <p>
        Unless otherwise indicated, original content published on this website,
        including text, graphics, design and original visual materials, is
        protected by applicable intellectual property legislation.
      </p>
      <p>
        Third-party trademarks, product names and brand identities remain the
        property of their respective owners.
      </p>

      <h2>6. External Links</h2>
      <p>This website may contain links to third-party websites.</p>
      <p>
        The operator is not responsible for the independent content or privacy
        practices of external websites.
      </p>

      <h2>7. Applicable Law</h2>
      <p>
        The website operates subject to applicable European Union legislation
        and the mandatory national laws applicable to the operator and its
        customers.
      </p>
      <p>
        Nothing in this notice excludes consumer rights that cannot legally be
        excluded.
      </p>

      <h2>8. Legal Correspondence</h2>
      <p>Legal correspondence may be sent to:</p>
      <p>
        [FULL LEGAL NAME]
        <br />
        [FULL POSTAL ADDRESS]
        <br />
        [OFFICIAL BUSINESS EMAIL]
      </p>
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
          <strong>Email:</strong> [OFFICIAL CUSTOMER SERVICE EMAIL]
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
