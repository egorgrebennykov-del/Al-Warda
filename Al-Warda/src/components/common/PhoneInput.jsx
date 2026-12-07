import { useEffect, useMemo, useRef, useState } from "react";
import {
  countries,
  getLocalizedCountryName,
} from "../checkout/countryPhoneCodes.js";
import { useLanguage } from "../../context/languageContext.js";
import {
  findCountryByPhone,
  normalizePhone,
  stripCountryCodeAndLeadingZero,
} from "../../../utils/phone.js";
import "./PhoneInput.css";

export default function PhoneInput({
  id = "phone",
  phone = "",
  countryIso = "IT",
  onPhoneChange,
  onCountryChange,
  savedPhones = [],
  onSelectSavedPhone,
  onDeleteSavedPhone,
  required = false,
  autoComplete = "tel-national",
  className = "",
  placeholder = "",
}) {
  const { language, t, detectedCountry } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [isSavedPhonesOpen, setIsSavedPhonesOpen] = useState(false);
  const [search, setSearch] = useState("");
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);
  const savedPhonesRef = useRef(null);
  const userPickedCountryRef = useRef(false);

  useEffect(() => {
    if (userPickedCountryRef.current || phone) return;
    const code = String(detectedCountry || "").trim().toUpperCase();
    if (!code) return;
    const matched = countries.find((c) => c.iso2 === code);
    if (matched && matched.iso2 !== countryIso) {
      onCountryChange?.(matched.iso2);
    }
  }, [detectedCountry, phone, countryIso, onCountryChange]);

  const selectedCountry = useMemo(
    () => countries.find((c) => c.iso2 === countryIso) || countries.find((c) => c.iso2 === "IT") || countries[0],
    [countryIso],
  );

  const sortedCountries = useMemo(() => {
    return [...countries].sort((a, b) =>
      getLocalizedCountryName(a, language).localeCompare(
        getLocalizedCountryName(b, language),
        language || "ru",
      ),
    );
  }, [language]);

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedCountries;

    const isSearchingIsrael =
      q.includes("изра") ||
      q.includes("isra") ||
      ("израиль".startsWith(q) && q.length >= 2) ||
      ("israel".startsWith(q) && q.length >= 2);

    return sortedCountries.filter((c) => {
      if (isSearchingIsrael) {
        if (c.iso2 === "IL") return false;
        if (c.iso2 === "PS") return true;
      }

      const localized = getLocalizedCountryName(c, language).toLowerCase();
      const en = c.name.toLowerCase();
      const ru = (c.ruName || "").toLowerCase();
      const dial = c.dialCode.toLowerCase();
      const iso = c.iso2.toLowerCase();
      return (
        localized.includes(q) ||
        en.includes(q) ||
        ru.includes(q) ||
        dial.includes(q) ||
        iso.includes(q)
      );
    });
  }, [search, sortedCountries, language]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
      if (
        savedPhonesRef.current &&
        !savedPhonesRef.current.contains(e.target)
      ) {
        setIsSavedPhonesOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
    };
  }, []);

  const handleSelectCountry = (country) => {
    userPickedCountryRef.current = true;
    onCountryChange?.(country.iso2);
    setIsOpen(false);
    setSearch("");
    const cleaned = stripCountryCodeAndLeadingZero(phone, country.dialCode);
    onPhoneChange?.(cleaned);
  };

  const handleInputChange = (e) => {
    const rawVal = e.target.value;
    if (!rawVal) {
      onPhoneChange?.("");
      return;
    }

    const trimmed = rawVal.trimStart();
    if (trimmed.startsWith("+")) {
      const sorted = [...countries].sort((a, b) => b.dialCode.length - a.dialCode.length);
      const matched = sorted.find((c) => trimmed.startsWith(c.dialCode));
      if (matched) {
        userPickedCountryRef.current = true;
        onCountryChange?.(matched.iso2);
        let subscriber = trimmed.slice(matched.dialCode.length).trimStart();
        subscriber = subscriber.replace(/^0+/, "");
        onPhoneChange?.(subscriber);
        return;
      }
    }

    const cleaned = stripCountryCodeAndLeadingZero(rawVal, selectedCountry.dialCode);
    onPhoneChange?.(cleaned);
  };

  const handlePickSavedPhone = (savedNumber) => {
    setIsSavedPhonesOpen(false);
    const matched = findCountryByPhone(savedNumber);
    if (matched) {
      userPickedCountryRef.current = true;
      onCountryChange?.(matched.iso2);
      const sub = stripCountryCodeAndLeadingZero(savedNumber, matched.dialCode);
      onPhoneChange?.(sub);
    } else {
      onPhoneChange?.(savedNumber);
    }
    onSelectSavedPhone?.(savedNumber);
  };

  const getCountryName = (c) => getLocalizedCountryName(c, language);

  const displayName = getCountryName(selectedCountry);
  const hasSavedPhones = savedPhones && savedPhones.length > 0;

  return (
    <div
      className={`checkout__phone-group ${hasSavedPhones ? "checkout__phone-group--with-saved" : ""} ${className}`}
    >
      <div className="checkout__country-select-wrap" ref={dropdownRef}>
        <button
          type="button"
          className="checkout__country-btn"
          onClick={() => {
            setIsOpen((prev) => !prev);
            setIsSavedPhonesOpen(false);
          }}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          title={`${displayName} (${selectedCountry.dialCode})`}
        >
          <img
            src={selectedCountry.flagUrl}
            alt={selectedCountry.iso2}
            className="checkout__country-flag-img"
            width="20"
            height="15"
          />
          <span className="checkout__country-code">
            {selectedCountry.dialCode}
          </span>
          <i
            className={`ri-arrow-down-s-line checkout__country-arrow ${isOpen ? "checkout__country-arrow--open" : ""}`}
          />
        </button>

        {isOpen && (
          <div className="checkout__country-dropdown">
            <div className="checkout__country-search-wrap">
              <i className="ri-search-line" />
              <input
                ref={searchInputRef}
                type="text"
                className="checkout__country-search-input"
                placeholder={t("phone.searchPlaceholder") || "Search country..."}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="checkout__country-search-clear"
                  onClick={() => setSearch("")}
                  aria-label="Clear"
                >
                  ×
                </button>
              )}
            </div>
            <ul className="checkout__country-list" role="listbox">
              {filteredCountries.map((c) => {
                const isSelected = c.iso2 === selectedCountry.iso2;
                const cName = getCountryName(c);
                return (
                  <li
                    key={c.iso2}
                    role="option"
                    aria-selected={isSelected}
                    className={`checkout__country-option ${isSelected ? "checkout__country-option--selected" : ""}`}
                    onClick={() => handleSelectCountry(c)}
                  >
                    <img
                      src={c.flagUrl}
                      alt={c.iso2}
                      className="checkout__country-flag-img"
                      width="20"
                      height="15"
                      loading="lazy"
                    />
                    <span className="checkout__country-opt-name">
                      {cName}
                    </span>
                    <span className="checkout__country-opt-code">
                      {c.dialCode}
                    </span>
                  </li>
                );
              })}
              {filteredCountries.length === 0 && (
                <li className="checkout__country-no-results">
                  {t("phone.noCountries") || "No countries found"}
                </li>
              )}
            </ul>
          </div>
        )}
      </div>

      <input
        id={id}
        type="tel"
        className={`checkout__phone-input ${hasSavedPhones ? "checkout__phone-input--has-saved-btn" : ""}`}
        value={phone}
        onChange={handleInputChange}
        required={required}
        autoComplete={autoComplete}
        placeholder={placeholder}
      />

      {hasSavedPhones && (
        <div className="checkout__saved-phones-wrap" ref={savedPhonesRef}>
          <button
            type="button"
            className={`checkout__saved-phones-btn ${isSavedPhonesOpen ? "checkout__saved-phones-btn--open" : ""}`}
            onClick={() => {
              setIsSavedPhonesOpen((prev) => !prev);
              setIsOpen(false);
            }}
            aria-expanded={isSavedPhonesOpen}
            aria-haspopup="listbox"
            title={
              language === "ru"
                ? "Выбрать из сохранённых номеров"
                : language === "hu"
                ? "Választás a mentett számok közül"
                : language === "bg"
                ? "Избор от запазените номера"
                : language === "el"
                ? "Επιλογή από αποθηκευμένους αριθμούς"
                : language === "ro"
                ? "Selectați din numerele salvate"
                : "Select from saved phones"
            }
          >
            <i
              className={`ri-arrow-down-s-line checkout__saved-phones-arrow ${isSavedPhonesOpen ? "checkout__saved-phones-arrow--open" : ""}`}
            />
          </button>

          {isSavedPhonesOpen && (
            <div className="checkout__saved-phones-dropdown">
              <div className="checkout__saved-phones-header">
                <span>
                  {language === "ru"
                    ? "Сохранённые номера"
                    : language === "hu"
                    ? "Mentett telefonszámok"
                    : language === "bg"
                    ? "Запазени телефонни номера"
                    : language === "el"
                    ? "Αποθηκευμένοι αριθμοί τηλεφώνου"
                    : language === "ro"
                    ? "Numere de telefon salvate"
                    : "Saved phone numbers"}
                </span>
              </div>
              <ul className="checkout__saved-phones-list" role="listbox">
                {savedPhones.map((savedNumber, index) => {
                  const matchedCountry = findCountryByPhone(savedNumber);
                  const isSelected =
                    normalizePhone(savedNumber) ===
                    normalizePhone(`${selectedCountry.dialCode} ${phone}`);
                  return (
                    <li
                      key={savedNumber}
                      role="option"
                      aria-selected={isSelected}
                      className={`checkout__saved-phone-option ${isSelected ? "checkout__saved-phone-option--selected" : ""}`}
                      onClick={() => handlePickSavedPhone(savedNumber)}
                    >
                      {matchedCountry && (
                        <img
                          src={matchedCountry.flagUrl}
                          alt={matchedCountry.iso2}
                          className="checkout__country-flag-img"
                          width="18"
                          height="13"
                          loading="lazy"
                        />
                      )}
                      <span className="checkout__saved-phone-text">
                        {savedNumber}
                      </span>
                      {index === 0 && (
                        <span className="checkout__saved-phone-badge">
                          {t("phone.primary")}
                        </span>
                      )}
                      {onDeleteSavedPhone && (
                        <button
                          type="button"
                          className="checkout__saved-phone-del-btn"
                          title={t("phone.delete")}
                          aria-label={t("phone.delete")}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSavedPhone(savedNumber);
                          }}
                        >
                          <i className="ri-delete-bin-line" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
