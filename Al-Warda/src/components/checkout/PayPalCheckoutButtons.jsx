import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../context/languageContext";

const PAYPAL_SDK_SCRIPT_ID = "warda-paypal-js-sdk";

const PAYPAL_SDK_LOCALE_MAP = {
  en: "en_US",
  ru: "ru_RU",
  ro: "ro_RO",
  bg: "bg_BG",
  hu: "hu_HU",
  el: "el_GR",
};

function resolvePayPalSdkLocale(language = "en") {
  const key = String(language || "en").trim().toLowerCase().slice(0, 2);
  return PAYPAL_SDK_LOCALE_MAP[key] || "en_US";
}

function loadPayPalSdk(clientId, currency = "EUR", sdkLocale = "en_US") {
  if (typeof window === "undefined" || !clientId) {
    return Promise.reject(new Error("PayPal Client ID is missing"));
  }
  const existing = document.getElementById(PAYPAL_SDK_SCRIPT_ID);
  if (
    existing &&
    existing.dataset.clientId === clientId &&
    existing.dataset.currency === currency &&
    existing.dataset.locale === sdkLocale &&
    window.paypal &&
    typeof window.paypal.Buttons === "function"
  ) {
    return Promise.resolve(window.paypal);
  }
  return new Promise((resolve, reject) => {
    if (existing) {
      if (
        existing.dataset.clientId === clientId &&
        existing.dataset.currency === currency &&
        existing.dataset.locale === sdkLocale
      ) {
        existing.addEventListener("load", () => resolve(window.paypal), { once: true });
        existing.addEventListener("error", () => reject(new Error("Failed to load PayPal SDK")), { once: true });
        return;
      }
      // Client ID or locale switched: reload SDK cleanly
      existing.remove();
      try {
        delete window.paypal;
      } catch {
        window.paypal = undefined;
      }
    }
    const script = document.createElement("script");
    script.id = PAYPAL_SDK_SCRIPT_ID;
    script.dataset.clientId = clientId;
    script.dataset.currency = currency;
    script.dataset.locale = sdkLocale;
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=${encodeURIComponent(currency)}&intent=capture&locale=${encodeURIComponent(sdkLocale)}`;
    script.async = true;
    script.onload = () => {
      if (window.paypal && typeof window.paypal.Buttons === "function") {
        resolve(window.paypal);
      } else {
        reject(new Error("PayPal SDK loaded without Buttons API"));
      }
    };
    script.onerror = () => reject(new Error("Could not load PayPal Checkout SDK"));
    document.head.appendChild(script);
  });
}

export default function PayPalCheckoutButtons({
  clientId,
  currency = "EUR",
  language = "en",
  disabled = false,
  buildOrderPayload,
  onPaymentCaptured,
  onPaymentCancelled,
  onPaymentError,
}) {
  const { t } = useLanguage();
  const sdkLocale = resolvePayPalSdkLocale(language);
  const containerRef = useRef(null);
  const [sdkError, setSdkError] = useState("");
  const [loadingSdk, setLoadingSdk] = useState(true);
  const [statusMessage, setStatusMessage] = useState("");
  const latestPropsRef = useRef({
    buildOrderPayload,
    onPaymentCaptured,
    onPaymentCancelled,
    onPaymentError,
  });
  latestPropsRef.current = {
    buildOrderPayload,
    onPaymentCaptured,
    onPaymentCancelled,
    onPaymentError,
  };

  useEffect(() => {
    if (!clientId || disabled) return undefined;
    let cancelled = false;
    let buttonsInstance = null;
    setLoadingSdk(true);
    setSdkError("");

    loadPayPalSdk(clientId, currency, sdkLocale)
      .then((paypal) => {
        if (cancelled || !containerRef.current) return;
        setLoadingSdk(false);
        containerRef.current.innerHTML = "";

        buttonsInstance = paypal.Buttons({
          style: {
            layout: "vertical",
            color: "gold",
            shape: "rect",
            label: "paypal",
          },
          createOrder: async () => {
            setStatusMessage("");
            const payload = latestPropsRef.current.buildOrderPayload();
            const res = await fetch("/api/payments/paypal/create-order", {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data?.paypalOrderId) {
              const msg = data?.error || "Could not initialize PayPal order";
              setStatusMessage(msg);
              throw new Error(msg);
            }
            return data.paypalOrderId;
          },
          onApprove: async (data) => {
            setStatusMessage(t("checkout.paypalConfirming", "Confirming your PayPal payment..."));
            const res = await fetch("/api/payments/paypal/capture-order", {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ paypalOrderId: data.orderID }),
            });
            const captureData = await res.json().catch(() => null);
            const isAcceptedStatus =
              captureData?.order?.paymentStatus === "payment_received" ||
              captureData?.order?.paymentStatus === "payment_pending";
            if (!res.ok || !captureData?.order || !isAcceptedStatus) {
              const msg = captureData?.error || "Payment capture could not be verified. You can retry safely.";
              setStatusMessage(msg);
              latestPropsRef.current.onPaymentError?.(msg);
              return;
            }
            setStatusMessage("");
            latestPropsRef.current.onPaymentCaptured?.(captureData.order);
          },
          onCancel: async (data) => {
            setStatusMessage(
              t(
                "checkout.paypalCancelled",
                "PayPal payment was cancelled. Your cart is preserved — you can retry anytime.",
              ),
            );
            if (data?.orderID) {
              fetch("/api/payments/paypal/cancel-order", {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ paypalOrderId: data.orderID }),
              }).catch(() => {});
            }
            latestPropsRef.current.onPaymentCancelled?.(data?.orderID || null);
          },
          onError: (err) => {
            const msg = err?.message || "PayPal encountered an error. Please try again.";
            setStatusMessage(msg);
            latestPropsRef.current.onPaymentError?.(msg);
          },
        });

        if (buttonsInstance.isEligible()) {
          buttonsInstance.render(containerRef.current);
        } else {
          setSdkError("PayPal Checkout is not eligible in this browser.");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadingSdk(false);
          setSdkError(err?.message || "Could not load PayPal Checkout.");
        }
      });

    return () => {
      cancelled = true;
      if (buttonsInstance && typeof buttonsInstance.close === "function") {
        buttonsInstance.close().catch(() => {});
      }
    };
  }, [clientId, currency, sdkLocale, disabled]);

  if (disabled) {
    return (
      <p className="checkout__payment-note">
        {t(
          "checkout.paypalDisabledHint",
          "Please complete your delivery address and accept the Terms and Conditions to continue with PayPal.",
        )}
      </p>
    );
  }

  return (
    <div className="checkout__paypal-wrap" style={{ marginTop: "0.75rem" }}>
      {loadingSdk && (
        <p className="checkout__payment-note" role="status">
          {t("checkout.paypalLoading", "Loading PayPal Checkout (EUR)...")}
        </p>
      )}
      {sdkError && (
        <div className="checkout__consent-error" role="alert">
          {sdkError}
        </div>
      )}
      {statusMessage && (
        <p className="checkout__payment-note" role="status">
          {statusMessage}
        </p>
      )}
      <div ref={containerRef} />
    </div>
  );
}
