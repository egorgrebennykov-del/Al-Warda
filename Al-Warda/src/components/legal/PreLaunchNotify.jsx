import { useState } from "react";
import { Link } from "react-router";
import { trackLead } from "../../utils/tracking";
import { captureUtmFromSearch } from "../../utils/utmAttribution";
import "./PreLaunchNotify.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function PreLaunchNotify() {
  const [mode, setMode] = useState("subscribe"); // "subscribe" | "unsubscribe"
  const [email, setEmail] = useState("");
  const [honeypot, setHoneypot] = useState("");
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
    if (!EMAIL_RE.test(trimmedEmail) || trimmedEmail.length > 254) {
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
      const utm = captureUtmFromSearch(
        typeof window !== "undefined" ? window.location.search : "",
      );

      const payload =
        mode === "subscribe"
          ? {
              email: trimmedEmail,
              website: honeypot,
              launchNotificationConsent: true,
              marketingNewsletterConsent: Boolean(newsletterConsent),
              utm: Object.keys(utm).length > 0 ? utm : undefined,
            }
          : { email: trimmedEmail, website: honeypot };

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
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "-9999px",
              width: "1px",
              height: "1px",
              overflow: "hidden",
            }}
          >
            <label htmlFor="warda-prelaunch-website">Website</label>
            <input
              id="warda-prelaunch-website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>

          <div className="warda-prelaunch__field">
            <label htmlFor="warda-prelaunch-email" className="warda-prelaunch__label">
              Email address
            </label>
            <input
              id="warda-prelaunch-email"
              type="email"
              required
              maxLength={254}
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
                  (required). Your email address and associated pre-launch
                  registration data will be automatically deleted 30 days after
                  submission, unless you unsubscribe earlier.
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
