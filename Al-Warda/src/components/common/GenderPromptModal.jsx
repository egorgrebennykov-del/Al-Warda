import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/languageContext";
import { invalidateProfileCache, setUserCookie } from "../../../utils/auth";
import "./GenderPromptModal.css";

const COPY = {
  ru: {
    title: "Укажите ваш пол",
    subtitle: "Это необязательно — вы можете пропустить этот шаг.",
    female: "Женский",
    male: "Мужской",
    save: "Сохранить",
    saving: "Сохранение...",
    skip: "Пропустить",
  },
  bg: {
    title: "Изберете вашия пол",
    subtitle: "Това е по избор — можете да пропуснете тази стъпка.",
    female: "Жена",
    male: "Мъж",
    save: "Запази",
    saving: "Запазване...",
    skip: "Пропусни",
  },
  en: {
    title: "Select your gender",
    subtitle: "Optional — you can skip this step at any time.",
    female: "Female",
    male: "Male",
    save: "Save",
    saving: "Saving...",
    skip: "Skip",
  },
  ro: {
    title: "Selectați genul dvs.",
    subtitle: "Opțional — puteți sări peste acest pas.",
    female: "Feminin",
    male: "Masculin",
    save: "Salvează",
    saving: "Se salvează...",
    skip: "Omite",
  },
  el: {
    title: "Επιλέξτε το φύλο σας",
    subtitle: "Προαιρετικό — μπορείτε να παραλείψετε αυτό το βήμα.",
    female: "Γυναίκα",
    male: "Άνδρας",
    save: "Αποθήκευση",
    saving: "Αποθήκευση...",
    skip: "Παράλειψη",
  },
  hu: {
    title: "Válassza ki a nemét",
    subtitle: "Nem kötelező — ezt a lépést kihagyhatja.",
    female: "Nő",
    male: "Férfi",
    save: "Mentés",
    saving: "Mentés...",
    skip: "Kihagyás",
  },
};

export default function GenderPromptModal() {
  const { user, isLoggedIn, refreshUser } = useAuth();
  const { language } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [selectedGender, setSelectedGender] = useState("");
  const [saving, setSaving] = useState(false);

  const copy = COPY[language] || COPY.en;

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("welcome_gender") !== "1") return;
    if (!isLoggedIn || !user?.id) return;

    params.delete("welcome_gender");
    const nextSearch = params.toString();
    navigate(
      {
        pathname: location.pathname,
        search: nextSearch ? `?${nextSearch}` : "",
      },
      { replace: true },
    );

    if (!user.gender) {
      setSelectedGender("");
      setIsOpen(true);
    }
  }, [location.pathname, location.search, isLoggedIn, user?.id, user?.gender, navigate]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (saving) return;
    setIsOpen(false);
  };

  const handleSave = async () => {
    if (!selectedGender || saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/auth/gender", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ gender: selectedGender }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.user) {
        setUserCookie(data.user);
        invalidateProfileCache();
        await refreshUser?.();
      }
      setIsOpen(false);
    } catch {
      setIsOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="warda-gender-modal__overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="warda-gender-modal-title"
      onClick={handleClose}
    >
      <div
        className="warda-gender-modal__card"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="warda-gender-modal__close"
          aria-label="Close"
          onClick={handleClose}
        >
          ×
        </button>

        <h3 id="warda-gender-modal-title" className="warda-gender-modal__title">
          {copy.title}
        </h3>
        <p className="warda-gender-modal__subtitle">{copy.subtitle}</p>

        <div className="warda-gender-modal__options" role="group" aria-label={copy.title}>
          <button
            type="button"
            className={`warda-gender-modal__opt${selectedGender === "female" ? " is-active" : ""}`}
            aria-pressed={selectedGender === "female"}
            onClick={() => setSelectedGender("female")}
          >
            {copy.female}
          </button>
          <button
            type="button"
            className={`warda-gender-modal__opt${selectedGender === "male" ? " is-active" : ""}`}
            aria-pressed={selectedGender === "male"}
            onClick={() => setSelectedGender("male")}
          >
            {copy.male}
          </button>
        </div>

        <button
          type="button"
          className="warda-gender-modal__save button"
          disabled={!selectedGender || saving}
          onClick={handleSave}
        >
          {saving ? copy.saving : copy.save}
        </button>

        <button
          type="button"
          className="warda-gender-modal__skip"
          disabled={saving}
          onClick={handleClose}
        >
          {copy.skip}
        </button>
      </div>
    </div>
  );
}
