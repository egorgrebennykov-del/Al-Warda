import { useEffect, useMemo, useRef, useState } from "react";
import { LanguageContext } from "./languageContext";
import { DEFAULT_LANGUAGE, getBundledTranslation, loadTranslation } from "./translations";
import { useAuth } from "./AuthContext";

const STORAGE_KEY = "warda_language";
const MANUAL_FLAG_KEY = "warda_language_manual";
const LANGUAGE_CODES = ["ru", "en", "hu", "bg", "el", "ro"];
let languagePreferenceSync = Promise.resolve();

function syncSavedLanguage(userId, language) {
  languagePreferenceSync = languagePreferenceSync.catch(() => {}).then(async () => {
    const result = await fetch("/api/auth/language-preference", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, language }),
    });
    if (!result.ok) {
      const payload = await result.json().catch(() => ({}));
      throw new Error(payload.error || "Could not save your email language preference");
    }
  });
  return languagePreferenceSync;
}

export const COUNTRY_TO_LANGUAGE = {
  HU: "hu",
  RO: "ro",
  BG: "bg",
  GR: "el",
};

export function resolveLanguageFromCountry(countryCode) {
  const code = String(countryCode || "").trim().toUpperCase();
  return COUNTRY_TO_LANGUAGE[code] || DEFAULT_LANGUAGE;
}

function resolveLanguageFromBrowser() {
  if (typeof navigator === "undefined") return null;
  const langs = Array.isArray(navigator.languages) && navigator.languages.length > 0
    ? navigator.languages
    : [navigator.language];
  for (const raw of langs) {
    const base = String(raw || "").trim().toLowerCase().slice(0, 2);
    if (LANGUAGE_CODES.includes(base)) return base;
  }
  return null;
}

function getInjectedGeoCountry() {
  if (typeof window === "undefined") return "";
  const raw = window.__WARDA_GEO_COUNTRY__;
  return typeof raw === "string" && /^[A-Z]{2}$/i.test(raw.trim())
    ? raw.trim().toUpperCase()
    : "";
}

function getManualLanguagePreference() {
  if (typeof window === "undefined") return null;
  try {
    // Only treat stored language as explicit user override when manually selected
    if (window.localStorage.getItem(MANUAL_FLAG_KEY) !== "1") return null;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (LANGUAGE_CODES.includes(saved)) return saved;
  } catch {
    // Ignore localStorage errors
  }
  return null;
}

export function getInitialLanguage() {
  const manual = getManualLanguagePreference();
  if (manual) return manual;
  const injectedCountry = getInjectedGeoCountry();
  if (injectedCountry && COUNTRY_TO_LANGUAGE[injectedCountry]) {
    return COUNTRY_TO_LANGUAGE[injectedCountry];
  }
  return DEFAULT_LANGUAGE;
}

let geoCountryPromise = null;
function fetchVisitorCountry() {
  if (typeof window === "undefined") return Promise.resolve("");
  const injected = getInjectedGeoCountry();
  if (injected) return Promise.resolve(injected);
  if (!geoCountryPromise) {
    geoCountryPromise = fetch("/api/geo", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => String(data?.country || "").trim().toUpperCase())
      .catch(() => "");
  }
  return geoCountryPromise;
}

export default function LanguageProvider({ children, initialLanguage, initialDict }) {
  const { user } = useAuth();
  const hasExplicitPrefRef = useRef(Boolean(initialLanguage || getManualLanguagePreference()));
  const [language, setLanguageState] = useState(() => initialLanguage || getInitialLanguage());
  const [detectedCountry, setDetectedCountry] = useState(() => getInjectedGeoCountry());
  const [dictionaries, setDictionaries] = useState(() => {
    const dicts = { [DEFAULT_LANGUAGE]: getBundledTranslation(DEFAULT_LANGUAGE) };
    if (initialDict) dicts[initialLanguage || DEFAULT_LANGUAGE] = initialDict;
    return dicts;
  });

  const setLanguage = (nextLang) => {
    hasExplicitPrefRef.current = true;
    setLanguageState(nextLang);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextLang);
      window.localStorage.setItem(MANUAL_FLAG_KEY, "1");
    } catch {
      // Ignore localStorage errors
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    let cancelled = false;
    fetchVisitorCountry().then((country) => {
      if (cancelled) return;
      if (country) setDetectedCountry(country);
      if (!hasExplicitPrefRef.current) {
        const mappedFromCountry = country && COUNTRY_TO_LANGUAGE[country] ? COUNTRY_TO_LANGUAGE[country] : null;
        const detected = mappedFromCountry || resolveLanguageFromBrowser() || DEFAULT_LANGUAGE;
        setLanguageState(detected);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user?.id || !getManualLanguagePreference()) return undefined;
    let cancelled = false;
    syncSavedLanguage(user.id, language)
      .catch((error) => {
        if (!cancelled) console.error("Could not save customer email language preference:", error);
      });
    return () => {
      cancelled = true;
    };
  }, [language, user?.id]);

  useEffect(() => {
    if (dictionaries[language]) return undefined;
    let cancelled = false;
    loadTranslation(language).then((dict) => {
      if (!cancelled) setDictionaries((current) => ({ ...current, [language]: dict }));
    });
    return () => {
      cancelled = true;
    };
  }, [language, dictionaries]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const toggleLanguage = () => {
    hasExplicitPrefRef.current = true;
    setLanguageState((current) => {
      const index = LANGUAGE_CODES.indexOf(current);
      const next = LANGUAGE_CODES[(index + 1) % LANGUAGE_CODES.length];
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
        window.localStorage.setItem(MANUAL_FLAG_KEY, "1");
      } catch {
        // Ignore localStorage errors
      }
      return next;
    });
  };

  const t = useMemo(() => {
    const dict = dictionaries[language] || dictionaries[DEFAULT_LANGUAGE];
    return (key, fallback) => dict?.[key] ?? fallback ?? key;
  }, [language, dictionaries]);

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      toggleLanguage,
      t,
      detectedCountry,
    }),
    [language, t, detectedCountry],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}
