import { useState } from "react";
import { Link } from "react-router";
import { trackLead } from "../../utils/tracking";
import "./PreLaunchNotify.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function PreLaunchNotify() {
  const [mode, setMode] = useState("subscribe"); // "subscribe" | "unsubscribe"
  const [email, setEmail] = useState("");
  const [launchConsent, setLaunchConsent] = useState(false);
  const [newsletterConsent, setNewsletterConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    const trimmedEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(trimmedEmail)) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }

    if (mode === "subscribe" && !launchConsent) {
      setErrorMsg(
        "Please tick the consent box so we may send your one-time launch notification.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const endpoint =
        mode === "subscribe"
          ? "/api/prelaunch/notify"
          : "/api/prelaunch/unsubscribe";
      const params =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search)
          : new URLSearchParams();
      const utm = {};
      for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content"]) {
        const v = (params.get(k) || "").trim().slice(0, 64);
        if (v) utm[k] = v;
      }

      const payload =
        mode === "subscribe"
          ? {
              email: trimmedEmail,
              launchNotificationConsent: true,
              marketingNewsletterConsent: Boolean(newsletterConsent),
              utm: Object.keys(utm).length > 0 ? utm : undefined,
            }
          : { email: trimmedEmail };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Could not process your request.");
        return;
      }

      if (mode === "subscribe") {
        trackLead({ source: "prelaunch_launch_notification" });
        setSuccessMsg(
          "You are on the launch notification list. No order or payment has been created. You can unsubscribe at any time.",
        );
        setEmail("");
        setLaunchConsent(false);
        setNewsletterConsent(false);
      } else {
        setSuccessMsg(
          "Your unsubscribe request has been recorded. Your email will not receive launch notifications.",
        );
        setEmail("");
      }
    } catch {
      setErrorMsg("Network error. Please try again shortly.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      className="warda-prelaunch container"
      aria-labelledby="warda-prelaunch-heading"
    >
      <div className="warda-prelaunch__card">
        <span className="warda-prelaunch__badge">Pre-Launch Preview</span>
        <h2 id="warda-prelaunch-heading" className="warda-prelaunch__title">
          Get Notified When Al-Warda Launches
        </h2>
        <p className="warda-prelaunch__desc">
          Al-Warda is currently in its pre-launch and demand-testing stage —{" "}
          <strong>commercial orders and payments are not yet being accepted</strong>.
          Leave your email below if you would like a one-time notification when
          our store officially opens. Registering here is{" "}
          <strong>not a purchase or order</strong>.
        </p>

        <div className="warda-prelaunch__tabs" role="tablist" aria-label="Notification options">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "subscribe"}
            className={`warda-prelaunch__tab ${mode === "subscribe" ? "is-active" : ""}`}
            onClick={() => {
              setMode("subscribe");
              setErrorMsg("");
              setSuccessMsg("");
            }}
          >
            Notify me at launch
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "unsubscribe"}
            className={`warda-prelaunch__tab ${mode === "unsubscribe" ? "is-active" : ""}`}
            onClick={() => {
              setMode("unsubscribe");
              setErrorMsg("");
              setSuccessMsg("");
            }}
          >
            Unsubscribe
          </button>
        </div>

        <form className="warda-prelaunch__form" onSubmit={handleSubmit} noValidate>
          <div className="warda-prelaunch__field">
            <label htmlFor="warda-prelaunch-email" className="warda-prelaunch__label">
              Email address
            </label>
            <input
              id="warda-prelaunch-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              className="warda-prelaunch__input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {mode === "subscribe" && (
            <div className="warda-prelaunch__consents">
              <label className="warda-prelaunch__checkbox-label">
                <input
                  type="checkbox"
                  checked={launchConsent}
                  onChange={(e) => setLaunchConsent(e.target.checked)}
                />
                <span>
                  I consent to Al-Warda using my email address solely to send a
                  one-time notification when the online store officially launches
                  (required). My email will be deleted within 30 days after the
                  launch notice or immediately if I unsubscribe.
                </span>
              </label>

              <label className="warda-prelaunch__checkbox-label">
                <input
                  type="checkbox"
                  checked={newsletterConsent}
                  onChange={(e) => setNewsletterConsent(e.target.checked)}
                />
                <span>
                  Optional: I also want to receive occasional promotional
                  updates and new fragrance releases after launch (separate from
                  the one-time launch notice; you can withdraw consent anytime).
                </span>
              </label>
            </div>
          )}

          {errorMsg && (
            <p className="warda-prelaunch__error" role="alert">
              {errorMsg}
            </p>
          )}
          {successMsg && (
            <p className="warda-prelaunch__success" role="status">
              {successMsg}
            </p>
          )}

          <div className="warda-prelaunch__actions">
            <button
              type="submit"
              className="warda-btn warda-prelaunch__submit"
              disabled={submitting}
            >
              {submitting
                ? "Processing..."
                : mode === "subscribe"
                  ? "Notify me at launch"
                  : "Unsubscribe email"}
            </button>
          </div>

          <p className="warda-prelaunch__footnote">
            We store only your email address and consent preferences. Read our{" "}
            <Link to="/privacy-policy" className="warda-prelaunch__link">
              Privacy Policy
            </Link>{" "}
            for your GDPR rights.
          </p>
        </form>
      </div>
    </section>
  );
}
