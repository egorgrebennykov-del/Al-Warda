import { useState } from "react";
import { Link } from "react-router";
import { useConfirm } from "../../context/ConfirmContext";
import { useLanguage } from "../../context/languageContext";
import "./PrivacyRightsSection.css";

export const GDPR_REQUEST_TYPES = [
  "Access my personal data",
  "Correct my personal data",
  "Delete my personal data",
  "Restrict processing",
  "Object to processing",
  "Data portability",
  "Withdraw consent",
  "Other privacy request",
];

const GDPR_REQUEST_TYPE_KEYS = [
  "privacyRights.typeAccess",
  "privacyRights.typeCorrect",
  "privacyRights.typeDelete",
  "privacyRights.typeRestrict",
  "privacyRights.typeObject",
  "privacyRights.typePortability",
  "privacyRights.typeWithdraw",
  "privacyRights.typeOther",
];

export default function PrivacyRightsSection({ profile, onAccountDeleted }) {
  const confirm = useConfirm();
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState("privacy");
  const [fullName, setFullName] = useState(
    [profile?.firstName, profile?.lastName].filter(Boolean).join(" "),
  );
  const [email, setEmail] = useState(profile?.email || "");
  const [requestType, setRequestType] = useState(GDPR_REQUEST_TYPES[0]);
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [deleting, setDeleting] = useState(false);

  const handlePrivacySubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmittedMsg("");
    if (!fullName.trim() || !email.trim()) {
      setErrorMsg(t("privacyRights.fillRequired"));
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/gdpr/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: profile?.id || null,
          fullName: fullName.trim(),
          email: email.trim(),
          requestType,
          details: details.trim(),
          submittedAt: new Date().toISOString(),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || t("privacyRights.submitError"));
      }
      setSubmittedMsg(t("privacyRights.submitSuccess"));
      setDetails("");
    } catch (err) {
      setErrorMsg(err.message || t("privacyRights.submitError"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAccount = async () => {
    const ok = await confirm({
      title: t("privacyRights.deleteConfirmTitle"),
      message: t("privacyRights.deleteConfirmMessage"),
      confirmText: t("privacyRights.deleteAccount"),
      cancelText: t("confirm.cancel"),
      type: "danger",
    });
    if (!ok) return;
    setDeleting(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/gdpr/delete-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: profile?.id || null,
          email: profile?.email || "",
          requestedAt: new Date().toISOString(),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || t("privacyRights.deleteError"));
      }
      if (onAccountDeleted) onAccountDeleted();
    } catch (err) {
      setErrorMsg(err.message || t("privacyRights.deleteError"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section
      className="warda-gdpr-section"
      aria-label={t("privacyRights.personalInfo")}
    >
      <div className="warda-gdpr-tabs" role="tablist">
        <span className="warda-gdpr-tab-label">
          {t("privacyRights.personalInfo")}
        </span>
        <Link to="/orders" className="warda-gdpr-tab-link">
          {t("privacyRights.orderHistory")}
        </Link>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "privacy"}
          className={`warda-gdpr-tab-btn ${activeTab === "privacy" ? "is-active" : ""}`}
          onClick={() => setActiveTab("privacy")}
        >
          {t("privacyRights.privacyRequests")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "delete"}
          className={`warda-gdpr-tab-btn warda-gdpr-tab-btn--danger ${activeTab === "delete" ? "is-active" : ""}`}
          onClick={() => setActiveTab("delete")}
        >
          {t("privacyRights.deleteAccount")}
        </button>
      </div>

      {activeTab === "privacy" && (
        <div className="warda-gdpr-card">
          <h2 className="warda-gdpr-title">{t("privacyRights.title")}</h2>
          <p className="warda-gdpr-desc">{t("privacyRights.desc")}</p>
          <p className="warda-gdpr-note">
            {t("privacyRights.noteBefore")}{" "}
            <Link to="/privacy-policy">{t("footer.privacyPolicy")}</Link>.
          </p>

          <form className="warda-gdpr-form" onSubmit={handlePrivacySubmit}>
            <label>
              {t("privacyRights.fullName")}
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </label>

            <label>
              {t("privacyRights.emailLabel")}
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label>
              {t("privacyRights.requestType")}
              <select
                value={requestType}
                onChange={(e) => setRequestType(e.target.value)}
              >
                {GDPR_REQUEST_TYPES.map((type, i) => (
                  <option key={type} value={type}>
                    {t(GDPR_REQUEST_TYPE_KEYS[i])}
                  </option>
                ))}
              </select>
            </label>

            <label>
              {t("privacyRights.detailsLabel")}
              <textarea
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={t("privacyRights.detailsPlaceholder")}
              />
            </label>

            {errorMsg && (
              <div className="warda-gdpr-error" role="alert">
                {errorMsg}
              </div>
            )}
            {submittedMsg && (
              <div className="warda-gdpr-success" role="status">
                {submittedMsg}
              </div>
            )}

            <button
              type="submit"
              className="warda-gdpr-submit-btn"
              disabled={submitting}
            >
              {submitting
                ? t("privacyRights.submitting")
                : t("privacyRights.submit")}
            </button>
          </form>
        </div>
      )}

      {activeTab === "delete" && (
        <div className="warda-gdpr-card warda-gdpr-card--danger">
          <h2 className="warda-gdpr-title">{t("privacyRights.deleteAccount")}</h2>
          <p className="warda-gdpr-desc">{t("privacyRights.deleteDesc")}</p>
          {errorMsg && (
            <div className="warda-gdpr-error" role="alert">
              {errorMsg}
            </div>
          )}
          <button
            type="button"
            className="warda-gdpr-delete-btn"
            disabled={deleting}
            onClick={handleDeleteAccount}
          >
            {deleting
              ? t("privacyRights.processing")
              : t("privacyRights.deleteAccount")}
          </button>
        </div>
      )}
    </section>
  );
}
