import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getLocalizedCarrierLabel } from "../../../utils/blazoDelivery";
import "./DeliveryPointModal.css";

const SPEEDY_COUNTRY_IDS = { BG: 100, RO: 642, GR: 300 };

const MODAL_TEXT = {
  bg: {
    titleSpeedyOffice: "Избери офис на Speedy от картата",
    titleSpeedyLocker: "Избери автомат (APT) на Speedy от картата",
    titleEcontOffice: "Избери офис на Econt от картата",
    titleEcontLocker: "Избери Еконтомат от картата",
    tabMap: "Интерактивна карта",
    tabList: "Търсене в списък",
    searchPlaceholder: "Търси по град, адрес или име на офис...",
    loadingPoints: "Зареждане на пунктовете...",
    verifying: "Проверка на избрания пункт със сървъра...",
    verifiedBadge: "Потвърден от куриера",
    selectBtn: "Избери този офис",
    confirmBtn: "Потвърди избора",
    cancelBtn: "Отказ",
    officeIdLabel: "ID / Код",
    hoursLabel: "Работно време",
    emptyList: "Няма намерени пунктове по това търсене.",
    speedyListHint: "За Speedy използвайте интерактивната карта — всички офиси и автомати се зареждат директно от Speedy.",
    chooseHint: "Кликнете върху пункт на картата и натиснете бутона за избор, след което потвърдете долу.",
    closeAria: "Затвори картата",
  },
  ru: {
    titleSpeedyOffice: "Выберите офис Speedy на карте",
    titleSpeedyLocker: "Выберите автомат (APT) Speedy на карте",
    titleEcontOffice: "Выберите офис Econt на карте",
    titleEcontLocker: "Выберите Еконтомат на карте",
    tabMap: "Интерактивная карта",
    tabList: "Поиск по списку",
    searchPlaceholder: "Поиск по городу, адресу или названию офиса...",
    loadingPoints: "Загрузка пунктов доставки...",
    verifying: "Проверка выбранного пункта на сервере...",
    verifiedBadge: "Подтверждено перевозчиком",
    selectBtn: "Выбрать этот офис",
    confirmBtn: "Подтвердить выбор",
    cancelBtn: "Отмена",
    officeIdLabel: "ID / Код",
    hoursLabel: "Время работы",
    emptyList: "Пункты по данному запросу не найдены.",
    speedyListHint: "Для Speedy используйте интерактивную карту — все офисы и автоматы загружаются напрямую из Speedy.",
    chooseHint: "Выберите пункт на карте, затем подтвердите выбор внизу окна.",
    closeAria: "Закрыть карту",
  },
  en: {
    titleSpeedyOffice: "Select a Speedy Office on the Map",
    titleSpeedyLocker: "Select a Speedy Locker (APT) on the Map",
    titleEcontOffice: "Select an Econt Office on the Map",
    titleEcontLocker: "Select an Econtomat Locker on the Map",
    tabMap: "Interactive Map",
    tabList: "Search List",
    searchPlaceholder: "Search by city, street, or office name...",
    loadingPoints: "Loading pickup points...",
    verifying: "Verifying selected point with courier...",
    verifiedBadge: "Verified by courier",
    selectBtn: "Select this office",
    confirmBtn: "Confirm selection",
    cancelBtn: "Cancel",
    officeIdLabel: "ID / Code",
    hoursLabel: "Working hours",
    emptyList: "No pickup points matched your search.",
    speedyListHint: "Use the interactive map for Speedy — all live offices and lockers load directly from Speedy.",
    chooseHint: "Click a pickup point on the map, then confirm your selection below.",
    closeAria: "Close map",
  },
  ro: {
    titleSpeedyOffice: "Selectați un oficiu Speedy pe hartă",
    titleSpeedyLocker: "Selectați un locker Speedy (APT) pe hartă",
    titleEcontOffice: "Selectați un oficiu Econt pe hartă",
    titleEcontLocker: "Selectați un Econtomat pe hartă",
    tabMap: "Hartă interactivă",
    tabList: "Căutare în listă",
    searchPlaceholder: "Căutați după oraș, adresă sau nume...",
    loadingPoints: "Se încarcă punctele de ridicare...",
    verifying: "Se verifică punctul selectat cu curierul...",
    verifiedBadge: "Verificat de curier",
    selectBtn: "Selectează acest oficiu",
    confirmBtn: "Confirmă selecția",
    cancelBtn: "Anulează",
    officeIdLabel: "ID / Cod",
    hoursLabel: "Program",
    emptyList: "Nu s-au găsit puncte de ridicare.",
    speedyListHint: "Folosiți harta interactivă pentru Speedy.",
    chooseHint: "Selectați un punct pe hartă și confirmați mai jos.",
    closeAria: "Închide harta",
  },
  el: {
    titleSpeedyOffice: "Επιλέξτε κατάστημα ACS Courier στον χάρτη",
    titleSpeedyLocker: "Επιλέξτε Locker ACS Courier στον χάρτη",
    titleEcontOffice: "Επιλέξτε κατάστημα Econt στον χάρτη",
    titleEcontLocker: "Επιλέξτε Econtomat στον χάρτη",
    tabMap: "Διαδραστικός χάρτης",
    tabList: "Αναζήτηση στη λίστα",
    searchPlaceholder: "Αναζήτηση πόλης, διεύθυνσης ή καταστήματος...",
    loadingPoints: "Φόρτωση σημείων παραλαβής...",
    verifying: "Επαλήθευση επιλεγμένου σημείου...",
    verifiedBadge: "Επιβεβαιωμένο από τον μεταφορέα",
    selectBtn: "Επιλογή σημείου",
    confirmBtn: "Επιβεβαίωση επιλογής",
    cancelBtn: "Ακύρωση",
    officeIdLabel: "ID / Κωδικός",
    hoursLabel: "Ωράριο λειτουργίας",
    emptyList: "Δεν βρέθηκαν σημεία παραλαβής.",
    speedyListHint: "Χρησιμοποιήστε τον διαδραστικό χάρτη για Speedy / DPD.",
    chooseHint: "Επιλέξτε ένα σημείο στον χάρτη και επιβεβαιώστε παρακάτω.",
    closeAria: "Κλείσιμο χάρτη",
  },
};

function getTexts(language = "bg") {
  const key = String(language || "bg").toLowerCase().slice(0, 2);
  return MODAL_TEXT[key] || MODAL_TEXT.en;
}

function buildWidgetIframeUrl({ provider, deliveryType, countryCode, language, city, selectCaption }) {
  const lang = String(language || "bg").toLowerCase().startsWith("bg")
    ? "bg"
    : String(language || "en").toLowerCase().startsWith("ro")
      ? "ro"
      : "en";

  if (provider === "speedy") {
    const params = new URLSearchParams({
      lang,
      countryId: String(SPEEDY_COUNTRY_IDS[countryCode] || 100),
      showOfficesList: "1",
      dropOff: "1",
      pickUp: "1",
      mapControl: "1",
      officeType: deliveryType === "locker" ? "APT" : "OFFICE",
      selectOfficeButtonCaption: selectCaption || "Select",
    });
    return `https://services.speedy.bg/office_locator_widget_v3/office_locator.php?${params.toString()}`;
  }

  // Econt official Office Locator
  const shopUrl = typeof window !== "undefined" ? window.location.origin : "https://al-warda.egor-grebennykov.workers.dev";
  const params = new URLSearchParams({
    shopUrl,
    lang: lang === "bg" ? "bg" : "en",
    officeType: deliveryType === "locker" ? "aps" : "office",
  });
  if (city && String(city).trim()) {
    params.set("city", String(city).trim());
  }
  return `https://officelocator.econt.com/?${params.toString()}`;
}

export default function DeliveryPointModal({
  isOpen,
  provider = "speedy", // "speedy" | "econt"
  deliveryType = "office", // "office" | "locker"
  countryCode = "BG",
  initialCity = "",
  language = "bg",
  currentSelection = null,
  onClose,
  onConfirm,
}) {
  const txt = useMemo(() => getTexts(language), [language]);
  const [activeTab, setActiveTab] = useState("map"); // "map" | "list"
  const [searchQuery, setSearchQuery] = useState(initialCity || "");
  const [points, setPoints] = useState([]);
  const [apiMode, setApiMode] = useState("official_api");
  const [loadingList, setLoadingList] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState("");
  const [verifiedCandidate, setVerifiedCandidate] = useState(null);
  const verifySeqRef = useRef(0);

  const carrierDisplayName = useMemo(
    () => getLocalizedCarrierLabel(provider, countryCode, language),
    [provider, countryCode, language],
  );

  const modalTitle = useMemo(() => {
    const lang = String(language || "bg").toLowerCase().slice(0, 2);
    if (deliveryType === "locker") {
      if (provider === "econt") return txt.titleEcontLocker;
      if (lang === "bg") return `Избери автомат (APT) на ${carrierDisplayName} от картата`;
      if (lang === "ru") return `Выберите автомат (APT) ${carrierDisplayName} на карте`;
      if (lang === "ro") return `Selectați un locker ${carrierDisplayName} pe hartă`;
      if (lang === "el") return `Επιλέξτε Locker ${carrierDisplayName} στον χάρτη`;
      if (lang === "hu") return `Válasszon ${carrierDisplayName} csomagautomatát a térképen`;
      return `Select a ${carrierDisplayName} Locker on the Map`;
    }
    if (provider === "econt") return txt.titleEcontOffice;
    if (lang === "bg") return `Избери офис на ${carrierDisplayName} от картата`;
    if (lang === "ru") return `Выберите офис ${carrierDisplayName} на карте`;
    if (lang === "ro") return `Selectați un oficiu ${carrierDisplayName} pe hartă`;
    if (lang === "el") return `Επιλέξτε κατάστημα ${carrierDisplayName} στον χάρτη`;
    if (lang === "hu") return `Válasszon ${carrierDisplayName} átvételi pontot a térképen`;
    return `Select a ${carrierDisplayName} Office on the Map`;
  }, [provider, deliveryType, language, carrierDisplayName, txt]);

  const iframeUrl = useMemo(
    () =>
      buildWidgetIframeUrl({
        provider,
        deliveryType,
        countryCode,
        language,
        city: initialCity,
        selectCaption: txt.selectBtn,
      }),
    [provider, deliveryType, countryCode, language, initialCity, txt.selectBtn],
  );

  // Reset state whenever modal opens or provider/type changes
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab("map");
    setVerifyError("");
    setSearchQuery(initialCity || "");
    if (
      currentSelection &&
      currentSelection.delivery_provider === provider &&
      currentSelection.delivery_type === deliveryType
    ) {
      setVerifiedCandidate(currentSelection);
    } else {
      setVerifiedCandidate(null);
    }
  }, [isOpen, provider, deliveryType, initialCity, currentSelection]);

  // Escape key closes modal & lock body scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);

  const runServerVerification = async ({ officeId, officeCode }) => {
    const seq = ++verifySeqRef.current;
    setVerifying(true);
    setVerifyError("");
    try {
      const res = await fetch("/api/delivery/verify-point", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          deliveryType,
          officeId: String(officeId ?? "").trim(),
          officeCode: String(officeCode ?? "").trim(),
          countryCode,
        }),
      });
      const data = await res.json().catch(() => null);
      if (seq !== verifySeqRef.current) return;
      if (!res.ok || !data?.ok || !data?.delivery) {
        setVerifiedCandidate(null);
        setVerifyError(data?.error || "Could not verify the selected pickup point.");
        return;
      }
      setVerifiedCandidate(data.delivery);
    } catch {
      if (seq !== verifySeqRef.current) return;
      setVerifiedCandidate(null);
      setVerifyError("Network error while verifying the pickup point. Please try again.");
    } finally {
      if (seq === verifySeqRef.current) {
        setVerifying(false);
      }
    }
  };

  // Listen for official postMessage callbacks from Speedy & Econt Office Locators
  useEffect(() => {
    if (!isOpen) return;

    const handleMessage = (event) => {
      const origin = String(event.origin || "").toLowerCase();

      if (provider === "speedy" && origin === "https://services.speedy.bg") {
        const raw = event.data;
        if (!raw) return;
        // Ignore internal map navigation messages like { type: 'siteSelected' }
        if (typeof raw === "object" && raw.type === "siteSelected") return;
        const candidateObj = raw.returnedOfficeJsonObject || raw.office || raw;
        const officeId =
          typeof candidateObj === "object" && candidateObj !== null
            ? candidateObj.id ?? candidateObj.officeId ?? null
            : typeof candidateObj === "number" || /^\d+$/.test(String(candidateObj).trim())
              ? String(candidateObj).trim()
              : null;
        if (officeId != null && String(officeId).trim() !== "") {
          runServerVerification({ officeId: String(officeId).trim(), officeCode: String(officeId).trim() });
        }
        return;
      }

      if (
        provider === "econt" &&
        (origin === "https://officelocator.econt.com" || origin === "https://offices.econt.com")
      ) {
        const raw = event.data;
        if (!raw || typeof raw !== "object") return;
        const officeObj = raw.office || (raw.id || raw.code ? raw : null);
        if (!officeObj) return;
        const officeId = officeObj.id != null ? String(officeObj.id).trim() : "";
        const officeCode = officeObj.code != null ? String(officeObj.code).trim() : "";
        if (officeId || officeCode) {
          runServerVerification({ officeId, officeCode });
        }
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [isOpen, provider, deliveryType, countryCode]);

  // Fetch live points list when Search List tab is active
  useEffect(() => {
    if (!isOpen || activeTab !== "list") return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingList(true);
      try {
        const params = new URLSearchParams({
          provider,
          deliveryType,
          country: countryCode,
          limit: "80",
        });
        if (searchQuery.trim()) {
          params.set("q", searchQuery.trim());
        }
        const res = await fetch(`/api/delivery/points?${params.toString()}`, {
          credentials: "same-origin",
        });
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (res.ok && data?.ok) {
          setPoints(Array.isArray(data.points) ? data.points : []);
          setApiMode(data.apiMode || "official_api");
        } else {
          setPoints([]);
        }
      } catch {
        if (!cancelled) setPoints([]);
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, activeTab, provider, deliveryType, countryCode, searchQuery]);

  if (!isOpen) return null;

  const modalNode = (
    <div
      className="dp-modal__backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dp-modal-title"
      onClick={onClose}
    >
      <div className="dp-modal__panel" onClick={(e) => e.stopPropagation()}>
        <header className="dp-modal__header">
          <div className="dp-modal__header-left">
            <span className={`dp-modal__carrier-pill dp-modal__carrier-pill--${provider}`}>
              {provider === "speedy"
                ? countryCode === "RO"
                  ? "DPD RO"
                  : countryCode === "GR"
                    ? "ACS GR"
                    : "SPEEDY"
                : "ECONT"}
            </span>
            <h2 id="dp-modal-title" className="dp-modal__title">
              {modalTitle}
            </h2>
          </div>
          <button
            type="button"
            className="dp-modal__close"
            onClick={onClose}
            aria-label={txt.closeAria}
          >
            ×
          </button>
        </header>

        <div className="dp-modal__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "map"}
            className={`dp-modal__tab ${activeTab === "map" ? "dp-modal__tab--active" : ""}`}
            onClick={() => setActiveTab("map")}
          >
            {txt.tabMap}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "list"}
            className={`dp-modal__tab ${activeTab === "list" ? "dp-modal__tab--active" : ""}`}
            onClick={() => setActiveTab("list")}
          >
            {txt.tabList}
          </button>
        </div>

        <div className="dp-modal__body">
          {activeTab === "map" ? (
            <div className="dp-modal__iframe-wrap">
              <iframe
                key={iframeUrl}
                title={modalTitle}
                src={iframeUrl}
                className="dp-modal__iframe"
                allow="geolocation"
                loading="eager"
              />
            </div>
          ) : (
            <div className="dp-modal__list-view">
              <div className="dp-modal__search-bar">
                <input
                  type="search"
                  className="dp-modal__search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={txt.searchPlaceholder}
                  autoFocus
                />
              </div>

              {loadingList ? (
                <div className="dp-modal__list-state">{txt.loadingPoints}</div>
              ) : points.length === 0 ? (
                <div className="dp-modal__list-state">
                  {provider === "speedy" && apiMode === "official_widget_only"
                    ? txt.speedyListHint
                    : txt.emptyList}
                </div>
              ) : (
                <ul className="dp-modal__points-list">
                  {points.map((pt) => {
                    const isSelected =
                      verifiedCandidate &&
                      String(verifiedCandidate.delivery_office_id) === String(pt.id);
                    return (
                      <li key={`${pt.provider}-${pt.id}-${pt.code}`}>
                        <button
                          type="button"
                          className={`dp-modal__point-item ${isSelected ? "dp-modal__point-item--selected" : ""}`}
                          onClick={() =>
                            runServerVerification({ officeId: pt.id, officeCode: pt.code })
                          }
                        >
                          <div className="dp-modal__point-head">
                            <strong>{pt.name}</strong>
                            <span className="dp-modal__point-code">#{pt.code || pt.id}</span>
                          </div>
                          <p className="dp-modal__point-addr">{pt.fullAddress}</p>
                          {pt.workingHours && (
                            <span className="dp-modal__point-hours">
                              {txt.hoursLabel}: {pt.workingHours}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        <footer className="dp-modal__footer">
          <div className="dp-modal__selection-info">
            {verifying ? (
              <p className="dp-modal__status dp-modal__status--loading">{txt.verifying}</p>
            ) : verifyError ? (
              <p className="dp-modal__status dp-modal__status--error" role="alert">
                {verifyError}
              </p>
            ) : verifiedCandidate ? (
              <div className="dp-modal__verified-preview">
                <div className="dp-modal__verified-top">
                  <strong>{verifiedCandidate.delivery_office_name}</strong>
                  <span className="dp-modal__verified-badge">✓ {txt.verifiedBadge}</span>
                </div>
                <p className="dp-modal__verified-addr">{verifiedCandidate.delivery_full_address}</p>
                <div className="dp-modal__verified-meta">
                  <span>
                    {txt.officeIdLabel}: <strong>{verifiedCandidate.delivery_office_code || verifiedCandidate.delivery_office_id}</strong>
                  </span>
                  {verifiedCandidate.workingHours && (
                    <span>
                      {txt.hoursLabel}: {verifiedCandidate.workingHours}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <p className="dp-modal__status dp-modal__status--hint">{txt.chooseHint}</p>
            )}
          </div>

          <div className="dp-modal__footer-actions">
            <button type="button" className="dp-modal__btn dp-modal__btn--cancel" onClick={onClose}>
              {txt.cancelBtn}
            </button>
            <button
              type="button"
              className="dp-modal__btn dp-modal__btn--confirm"
              disabled={!verifiedCandidate || verifying}
              onClick={() => {
                if (verifiedCandidate) {
                  onConfirm?.(verifiedCandidate);
                }
              }}
            >
              {txt.confirmBtn}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalNode, document.body) : modalNode;
}
