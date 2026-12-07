import { Link } from "react-router";
import { isLoggedIn } from "../../../utils/auth";
import { useLanguage } from "../../context/languageContext";
import { openCookieSettings } from "../../utils/cookieConsent";
import { STORE_CONTACT_CONFIG } from "../../data/contactConfig";
import CriticalIcon from "../common/CriticalIcon";
import "./Footer.css";

export default function Footer() {
  const { t } = useLanguage();
  const accountPath = isLoggedIn() ? "/profile" : "/login";
  const accountLabel = isLoggedIn() ? t("footer.myProfile") : t("footer.signIn");

  return (
    <footer className="footer warda-footer">
      <div className="footer__container container">
        {/* BRAND & EMBLEM COLUMN */}
        <div className="warda-footer__col warda-footer__col--brand">
          <Link to="/" className="footer__brand" aria-label="Al-Warda Parfumes home">
            <img
              src="/assets/img/al-warda-header-logo-mobile.webp"
              srcSet="/assets/img/al-warda-header-logo-mobile.webp 108w, /assets/img/al-warda-header-logo.webp 188w"
              sizes="(max-width: 767px) 34px, 72px"
              alt="Al-Warda Parfumes"
              className="footer__logo-image"
              width="72"
              height="72"
              loading="lazy"
              decoding="async"
            />
            <span className="warda-footer__brand-name">Al-Warda</span>
          </Link>
          <p className="warda-footer__desc">
            {t("footer.brandDesc")}
          </p>

          <div className="warda-footer__badges">
            <span className="warda-footer__badge">
              <CriticalIcon name="shield-check-line" />
              <span>{t("footer.authentic")}</span>
            </span>
            <span className="warda-footer__badge">
              <CriticalIcon name="truck-line" />
              <span>{t("footer.fastDelivery")}</span>
            </span>
          </div>
        </div>

        {/* COLLECTIONS COLUMN */}
        <div className="warda-footer__col">
          <h4 className="warda-footer__heading">
            {t("footer.collections")}
          </h4>
          <ul className="footer__links">
            <li>
              <Link to="/featured?category=oud" className="footer__link">
                {t("footer.oudAndWoody") || t("footer.oudWoody")}
              </Link>
            </li>
            <li>
              <Link to="/featured?category=gourmand" className="footer__link">
                {t("footer.gourmandAndVanilla") || t("footer.gourmandVanilla")}
              </Link>
            </li>
            <li>
              <Link to="/featured?category=floral" className="footer__link">
                {t("footer.floralAndRose") || t("footer.floralRose")}
              </Link>
            </li>
            <li>
              <Link to="/featured?category=fresh" className="footer__link">
                {t("footer.freshAndAquatic") || t("footer.freshAquatic")}
              </Link>
            </li>
            <li>
              <Link to="/featured?brand=Lattafa,Armaf,Amouage,Arabian Oud" className="footer__link">
                {t("footer.featuredBrands")}
              </Link>
            </li>
            <li>
              <Link to="/sets" className="footer__link">
                {t("footer.tryAndDiscover")}
              </Link>
            </li>
            <li>
              <Link to="/featured" className="footer__link warda-footer__collection-link">
                {t("footer.allFragrances")} →
              </Link>
            </li>
          </ul>
        </div>

        {/* NAVIGATION & SERVICE COLUMN */}
        <div className="warda-footer__col">
          <h4 className="warda-footer__heading">
            {t("footer.service")}
          </h4>
          <ul className="footer__links">
            <li>
              <Link to="/" className="footer__link">
                {t("footer.home")}
              </Link>
            </li>
            <li>
              <Link to="/about" className="footer__link">
                {t("footer.aboutWarda")}
              </Link>
            </li>
            <li>
              <Link to="/contacts" className="footer__link">
                {t("footer.contactBoutique") || t("footer.contactsBoutique")}
              </Link>
            </li>
            <li>
              <Link to="/orders" className="footer__link">
                {t("footer.trackOrder")}
              </Link>
            </li>
            <li>
              <Link to="/cart" className="footer__link">
                {t("footer.shoppingBag")}
              </Link>
            </li>
            <li>
              <Link to={accountPath} className="footer__link">
                {accountLabel}
              </Link>
            </li>
          </ul>
        </div>

        {/* CONTACT & PAYMENT COLUMN */}
        <div className="warda-footer__col">
          <h4 className="warda-footer__heading">
            {t("footer.contact") || t("footer.contacts")}
          </h4>
          <div className="warda-footer__info">
            <span className="warda-footer__info-item">
              <CriticalIcon name="mail-line" />
              {STORE_CONTACT_CONFIG.isConfirmed ? (
                <a href={`mailto:${STORE_CONTACT_CONFIG.email}`}>{STORE_CONTACT_CONFIG.email}</a>
              ) : (
                <Link to="/contact">{STORE_CONTACT_CONFIG.email}</Link>
              )}
            </span>
            <span className="warda-footer__info-item">
              <CriticalIcon name="phone-line" />
              {STORE_CONTACT_CONFIG.isConfirmed ? (
                <a href={`tel:${STORE_CONTACT_CONFIG.phone}`}>{STORE_CONTACT_CONFIG.phone}</a>
              ) : (
                <Link to="/contact">{STORE_CONTACT_CONFIG.phone}</Link>
              )}
            </span>
            <span className="warda-footer__info-item">
              <CriticalIcon name="map-pin-line" />
              <span>{STORE_CONTACT_CONFIG.postalAddress}</span>
            </span>
          </div>

          <div className="warda-footer__payment-section">
            <span className="warda-footer__payment-title">
              {t("footer.acceptedPayments") || t("footer.payments")}
            </span>
            <div className="warda-footer__payment-icons">
              <span className="warda-payment-pill">PayPal</span>
            </div>
          </div>
        </div>
      </div>

      <nav className="footer__legal-bar container" aria-label="Legal and compliance links">
        <Link to="/terms" className="footer__legal-link">{t("footer.terms", "Terms and Conditions")}</Link>
        <Link to="/privacy-policy" className="footer__legal-link">{t("footer.privacyPolicy", "Privacy Policy")}</Link>
        <Link to="/cookie-policy" className="footer__legal-link">{t("footer.cookiePolicy", "Cookie Policy")}</Link>
        <Link to="/returns-refunds" className="footer__legal-link">{t("footer.returnsRefunds", "Returns and Refunds")}</Link>
        <Link to="/shipping" className="footer__legal-link">{t("footer.shippingDelivery", "Shipping and Delivery")}</Link>
        <Link to="/legal-information" className="footer__legal-link">{t("footer.legalInfo", "Legal Information")}</Link>
        <Link to="/contact" className="footer__legal-link">
          {(() => {
            const raw = t("footer.contact", "Contact");
            return raw === raw.toUpperCase() && raw.length > 2
              ? raw.charAt(0) + raw.slice(1).toLowerCase()
              : raw;
          })()}
        </Link>
        <button
          type="button"
          className="footer__legal-link footer__cookie-settings-btn"
          onClick={openCookieSettings}
        >
          {t("footer.cookieSettings", "Cookie Settings")}
        </button>
      </nav>

      <div className="footer__bottom container">
        <span className="footer__copy">
          © {new Date().getFullYear()} Al-Warda Parfumes. {t("footer.allRights")}
        </span>
        <span className="footer__tagline">
          ✦ Timeless Arabian Luxury Fragrances ✦
        </span>
      </div>
    </footer>
  );
}
