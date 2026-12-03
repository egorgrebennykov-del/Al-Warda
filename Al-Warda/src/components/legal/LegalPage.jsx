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
        The controller responsible for personal data processed through this
        website is:
      </p>
      <div className="warda-legal-card">
        <ul>
          <li>
            <strong>Legal name:</strong> [FULL LEGAL NAME]
          </li>
          <li>
            <strong>Legal form:</strong> [SOLE TRADER / COMPANY / OTHER]
          </li>
          <li>
            <strong>Registered address:</strong> [FULL REGISTERED ADDRESS]
          </li>
          <li>
            <strong>Country of establishment:</strong> [COUNTRY]
          </li>
          <li>
            <strong>Company registration number:</strong> [REGISTRATION NUMBER,
            IF APPLICABLE]
          </li>
          <li>
            <strong>VAT identification number:</strong> [VAT NUMBER, IF
            REGISTERED]
          </li>
          <li>
            <strong>Email:</strong> [PRIVACY CONTACT EMAIL]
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
        For privacy-related enquiries, contact us using the email address above.
      </p>

      <h2>2. Personal Data We Collect</h2>
      <p>Depending on how you use the website, we may process:</p>
      <ul>
        <li>Identity information, including first and last name.</li>
        <li>
          Contact information, including email address and telephone number.
        </li>
        <li>
          Account information, including account identifiers and authentication
          information.
        </li>
        <li>Delivery and billing information, including addresses.</li>
        <li>
          Order information, including purchased products, quantities and order
          history.
        </li>
        <li>Customer communications and enquiries.</li>
        <li>
          Technical information, including IP addresses, device information,
          security logs and website usage information, where collected.
        </li>
        <li>
          Preferences, including language, currency and display settings.
        </li>
      </ul>
      <p>
        We do not intentionally collect personal information that is unnecessary
        for the purposes described in this policy.
      </p>

      <h2>3. Why We Process Your Information</h2>
      <p>
        We process personal information for the following purposes:
      </p>

      <p>
        <strong>Account registration and management</strong>
      </p>
      <p>
        To create and maintain customer accounts, authenticate users and provide
        account functionality.
      </p>
      <p>
        Legal basis: GDPR Article 6(1)(b), where processing is necessary to
        provide the requested account service.
      </p>

      <p>
        <strong>Orders and customer transactions</strong>
      </p>
      <p>
        To process purchases, communicate about orders, arrange delivery, manage
        returns and provide customer support.
      </p>
      <p>Legal basis: GDPR Article 6(1)(b).</p>

      <p>
        <strong>Payments and accounting</strong>
      </p>
      <p>
        To process transactions, maintain appropriate financial records and
        comply with applicable tax and accounting obligations.
      </p>
      <p>
        Legal bases: GDPR Article 6(1)(b) and Article 6(1)(c), as applicable.
      </p>

      <p>
        <strong>Customer support</strong>
      </p>
      <p>To respond to questions, complaints and requests.</p>
      <p>
        Legal basis: GDPR Article 6(1)(b) or Article 6(1)(f), depending on the
        enquiry.
      </p>

      <p>
        <strong>Website security and operation</strong>
      </p>
      <p>
        To protect the website, prevent abuse, maintain technical functionality
        and investigate security incidents.
      </p>
      <p>
        Legal basis: GDPR Article 6(1)(f), where applicable. Our legitimate
        interests include website security, fraud prevention and reliable
        service operation.
      </p>

      <p>
        <strong>Marketing communications</strong>
      </p>
      <p>
        We may send promotional communications only where a valid legal basis
        exists, including consent where required.
      </p>
      <p>Legal basis: GDPR Article 6(1)(a), where consent is required.</p>
      <p>You may withdraw your consent at any time.</p>

      <h2>4. Data Recipients and Service Providers</h2>
      <p>
        Depending on the functionality used, personal information may be
        processed by technical service providers acting on our behalf.
      </p>
      <p>Our current application code includes integrations with:</p>
      <ul>
        <li>Cloudflare — website hosting and infrastructure.</li>
        <li>Nhost — application backend and database services.</li>
        <li>Resend — transactional email delivery.</li>
        <li>
          Google services — certain AI-assisted and translation functionality.
        </li>
      </ul>
      <p>
        The exact services receiving personal data, their processing locations
        and their contractual roles must be confirmed before publication.
      </p>
      <p>We do not sell personal data to third parties.</p>

      <h2>5. International Data Transfers</h2>
      <p>
        Some service providers may process information outside the European
        Economic Area.
      </p>
      <p>
        Where personal data are transferred internationally, we will ensure that
        an appropriate GDPR transfer mechanism applies, such as an adequacy
        decision or Standard Contractual Clauses, together with any necessary
        supplementary safeguards.
      </p>
      <p>
        Information about applicable safeguards can be requested using our
        privacy contact email.
      </p>

      <h2>6. Data Retention</h2>
      <p>
        We retain personal information only for as long as necessary for the
        purposes for which it was collected.
      </p>
      <p>Our retention periods are:</p>
      <ul>
        <li>Customer accounts: [RETENTION PERIOD OR CRITERIA].</li>
        <li>
          Order and accounting records: [APPLICABLE STATUTORY RETENTION PERIOD].
        </li>
        <li>Customer enquiries: [RETENTION PERIOD].</li>
        <li>
          Marketing preferences: Until consent is withdrawn or the data are no
          longer required.
        </li>
        <li>Security and technical logs: [ACTUAL RETENTION PERIOD].</li>
      </ul>
      <p>
        When information is no longer required, it will be securely deleted or
        anonymised, subject to applicable legal obligations.
      </p>

      <h2>7. Your GDPR Rights</h2>
      <p>Subject to applicable legal conditions, you have the right to:</p>
      <ul>
        <li>Access your personal information.</li>
        <li>Correct inaccurate or incomplete information.</li>
        <li>Request erasure of your personal information.</li>
        <li>Request restriction of processing.</li>
        <li>Receive certain personal information in a portable format.</li>
        <li>Object to processing based on legitimate interests.</li>
        <li>
          Withdraw consent at any time where processing relies on consent.
        </li>
        <li>
          Lodge a complaint with a competent data protection supervisory
          authority.
        </li>
      </ul>
      <p>To exercise your rights, email [PRIVACY CONTACT EMAIL].</p>
      <p>
        We may request information necessary to verify your identity before
        responding.
      </p>

      <h2>8. Data Security</h2>
      <p>
        We implement appropriate technical and organisational measures to
        protect personal information against unauthorised access, alteration,
        disclosure or destruction.
      </p>
      <p>
        No internet transmission or storage system can be guaranteed to be
        completely secure.
      </p>

      <h2>9. Children&apos;s Information</h2>
      <p>
        Our services are not intentionally directed towards children who cannot
        independently provide valid consent under applicable law.
      </p>
      <p>
        If we become aware that personal information has been collected
        unlawfully from a child, we will take appropriate steps to address it.
      </p>

      <h2>10. Changes to This Policy</h2>
      <p>
        We may update this Privacy Policy to reflect changes in our services,
        technical systems or legal obligations.
      </p>
      <p>
        The latest version will always be published on this page with its
        revision date.
      </p>

      <h2>11. Contact</h2>
      <p>For privacy questions or requests:</p>
      <p>
        [FULL LEGAL NAME]
        <br />
        [REGISTERED ADDRESS]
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
        <strong>Version:</strong> 1.0
        <br />
        <strong>Last updated:</strong> [DATE]
      </p>

      <h2>1. What are cookies?</h2>
      <p>
        Cookies are small text files or similar technologies that may be stored
        on your device when you visit a website.
      </p>
      <p>
        They can help a website operate, remember preferences, maintain sessions
        or measure website usage.
      </p>

      <h2>2. How we use cookies</h2>
      <p>Al-Warda may use the following categories of technologies:</p>

      <p>
        <strong>Strictly necessary technologies</strong>
      </p>
      <p>These are used for essential website functions, such as:</p>
      <ul>
        <li>Maintaining secure sessions.</li>
        <li>Protecting website security.</li>
        <li>Supporting essential shopping cart functionality.</li>
        <li>Remembering cookie preferences.</li>
        <li>Enabling essential account and checkout functions.</li>
      </ul>
      <p>
        These technologies do not require consent where they are strictly
        necessary to provide a service explicitly requested by the user or to
        transmit a communication.
      </p>

      <p>
        <strong>Analytics technologies</strong>
      </p>
      <p>
        These may help us understand how visitors use the website and identify
        technical problems.
      </p>
      <p>
        They will only be activated where the required legal basis and consent
        conditions are satisfied.
      </p>

      <p>
        <strong>Marketing technologies</strong>
      </p>
      <p>
        These may be used to measure advertising performance or provide relevant
        marketing.
      </p>
      <p>
        They will only be activated where the required legal basis and consent
        conditions are satisfied.
      </p>

      <h2>3. Managing cookie preferences</h2>
      <p>
        When you first visit the website, you can choose whether to accept or
        reject optional cookies.
      </p>
      <p>You may also configure individual cookie categories.</p>
      <p>
        You can change your preferences at any time by using the{" "}
        <button
          type="button"
          className="warda-legal-inline-link"
          onClick={openCookieSettings}
        >
          Cookie Settings
        </button>{" "}
        link available on the website.
      </p>
      <p>
        Rejecting optional cookies must not prevent access to ordinary shopping
        functionality.
      </p>

      <h2>4. Third-party technologies</h2>
      <p>Some technologies may be provided by third parties.</p>
      <p>
        The actual third-party providers, purposes, cookie names and retention
        periods must be listed in the website&apos;s cookie inventory.
      </p>
      <p>
        We will not claim to use a specific analytics or marketing provider
        unless that provider is actually present and enabled.
      </p>

      <h2>5. Consent and withdrawal</h2>
      <p>
        Where consent is required, optional cookies and similar technologies
        will not be activated before valid consent has been obtained.
      </p>
      <p>You can withdraw or change your consent at any time.</p>
      <p>
        Withdrawing consent does not affect the lawfulness of processing
        performed before withdrawal.
      </p>

      <h2>6. Contact</h2>
      <p>For questions about cookies and privacy:</p>
      <p>[PRIVACY CONTACT EMAIL]</p>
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
      <div className="warda-legal-card">
        <p>
          <strong>Website:</strong> Al-Warda
          <br />
          <strong>Website address:</strong>{" "}
          https://al-warda.egor-grebennykov.workers.dev
        </p>
        <p>
          <strong>Legal seller name:</strong> [FULL LEGAL NAME]
          <br />
          <strong>Legal form:</strong> [LEGAL FORM]
          <br />
          <strong>Company registration number:</strong> [EIK, IF APPLICABLE]
          <br />
          <strong>VAT identification number:</strong> [VAT NUMBER, IF
          APPLICABLE]
          <br />
          <strong>Registered office:</strong> [REGISTERED ADDRESS]
          <br />
          <strong>Correspondence address:</strong> [POSTAL ADDRESS]
          <br />
          <strong>Customer service email:</strong> [EMAIL]
          <br />
          <strong>Telephone:</strong> [PHONE]
          <br />
          <strong>Country of establishment:</strong> Bulgaria
        </p>
      </div>
      <p>The website is operated by the legal seller identified above.</p>
      <p>
        This page must not be published as final until the seller&apos;s
        identity and required information have been verified.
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
