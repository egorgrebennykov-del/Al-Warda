import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  COOKIE_SETTINGS_EVENT,
  acceptAllCookies,
  getCookieConsent,
  rejectOptionalCookies,
  saveCookieConsent,
} from "../../utils/cookieConsent";
import "./CookieConsent.css";

export default function CookieConsent() {
  const [consent, setConsent] = useState(() => getCookieConsent());
  const [showBanner, setShowBanner] = useState(() => getCookieConsent() === null);
  const [showModal, setShowModal] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(
    () => Boolean(getCookieConsent()?.analytics),
  );
  const [marketingEnabled, setMarketingEnabled] = useState(
    () => Boolean(getCookieConsent()?.marketing),
  );
  const [confirmationMsg, setConfirmationMsg] = useState("");

  useEffect(() => {
    const handleOpenSettings = () => {
      const current = getCookieConsent();
      setAnalyticsEnabled(Boolean(current?.analytics));
      setMarketingEnabled(Boolean(current?.marketing));
      setConfirmationMsg("");
      setShowModal(true);
    };
    window.addEventListener(COOKIE_SETTINGS_EVENT, handleOpenSettings);
    return () =>
      window.removeEventListener(COOKIE_SETTINGS_EVENT, handleOpenSettings);
  }, []);

  useEffect(() => {
    if (!showModal) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setShowModal(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showModal]);

  const handleAcceptAll = () => {
    const saved = acceptAllCookies();
    setConsent(saved);
    setAnalyticsEnabled(true);
    setMarketingEnabled(true);
    setShowBanner(false);
    setShowModal(false);
    setConfirmationMsg("Your cookie preferences have been saved.");
  };

  const handleRejectOptional = () => {
    const saved = rejectOptionalCookies();
    setConsent(saved);
    setAnalyticsEnabled(false);
    setMarketingEnabled(false);
    setShowBanner(false);
    setShowModal(false);
    setConfirmationMsg("Your cookie preferences have been saved.");
  };

  const handleSavePreferences = () => {
    const saved = saveCookieConsent({
      analytics: analyticsEnabled,
      marketing: marketingEnabled,
      decision: "custom",
    });
    setConsent(saved);
    setShowBanner(false);
    setShowModal(false);
    setConfirmationMsg("Your cookie preferences have been saved.");
  };

  useEffect(() => {
    if (!confirmationMsg) return undefined;
    const timer = setTimeout(() => setConfirmationMsg(""), 4000);
    return () => clearTimeout(timer);
  }, [confirmationMsg]);

  return (
    <>
      {confirmationMsg && (
        <div
          className="warda-cookie-toast"
          role="status"
          aria-live="polite"
        >
          {confirmationMsg}
        </div>
      )}

      {showBanner && !showModal && (
        <aside
          className="warda-cookie-banner"
          role="dialog"
          aria-label="Your privacy matters"
          aria-live="polite"
        >
          <div className="warda-cookie-banner__inner">
            <div className="warda-cookie-banner__text-block">
              <h2 className="warda-cookie-banner__title">Your privacy matters</h2>
              <p className="warda-cookie-banner__desc">
                We use necessary technologies to make our website work. With your
                permission, we would also like to use optional cookies to
                understand how our website is used and improve your shopping
                experience. You can accept all cookies, reject optional cookies
                or manage your preferences.
              </p>
              <div className="warda-cookie-banner__links">
                <Link to="/cookie-policy" className="warda-cookie-link">
                  Cookie Policy
                </Link>
                <span aria-hidden="true">·</span>
                <Link to="/privacy-policy" className="warda-cookie-link">
                  Privacy Policy
                </Link>
              </div>
            </div>

            <div className="warda-cookie-banner__actions">
              <button
                type="button"
                className="warda-cookie-btn warda-cookie-btn--primary"
                onClick={handleAcceptAll}
              >
                Accept all
              </button>
              <button
                type="button"
                className="warda-cookie-btn warda-cookie-btn--primary"
                onClick={handleRejectOptional}
              >
                Reject optional
              </button>
              <button
                type="button"
                className="warda-cookie-btn warda-cookie-btn--secondary"
                onClick={() => {
                  setAnalyticsEnabled(Boolean(consent?.analytics));
                  setMarketingEnabled(Boolean(consent?.marketing));
                  setShowModal(true);
                }}
              >
                Manage preferences
              </button>
            </div>
          </div>
        </aside>
      )}

      {showModal && (
        <div
          className="warda-cookie-modal-backdrop"
          role="presentation"
          onClick={() => setShowModal(false)}
        >
          <div
            className="warda-cookie-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="warda-cookie-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="warda-cookie-modal__header">
              <h2 id="warda-cookie-modal-title" className="warda-cookie-modal__title">
                Cookie preferences
              </h2>
              <button
                type="button"
                className="warda-cookie-modal__close"
                aria-label="Close"
                onClick={() => setShowModal(false)}
              >
                ×
              </button>
            </div>

            <p className="warda-cookie-modal__desc">
              Choose which optional technologies you allow. Necessary
              technologies are always active because they are required for
              essential website functions.
            </p>

            <div className="warda-cookie-categories">
              <div className="warda-cookie-category">
                <div className="warda-cookie-category__header">
                  <strong>Necessary cookies</strong>
                  <span className="warda-cookie-status-pill">Always active</span>
                </div>
                <p className="warda-cookie-category__desc">
                  These technologies are required for essential website
                  functions, such as security, account sessions and shopping
                  cart functionality.
                </p>
              </div>

              <div className="warda-cookie-category">
                <div className="warda-cookie-category__header">
                  <label htmlFor="warda-cookie-analytics">
                    <strong>Analytics cookies</strong>
                  </label>
                  <input
                    id="warda-cookie-analytics"
                    type="checkbox"
                    className="warda-cookie-toggle"
                    checked={analyticsEnabled}
                    onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                  />
                </div>
                <p className="warda-cookie-category__desc">
                  These technologies help us understand how visitors use our
                  website and improve its performance.
                </p>
              </div>

              <div className="warda-cookie-category">
                <div className="warda-cookie-category__header">
                  <label htmlFor="warda-cookie-marketing">
                    <strong>Marketing cookies</strong>
                  </label>
                  <input
                    id="warda-cookie-marketing"
                    type="checkbox"
                    className="warda-cookie-toggle"
                    checked={marketingEnabled}
                    onChange={(e) => setMarketingEnabled(e.target.checked)}
                  />
                </div>
                <p className="warda-cookie-category__desc">
                  These technologies may be used to measure advertising
                  effectiveness or support relevant marketing.
                </p>
              </div>
            </div>

            <div className="warda-cookie-modal__links">
              <Link
                to="/cookie-policy"
                className="warda-cookie-link"
                onClick={() => setShowModal(false)}
              >
                Cookie Policy
              </Link>
              <span aria-hidden="true">·</span>
              <Link
                to="/privacy-policy"
                className="warda-cookie-link"
                onClick={() => setShowModal(false)}
              >
                Privacy Policy
              </Link>
            </div>

            <div className="warda-cookie-modal__actions">
              <button
                type="button"
                className="warda-cookie-btn warda-cookie-btn--primary"
                onClick={handleSavePreferences}
              >
                Save my preferences
              </button>
              <button
                type="button"
                className="warda-cookie-btn warda-cookie-btn--primary"
                onClick={handleAcceptAll}
              >
                Accept all
              </button>
              <button
                type="button"
                className="warda-cookie-btn warda-cookie-btn--primary"
                onClick={handleRejectOptional}
              >
                Reject optional
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
