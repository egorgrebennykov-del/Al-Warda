import { Fragment, useState } from "react";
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
import { LEGAL_PAGE_TEXT } from "../../data/legalPageText";
import { openCookieSettings } from "../../utils/cookieConsent";
import "./LegalPage.css";

function renderRich(text, vars = {}) {
  if (text == null) return null;
  const withVars = String(text).replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key)
      ? String(vars[key] ?? "")
      : match,
  );
  return withVars
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    .filter(Boolean)
    .map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return <strong key={i}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
        return <code key={i}>{part.slice(1, -1)}</code>;
      }
      return <Fragment key={i}>{part}</Fragment>;
    });
}

function legalText(language, slug) {
  const dict = LEGAL_PAGE_TEXT[language] || LEGAL_PAGE_TEXT.en;
  return dict[slug] || LEGAL_PAGE_TEXT.en[slug];
}

function legalCommon(language) {
  const dict = LEGAL_PAGE_TEXT[language] || LEGAL_PAGE_TEXT.en;
  return dict.common || LEGAL_PAGE_TEXT.en.common;
}

const PUBLICATION_STATUS_LABELS = {
  en: {
    Draft: "Draft",
    "Awaiting business information": "Awaiting business information",
    "Awaiting legal review": "Awaiting legal review",
    "Approved for publication": "Approved for publication",
  },
  ru: {
    Draft: "Черновик",
    "Awaiting business information": "Ожидается информация о компании",
    "Awaiting legal review": "Ожидается юридическая проверка",
    "Approved for publication": "Одобрено к публикации",
  },
  bg: {
    Draft: "Чернова",
    "Awaiting business information": "Очаква се бизнес информация",
    "Awaiting legal review": "Очаква се правен преглед",
    "Approved for publication": "Одобрено за публикуване",
  },
  ro: {
    Draft: "Ciornă",
    "Awaiting business information": "Se așteaptă informații despre companie",
    "Awaiting legal review": "Se așteaptă verificare juridică",
    "Approved for publication": "Aprobat pentru publicare",
  },
  hu: {
    Draft: "Vázlat",
    "Awaiting business information": "Céginformációra vár",
    "Awaiting legal review": "Jogi felülvizsgálatra vár",
    "Approved for publication": "Közzétételre jóváhagyva",
  },
  el: {
    Draft: "Προσχέδιο",
    "Awaiting business information": "Αναμονή επιχειρηματικών πληροφοριών",
    "Awaiting legal review": "Αναμονή νομικού ελέγχου",
    "Approved for publication": "Εγκεκριμένο για δημοσίευση",
  },
};

function statusLabel(language, status) {
  return (
    (PUBLICATION_STATUS_LABELS[language] || PUBLICATION_STATUS_LABELS.en)[
      status
    ] || status
  );
}

function DraftStatusBanner({ meta }) {
  const { language } = useLanguage();
  const common = legalCommon(language);
  const readiness = evaluateLaunchReadiness(OPERATOR_CONFIG);
  if (readiness.canAcceptLivePublicOrders && meta.publicationStatus === "Approved for publication") {
    return null;
  }

  return (
    <div className="warda-legal-draft-banner" role="note">
      <div className="warda-legal-draft-banner__row">
        <span className="warda-legal-draft-badge">
          {common.publicationStatus} {statusLabel(language, meta.publicationStatus)}
        </span>
        <span className="warda-legal-meta-pill">{common.version} {meta.version}</span>
        <span className="warda-legal-meta-pill">
          {common.lastUpdated} {meta.lastUpdated}
        </span>
      </div>
      <p className="warda-legal-draft-banner__note">
        {common.legalSetupNote}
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
  const { language } = useLanguage();
  const W = legalText(language, "withdrawal");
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
      <h2>{W.title}</h2>

      <div className="warda-legal-card">
        <p>
          <strong>{W.to}</strong> {OPERATOR_CONFIG.legalName} (
          {OPERATOR_CONFIG.tradingName})
          <br />
          <strong>{W.address}</strong> {OPERATOR_CONFIG.postalAddress}
          <br />
          <strong>{W.email}</strong> {OPERATOR_CONFIG.returnsEmail}
        </p>
        <p>{W.statement}</p>
        <ul>
          <li>{W.productName}</li>
          <li>{W.orderNumber}</li>
          <li>{W.orderDate}</li>
          <li>{W.receiptDate}</li>
          <li>{W.consumerName}</li>
          <li>{W.consumerAddress}</li>
          <li>{W.consumerEmail}</li>
        </ul>
        <p>{W.signature}</p>
        <p>{W.date}</p>
        <p>{W.optional}</p>
        <button
          type="button"
          className="warda-legal-action-btn"
          onClick={() => handleDownload(MODEL_WITHDRAWAL_FORM_TEXT)}
        >
          {W.downloadBlank}
        </button>
      </div>

      <form className="warda-withdrawal-form" onSubmit={handleGenerate}>
        <h3>{W.prepareTitle}</h3>
        <div className="warda-withdrawal-grid">
          <label>
            {W.productName.replace(/:$/, "")}
            <input
              type="text"
              value={formState.productName}
              onChange={(e) =>
                setFormState((s) => ({ ...s, productName: e.target.value }))
              }
            />
          </label>
          <label>
            {W.orderNumber.replace(/:$/, "")}
            <input
              type="text"
              value={formState.orderNumber}
              onChange={(e) =>
                setFormState((s) => ({ ...s, orderNumber: e.target.value }))
              }
            />
          </label>
          <label>
            {W.orderDate.replace(/:$/, "")}
            <input
              type="date"
              value={formState.orderDate}
              onChange={(e) =>
                setFormState((s) => ({ ...s, orderDate: e.target.value }))
              }
            />
          </label>
          <label>
            {W.receiptDate.replace(/:$/, "")}
            <input
              type="date"
              value={formState.receiptDate}
              onChange={(e) =>
                setFormState((s) => ({ ...s, receiptDate: e.target.value }))
              }
            />
          </label>
          <label>
            {W.consumerName.replace(/:$/, "")}
            <input
              type="text"
              value={formState.consumerName}
              onChange={(e) =>
                setFormState((s) => ({ ...s, consumerName: e.target.value }))
              }
            />
          </label>
          <label>
            {W.consumerAddress.replace(/:$/, "")}
            <input
              type="text"
              value={formState.consumerAddress}
              onChange={(e) =>
                setFormState((s) => ({ ...s, consumerAddress: e.target.value }))
              }
            />
          </label>
          <label>
            {W.consumerEmail.replace(/:$/, "")}
            <input
              type="email"
              value={formState.consumerEmail}
              onChange={(e) =>
                setFormState((s) => ({ ...s, consumerEmail: e.target.value }))
              }
            />
          </label>
          <label>
            {W.date.replace(/:$/, "")}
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
            {W.generate}
          </button>
          {generatedText && (
            <button
              type="button"
              className="warda-legal-action-btn warda-legal-action-btn--secondary"
              onClick={() => handleDownload(generatedText)}
            >
              {W.downloadFilled}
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
  const { language } = useLanguage();
  const T = legalText(language, "terms");
  const common = legalCommon(language);
  return (
    <>
      <div className="warda-legal-card" role="note">
        <p>
          <strong>{T.noticeStrong}</strong>{" "}
          {OPERATOR_CONFIG.tradingName}
          {T.notice}
        </p>
      </div>

      <p>
        <strong>{common.version}</strong> {meta.version}
        <br />
        <strong>{common.lastUpdated}</strong> {meta.lastUpdated}
      </p>

      <h2>{T.h1}</h2>
      <p>
        {T.p1a}
        {OPERATOR_CONFIG.tradingName}
        {T.p1b}
      </p>
      <p>{T.p1c}</p>
      <div className="warda-legal-card">
        <p>
          <strong>{T.seller}</strong> {OPERATOR_CONFIG.legalName}
          <br />
          <strong>{T.tradingName}</strong> {OPERATOR_CONFIG.tradingName}
          <br />
          <strong>{T.legalForm}</strong> {OPERATOR_CONFIG.legalForm}
          <br />
          <strong>{T.regNumber}</strong>{" "}
          {OPERATOR_CONFIG.registrationNumber}
          <br />
          <strong>{T.vatNumber}</strong> {OPERATOR_CONFIG.vatNumber}
          <br />
          <strong>{T.address}</strong> {OPERATOR_CONFIG.postalAddress}
          <br />
          <strong>{T.email}</strong> {OPERATOR_CONFIG.contactEmail}
          <br />
          <strong>{T.telephone}</strong> {OPERATOR_CONFIG.phone}
        </p>
      </div>
      <p>{T.p1d}</p>
      <p>{T.p1e}</p>

      <h2>{T.h2}</h2>
      <p>{T.p2a}</p>
      <p>{T.p2b}</p>
      <p>{T.p2c}</p>

      <h2>{T.h3}</h2>
      <p>{T.p3a}</p>
      <p>{T.p3b}</p>
      <p>{T.p3c}</p>

      <h2>{T.h4}</h2>
      <p>{T.p4a}</p>
      <ul>
        {T.list4.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
      <p>{T.p4b}</p>
      <p>{T.p4c}</p>

      <h2>{T.h5}</h2>
      <p>
        {T.p5a}
        <strong>PayPal</strong>
        {T.p5b}
        <strong>{OPERATOR_CONFIG.paymentProviderName}</strong>.
      </p>
      <ul>
        {T.list5.map((item, i) => (
          <li key={i}>{renderRich(item)}</li>
        ))}
      </ul>
      <p>{T.p5c}</p>
      <p>{T.p5d}</p>

      <h2>{T.h6}</h2>
      <p>
        {T.p6a}
        <strong>{T.markets}</strong>
        {T.p6b}
      </p>
      <p>
        {T.p6c}
        <Link to="/shipping">{T.shippingLink}</Link>
        {T.p6d}
      </p>
      <p>{T.p6e}</p>

      <h2>{T.h7}</h2>
      <p>
        {T.p7a}
        <strong>{T.days14}</strong>
        {T.p7b}
      </p>
      <p>
        {T.p7c}
        <Link to="/returns-refunds">{T.returnsLink}</Link>
        {T.p7d}
      </p>

      <h2>{T.h8}</h2>
      <p>
        {T.p8a}
        <strong>{T.guarantee}</strong>
        {T.p8b}
      </p>

      <h2>{T.h9}</h2>
      <p>
        {T.p9a}
        <strong>{T.reg1223}</strong>
        {T.p9b}
      </p>
      <p>{T.p9c}</p>

      <h2>{T.h10}</h2>
      <p>{T.p10a}</p>
      <ul>
        {T.list10.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>

      <h2>{T.h11}</h2>
      <p>{T.p11a}</p>

      <h2>{T.h12}</h2>
      <p>
        {T.p12a}
        <Link to="/contact">{T.contactLink}</Link>
        {T.p12b}
        {OPERATOR_CONFIG.contactEmail}
        {T.p12c}
      </p>
      <p>
        {T.p12d}
        <strong>{T.kzp}</strong>
        {T.p12e}
        <a href="https://kzp.bg/" target="_blank" rel="noopener noreferrer">
          https://kzp.bg/
        </a>
        {T.p12f}
      </p>

      <h2>{T.h13}</h2>
      <p>{T.p13a}</p>

      <h2>{T.h14}</h2>
      <p>{T.p14a}</p>

      <h2>{T.h15}</h2>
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
  const { language } = useLanguage();
  const T = legalText(language, "privacy");
  const common = legalCommon(language);
  const vars = { provider: OPERATOR_CONFIG.paymentProviderName };
  return (
    <>
      <p>
        <strong>{common.version}</strong> {meta.version}
        <br />
        <strong>{common.lastUpdated}</strong> {meta.lastUpdated}
      </p>

      <h2>{T.h1}</h2>
      <p>
        {T.p1a}
        {OPERATOR_CONFIG.tradingName}
        {T.p1b}
      </p>
      <div className="warda-legal-card">
        <ul>
          <li>
            <strong>{T.opController}</strong> {OPERATOR_CONFIG.legalName}
          </li>
          <li>
            <strong>{T.legalStatus}</strong> {OPERATOR_CONFIG.legalForm}
          </li>
          <li>
            <strong>{T.address}</strong> {OPERATOR_CONFIG.postalAddress}
          </li>
          <li>
            <strong>{T.email}</strong> {OPERATOR_CONFIG.contactEmail}
          </li>
          <li>
            <strong>{T.telephone}</strong> {OPERATOR_CONFIG.phone}
          </li>
          <li>
            <strong>{T.registrationNumber}</strong>{" "}
            {OPERATOR_CONFIG.registrationNumber}
          </li>
        </ul>
      </div>
      <p>
        {T.p1c}
        <strong>{OPERATOR_CONFIG.privacyEmail}</strong>
        {T.p1d}
      </p>
      <p>
        <strong>{T.dpo}</strong> {OPERATOR_CONFIG.dpoDetails}
      </p>

      <h2>{T.h2}</h2>
      <p>{T.p2a}</p>
      <ul>
        <li>{renderRich(T.list2[0])}</li>
        <li>{renderRich(T.list2[1])}</li>
        <li>
          {renderRich(T.list2[2])}
          <strong>{OPERATOR_CONFIG.paymentProviderName}</strong>
          {T.p2b}
        </li>
        <li>{renderRich(T.list2[3])}</li>
        <li>{renderRich(T.list2[4])}</li>
        <li>{renderRich(T.list2[5])}</li>
        <li>{renderRich(T.list2[6])}</li>
      </ul>

      <h2>{T.h3}</h2>
      <div className="warda-legal-table-wrap">
        <table className="warda-legal-table">
          <thead>
            <tr>
              {T.table3head.map((h, i) => (
                <th key={i}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {T.table3.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>{renderRich(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>{T.h4}</h2>
      <p>{T.p4a}</p>
      <ul>
        {T.list4.map((item, i) => (
          <li key={i}>{renderRich(item, vars)}</li>
        ))}
      </ul>
      <p>
        <em>{T.p4b}</em>
      </p>

      <h2>{T.h5}</h2>
      <p>{renderRich(T.p5a)}</p>

      <h2>{T.h6}</h2>
      <div className="warda-legal-table-wrap">
        <table className="warda-legal-table">
          <thead>
            <tr>
              {T.table6head.map((h, i) => (
                <th key={i}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {T.table6.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>{renderRich(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>{T.h7}</h2>
      <p>{T.p7a}</p>
      <ul>
        {T.list7.map((item, i) => (
          <li key={i}>{renderRich(item)}</li>
        ))}
      </ul>
      <p>
        {T.p7b1}
        <Link to="/profile">{T.profileLink}</Link>
        {T.p7b2}
        <strong>{OPERATOR_CONFIG.privacyEmail}</strong>
        {T.p7b3}
      </p>

      <h2>{T.h8}</h2>
      <p>
        {T.p8a1}
        <button
          type="button"
          className="warda-legal-inline-link"
          onClick={openCookieSettings}
        >
          {T.cookieSettings}
        </button>
        {T.p8a2}
        {OPERATOR_CONFIG.privacyEmail}
        {T.p8a3}
      </p>

      <h2>{T.h9}</h2>
      <p>{T.p9a}</p>
      <div className="warda-legal-card">
        <p>
          <strong>{T.cpdp}</strong>
          <br />
          {T.website}{" "}
          <a
            href="https://cpdp.bg/"
            target="_blank"
            rel="noopener noreferrer"
          >
            https://cpdp.bg/
          </a>
        </p>
      </div>

      <h2>{T.h10}</h2>
      <p>{T.p10a}</p>

      <h2>{T.h11}</h2>
      <p>{renderRich(T.p11a)}</p>

      <h2>{T.h12}</h2>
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
  const { language } = useLanguage();
  const T = legalText(language, "cookies");
  const common = legalCommon(language);
  const vars = { tradingName: OPERATOR_CONFIG.tradingName, provider: OPERATOR_CONFIG.paymentProviderName };
  return (
    <>
      <p>
        <strong>{common.version}</strong> {meta.version}
        <br />
        <strong>{common.lastUpdated}</strong> {meta.lastUpdated}
      </p>

      <h2>{T.h1}</h2>
      <p>{renderRich(T.p1a, vars)}</p>

      <h2>{T.h2}</h2>
      <div className="warda-legal-table-wrap">
        <table className="warda-legal-table">
          <thead>
            <tr>
              {T.table2head.map((h, i) => (
                <th key={i}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {T.table2.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>{renderRich(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>{T.h3}</h2>
      <div className="warda-legal-table-wrap">
        <table className="warda-legal-table">
          <thead>
            <tr>
              {T.table3head.map((h, i) => (
                <th key={i}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {T.table3.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>{renderRich(cell, vars)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>{T.h4}</h2>
      <p>
        {T.p4a1}
        <button
          type="button"
          className="warda-legal-inline-link"
          onClick={openCookieSettings}
        >
          {T.cookieSettings}
        </button>
        {T.p4a2}
      </p>

      <h2>{T.h5}</h2>
      <p>{T.p5a}</p>

      <h2>{T.h6}</h2>
      <p>
        {T.p6a}
        <strong>{OPERATOR_CONFIG.privacyEmail}</strong>.
      </p>
    </>
  );
}

function ReturnsRefundsContent({ meta }) {
  const { language } = useLanguage();
  const T = legalText(language, "returns");
  const common = legalCommon(language);
  return (
    <>
      <p>
        <strong>{common.version}</strong> {meta.version}
        <br />
        <strong>{common.lastUpdated}</strong> {meta.lastUpdated}
      </p>

      <h2>{T.h1}</h2>
      <p>
        {T.p1a1}
        <strong>{T.days14cal}</strong>
        {T.p1a2}
      </p>
      <p>{T.p1b}</p>
      <p>{T.p1c}</p>
      <div className="warda-legal-card">
        <p>
          <strong>{T.recipient}</strong> {OPERATOR_CONFIG.legalName} (
          {OPERATOR_CONFIG.tradingName})
          <br />
          <strong>{T.email}</strong> {OPERATOR_CONFIG.returnsEmail}
          <br />
          <strong>{T.postalAddress}</strong> {OPERATOR_CONFIG.postalAddress}
          <br />
          <strong>{T.telephone}</strong> {OPERATOR_CONFIG.phone}
        </p>
      </div>

      <h2>{T.h2}</h2>
      <p>
        {T.p2a1}
        <strong>{T.days14}</strong>
        {T.p2a2}
      </p>
      <p>{renderRich(T.p2b)}</p>
      <p>{T.p2c}</p>

      <h2>{T.h3}</h2>
      <p>
        {T.p3a1}
        <strong>{T.not}</strong>
        {T.p3a2}
        <strong>{T.only}</strong>
        {T.p3a3}
        <strong>{T.unsealedAfter}</strong>
        {T.p3a4}
      </p>
      <ul>
        <li>{T.list3[0]}</li>
        <li>{T.list3[1]}</li>
        <li>
          {T.list3[2]}
          <strong>{T.never}</strong>
          {T.list3b}
        </li>
      </ul>

      <h2>{T.h4}</h2>
      <p>
        {T.p4a1}
        <strong>{T.days14}</strong>
        {T.p4a2}
      </p>
      <p>{T.p4b}</p>

      <h2>{T.h5}</h2>
      <p>
        {T.p5a1}
        <strong>{T.guarantee}</strong>
        {T.p5a2}
        <strong>{OPERATOR_CONFIG.returnsEmail}</strong>
        {T.p5a3}
      </p>

      <div className="warda-legal-card">
        <h2>Exercise your right of withdrawal online</h2>
        <p>You may submit a withdrawal statement without giving a reason. The online form is an additional way to contact us and does not limit other valid ways to exercise your rights.</p>
        <p>
          <Link className="warda-legal-action-btn" to="/orders/returns?type=withdrawal">
            Exercise my right of withdrawal
          </Link>{" "}
          <Link className="warda-legal-action-btn warda-legal-action-btn--secondary" to="/returns/guest">
            Continue as a guest customer
          </Link>
        </p>
      </div>

      <ModelWithdrawalFormBlock />
    </>
  );
}

function ShippingContent({ meta }) {
  const { language } = useLanguage();
  const T = legalText(language, "shipping");
  const common = legalCommon(language);
  return (
    <>
      <p>
        <strong>{common.version}</strong> {meta.version}
        <br />
        <strong>{common.lastUpdated}</strong> {meta.lastUpdated}
      </p>

      <div className="warda-legal-card" role="note">
        <p>
          <strong>{T.noticeStrong}</strong>{" "}
          {OPERATOR_CONFIG.shippingContractStatus}
        </p>
      </div>

      <h2>{T.h1}</h2>
      <p>{T.p1a}</p>
      <ul>
        <li>{renderRich(T.list1[0])}</li>
        <li>{renderRich(T.list1[1])}</li>
        <li>{renderRich(T.list1[2])}</li>
      </ul>
      <p>
        {T.p1b1}
        <strong>{T.disabled}</strong>
        {T.p1b2}
      </p>

      <h2>{T.h2}</h2>
      <p>
        {T.p2a1}
        <strong>Econt</strong>
        {T.p2a2}
        <strong>Speedy</strong>
        {T.p2a3}
      </p>
      <p>{T.p2b}</p>

      <h2>{T.h3}</h2>
      <p>{T.p3a}</p>
      <p>{T.p3b}</p>

      <h2>{T.h4}</h2>
      <p>
        {T.p4a1}
        <strong>{OPERATOR_CONFIG.contactEmail}</strong>
        {T.p4a2}
      </p>

      <h2>{T.h5}</h2>
      <p>
        Email: {OPERATOR_CONFIG.contactEmail}
        <br />
        Telephone: {OPERATOR_CONFIG.phone}
      </p>
    </>
  );
}

function LegalInformationContent({ meta }) {
  const { language } = useLanguage();
  const T = legalText(language, "legalInfo");
  const common = legalCommon(language);
  return (
    <>
      <p>
        <strong>{common.version}</strong> {meta.version}
        <br />
        <strong>{common.lastUpdated}</strong> {meta.lastUpdated}
      </p>

      <h2>{T.h1}</h2>
      <p>
        {T.p1a1}
        {OPERATOR_CONFIG.tradingName}
        {T.p1a2}
      </p>
      <div className="warda-legal-card">
        <ul>
          <li>
            <strong>{T.fullLegalName}</strong>{" "}
            {OPERATOR_CONFIG.legalName}
          </li>
          <li>
            <strong>{T.legalStatus}</strong> {OPERATOR_CONFIG.legalForm}
          </li>
          <li>
            <strong>{T.address}</strong> {OPERATOR_CONFIG.postalAddress}
          </li>
          <li>
            <strong>{T.emailAddress}</strong> {OPERATOR_CONFIG.contactEmail}
          </li>
          <li>
            <strong>{T.telephone}</strong> {OPERATOR_CONFIG.phone}
          </li>
        </ul>
      </div>
      <p>{OPERATOR_CONFIG.postalAddressNote}</p>

      <h2>{T.h2}</h2>
      <ul>
        <li>
          <strong>{T.commercialRegister}</strong>{" "}
          {OPERATOR_CONFIG.commercialRegister}
        </li>
        <li>
          <strong>{T.regNumber}</strong>{" "}
          {OPERATOR_CONFIG.registrationNumber}
        </li>
        <li>
          <strong>{T.nra}</strong>{" "}
          {OPERATOR_CONFIG.nraEshopRegistration}
        </li>
      </ul>

      <h2>{T.h3}</h2>
      <ul>
        <li>
          <strong>{T.vatNumber}</strong>{" "}
          {OPERATOR_CONFIG.vatNumber}
        </li>
      </ul>
      <p>{T.p3a}</p>

      <h2>{T.h4}</h2>
      <ul>
        <li>
          <strong>{T.consumerProtection}</strong> {T.kzp} —{" "}
          <a href="https://kzp.bg/" target="_blank" rel="noopener noreferrer">
            https://kzp.bg/
          </a>
        </li>
        <li>
          <strong>{T.dataProtection}</strong> {T.cpdp} —{" "}
          <a href="https://cpdp.bg/" target="_blank" rel="noopener noreferrer">
            https://cpdp.bg/
          </a>
        </li>
      </ul>

      <h2>{T.h5}</h2>
      <ul>
        <li>
          <Link to="/terms">{T.relatedTerms}</Link>
        </li>
        <li>
          <Link to="/privacy-policy">{T.relatedPrivacy}</Link>
        </li>
        <li>
          <Link to="/cookie-policy">{T.relatedCookie}</Link>
        </li>
        <li>
          <Link to="/returns-refunds">{T.relatedReturns}</Link>
        </li>
        <li>
          <Link to="/shipping">{T.relatedShipping}</Link>
        </li>
        <li>
          <Link to="/contact">{T.relatedContact}</Link>
        </li>
      </ul>
    </>
  );
}

function ContactLegalContent({ meta }) {
  const { language } = useLanguage();
  const T = legalText(language, "contact");
  const common = legalCommon(language);
  return (
    <>
      <p>
        <strong>{common.version}</strong> {meta.version}
        <br />
        <strong>{common.lastUpdated}</strong> {meta.lastUpdated}
      </p>

      <h2>{T.h1}</h2>
      <p>{T.p1a}</p>
      <div className="warda-legal-card">
        <p>
          <strong>{T.operator}</strong> {OPERATOR_CONFIG.legalName} (
          {OPERATOR_CONFIG.tradingName})
          <br />
          <strong>{T.email}</strong> {OPERATOR_CONFIG.contactEmail}
          <br />
          <strong>{T.telephone}</strong> {OPERATOR_CONFIG.phone}
          <br />
          <strong>{T.postalAddress}</strong> {OPERATOR_CONFIG.postalAddress}
          <br />
          <strong>{T.supportAvailability}</strong> {OPERATOR_CONFIG.workingHours}
        </p>
      </div>
      <p>{T.p1b}</p>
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
  const { language } = useLanguage();
  const meta =
    LEGAL_PAGE_REGISTRY.find((p) => p.slug === slug) || LEGAL_PAGE_REGISTRY[0];
  const ContentComponent = CONTENT_MAP[meta.slug] || TermsContent;
  const navLabels = LEGAL_NAV_LABELS[language] || LEGAL_NAV_LABELS.en;
  const pageTitle = navLabels[meta.slug] || meta.title;

  return (
    <div className="warda-legal-page container">
      <div className="warda-legal-layout">
        <aside className="warda-legal-sidebar">
          <LegalNavSidebar currentSlug={meta.slug} />
        </aside>

        <article className="warda-legal-article">
          <h1 className="warda-legal-title">{pageTitle}</h1>
          <DraftStatusBanner meta={meta} />
          <div className="warda-legal-body">
            <ContentComponent meta={meta} />
          </div>
        </article>
      </div>
    </div>
  );
}
