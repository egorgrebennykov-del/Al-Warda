import { useState } from "react";
import { Link } from "react-router";
import { useConfirm } from "../../context/ConfirmContext";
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

export default function PrivacyRightsSection({ profile, onAccountDeleted }) {
  const confirm = useConfirm();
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
      setErrorMsg("Please enter your full name and email address.");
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
        throw new Error(err?.error || "Could not submit privacy request");
      }
      setSubmittedMsg(
        "Your request has been submitted. We may contact you to verify your identity before processing it.",
      );
      setDetails("");
    } catch (err) {
      setErrorMsg(err.message || "Could not submit privacy request");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAccount = async () => {
    const ok = await confirm({
      title: "Delete account",
      message:
        "Are you sure you want to request account deletion? Your account profile will be removed or anonymized, however certain accounting, tax and transaction records may still be retained where required by applicable law.",
      confirmText: "Delete account",
      cancelText: "Cancel",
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
        throw new Error(err?.error || "Could not process account deletion");
      }
      if (onAccountDeleted) onAccountDeleted();
    } catch (err) {
      setErrorMsg(err.message || "Could not process account deletion");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="warda-gdpr-section" aria-label="Account settings and privacy rights">
      <div className="warda-gdpr-tabs" role="tablist">
        <span className="warda-gdpr-tab-label">Personal information</span>
        <Link to="/orders" className="warda-gdpr-tab-link">
          Order history
        </Link>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "privacy"}
          className={`warda-gdpr-tab-btn ${activeTab === "privacy" ? "is-active" : ""}`}
          onClick={() => setActiveTab("privacy")}
        >
          Privacy requests
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "delete"}
          className={`warda-gdpr-tab-btn warda-gdpr-tab-btn--danger ${activeTab === "delete" ? "is-active" : ""}`}
          onClick={() => setActiveTab("delete")}
        >
          Delete account
        </button>
      </div>

      {activeTab === "privacy" && (
        <div className="warda-gdpr-card">
          <h2 className="warda-gdpr-title">Personal Data Request</h2>
          <p className="warda-gdpr-desc">
            You may use this form to request access to, correction of or
            deletion of your personal data, or to exercise another right
            available under data protection law.
          </p>
          <p className="warda-gdpr-note">
            Please note that certain records (such as accounting, tax and
            transaction records) may need to be retained for statutory periods
            under applicable law even if erasure is requested. See our{" "}
            <Link to="/privacy-policy">Privacy Policy</Link>.
          </p>

          <form className="warda-gdpr-form" onSubmit={handlePrivacySubmit}>
            <label>
              Full name
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </label>

            <label>
              Email address associated with your account
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label>
              Request type
              <select
                value={requestType}
                onChange={(e) => setRequestType(e.target.value)}
              >
                {GDPR_REQUEST_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Details of your request
              <textarea
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Provide any relevant details (e.g., fields to correct or order references)..."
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
              {submitting ? "Submitting..." : "Submit privacy request"}
            </button>
          </form>
        </div>
      )}

      {activeTab === "delete" && (
        <div className="warda-gdpr-card warda-gdpr-card--danger">
          <h2 className="warda-gdpr-title">Delete account</h2>
          <p className="warda-gdpr-desc">
            You can request permanent deletion of your Al-Warda account. Some
            accounting, tax and transaction records may still be retained where
            required by applicable legal obligations.
          </p>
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
            {deleting ? "Processing..." : "Delete account"}
          </button>
        </div>
      )}
    </section>
  );
}
