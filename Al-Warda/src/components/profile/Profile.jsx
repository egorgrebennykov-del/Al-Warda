import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import {
  isPrivileged,
  resolveUserRoles,
  formatRoleName,
  setUserCookie,
  invalidateProfileCache,
} from "../../../utils/auth";
import { useLanguage } from "../../context/languageContext";
import { useAuth } from "../../context/AuthContext";
import { useConfirm } from "../../context/ConfirmContext";
import PrivacyRightsSection from "./PrivacyRightsSection";
import "./Profile.css";

function TruncatedField({
  text,
  items,
  type = "text",
  label,
  className = "",
  as: Component = "span",
  align = "right",
  primaryBadge,
  onCopy,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  if (!text) return null;

  const isPhone = type === "phone";
  const isEmail = type === "email";
  const listItems = items || (isPhone ? [text] : []);

  const handleCopyText = (val, e) => {
    e?.stopPropagation();
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(val);
      if (onCopy) onCopy(val);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`profile__truncate-box profile__truncate-box--${align}`}
    >
      <Component
        className={`profile__truncate-btn ${className}`}
        onClick={() => setOpen((prev) => !prev)}
        title={label ? `${label}: ${text}` : text}
        type={Component === "button" ? "button" : undefined}
      >
        <span className="profile__truncate-text">{text}</span>
      </Component>

      {open && (
        <div
          className={`profile__cell-popover ${align === "center" ? "profile__cell-popover--center" : "profile__cell-popover--right"}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="profile__cell-popover-header">
            <span className="profile__cell-popover-title">
              {isEmail && <i className="ri-mail-line" />}
              {isPhone && <i className="ri-phone-line" />}
              {!isEmail && !isPhone && <i className="ri-information-line" />}
              {label || (isEmail ? "Email" : isPhone ? "Телефон" : "Информация")}
              {listItems.length > 1 && ` (${listItems.length})`}
            </span>
            <button
              type="button"
              className="profile__cell-popover-close"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>

          {isPhone && listItems.length > 0 ? (
            <div className="profile__cell-popover-list">
              {listItems.map((ph, idx) => (
                <div key={ph} className="profile__cell-popover-item">
                  <div className="profile__popover-phone-wrap">
                    <a
                      href={`tel:${ph.replace(/[^\d+]/g, "")}`}
                      className="profile__popover-full-text"
                    >
                      {ph}
                    </a>
                    {idx === 0 && primaryBadge && (
                      <span className="profile__phone-tag">{primaryBadge}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="profile__copy-btn"
                    onClick={(e) => handleCopyText(ph, e)}
                    title="Копировать"
                  >
                    <i className="ri-file-copy-line" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="profile__cell-popover-content">
              {isEmail ? (
                <a
                  href={`mailto:${text}`}
                  className="profile__popover-full-text"
                >
                  {text}
                </a>
              ) : (
                <span className="profile__popover-full-text">{text}</span>
              )}
              <button
                type="button"
                className="profile__copy-btn"
                onClick={(e) => handleCopyText(text, e)}
                title="Копировать"
              >
                <i className="ri-file-copy-line" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const PROFILE_EDIT_COPY = {
  ru: {
    editBtn: "Редактировать данные",
    saveBtn: "Сохранить",
    savingBtn: "Сохранение...",
    cancelBtn: "Отмена",
    genderLabel: "Пол",
    genderFemale: "Женский",
    genderMale: "Мужской",
    genderNotSet: "Не указан",
    emailReadOnly: "Email нельзя изменить",
    savedNotice: "Данные профиля успешно обновлены",
    saveError: "Не удалось сохранить изменения",
  },
  bg: {
    editBtn: "Редактирай данните",
    saveBtn: "Запази",
    savingBtn: "Запазване...",
    cancelBtn: "Отказ",
    genderLabel: "Пол",
    genderFemale: "Жена",
    genderMale: "Мъж",
    genderNotSet: "Не е посочен",
    emailReadOnly: "Имейлът не може да бъде променян",
    savedNotice: "Данните в профила са обновени",
    saveError: "Неуспешно запазване на промените",
  },
  en: {
    editBtn: "Edit Profile",
    saveBtn: "Save Changes",
    savingBtn: "Saving...",
    cancelBtn: "Cancel",
    genderLabel: "Gender",
    genderFemale: "Female",
    genderMale: "Male",
    genderNotSet: "Not set",
    emailReadOnly: "Email cannot be changed",
    savedNotice: "Profile details updated",
    saveError: "Could not save changes",
  },
  ro: {
    editBtn: "Editează datele",
    saveBtn: "Salvează",
    savingBtn: "Se salvează...",
    cancelBtn: "Anulează",
    genderLabel: "Gen",
    genderFemale: "Feminin",
    genderMale: "Masculin",
    genderNotSet: "Nespecificat",
    emailReadOnly: "Adresa de email nu poate fi schimbată",
    savedNotice: "Datele profilului au fost actualizate",
    saveError: "Nu s-au putut salva modificările",
  },
  el: {
    editBtn: "Επεξεργασία στοιχείων",
    saveBtn: "Αποθήκευση",
    savingBtn: "Αποθήκευση...",
    cancelBtn: "Ακύρωση",
    genderLabel: "Φύλο",
    genderFemale: "Γυναίκα",
    genderMale: "Άνδρας",
    genderNotSet: "Δεν έχει οριστεί",
    emailReadOnly: "Το email δεν μπορεί να αλλάξει",
    savedNotice: "Τα στοιχεία του προφίλ ενημερώθηκαν",
    saveError: "Αποτυχία αποθήκευσης αλλαγών",
  },
  hu: {
    editBtn: "Adatok szerkesztése",
    saveBtn: "Mentés",
    savingBtn: "Mentés...",
    cancelBtn: "Mégse",
    genderLabel: "Nem",
    genderFemale: "Nő",
    genderMale: "Férfi",
    genderNotSet: "Nincs megadva",
    emailReadOnly: "Az e-mail cím nem módosítható",
    savedNotice: "A profil adatai frissítve lettek",
    saveError: "Nem sikerült menteni a módosításokat",
  },
};

export default function Profile() {
  const { t, language } = useLanguage();
  const editCopy = PROFILE_EDIT_COPY[language] || PROFILE_EDIT_COPY.en;
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { user, isLoggedIn: loggedIn, logout: authLogout, refreshUser } = useAuth();
  const [profile, setProfile] = useState(() => user);
  const [notice, setNotice] = useState(null);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editError, setEditError] = useState("");
  const [editForm, setEditForm] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    gender: "",
  });

  useEffect(() => {
    if (!loggedIn) return;
    let cancelled = false;
    refreshUser()
      .then((data) => !cancelled && data && setProfile(data))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [loggedIn, refreshUser]);

  if (!loggedIn) return <Navigate to="/login" replace />;

  const openEditProfile = () => {
    const active = profile || user || {};
    const primaryPhone =
      (Array.isArray(active.phones) && active.phones[0]) ||
      (typeof active.phone === "string" ? active.phone : "");
    setEditForm({
      firstName: active.firstName || active.firstname || "",
      lastName: active.lastName || active.lastname || "",
      phone: primaryPhone,
      gender: active.gender || "",
    });
    setEditError("");
    setIsEditing(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (savingProfile) return;
    if (!editForm.firstName.trim()) {
      setEditError(t("auth.firstNameRequired"));
      return;
    }
    setSavingProfile(true);
    setEditError("");
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          firstName: editForm.firstName.trim(),
          lastName: editForm.lastName.trim(),
          phone: editForm.phone.trim(),
          gender: editForm.gender,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.user) {
        throw new Error(data?.error || editCopy.saveError);
      }
      setUserCookie(data.user);
      invalidateProfileCache();
      const fresh = await refreshUser().catch(() => null);
      setProfile(
        fresh || {
          ...(profile || {}),
          ...data.user,
          phone: editForm.phone.trim(),
          phones: editForm.phone.trim() ? [editForm.phone.trim()] : [],
        },
      );
      setIsEditing(false);
      setNotice(editCopy.savedNotice);
      setTimeout(() => setNotice(null), 3500);
    } catch (err) {
      setEditError(err?.message || editCopy.saveError);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    const activeUser = profile || user;
    const avatarText = String(
      activeUser?.firstName || activeUser?.firstname || activeUser?.lastName || activeUser?.lastname || activeUser?.email || "",
    )
      .trim()
      .charAt(0)
      .toUpperCase();
    const confirmed = await confirm({
      title: t("auth.logoutConfirmTitle"),
      message: t("auth.logoutConfirmMessage"),
      confirmText: t("auth.logoutConfirmBtn"),
      cancelText: t("auth.logoutCancelBtn"),
      type: "warning",
      icon: "ri-logout-box-r-line",
      avatarUrl: activeUser?.avatarUrl || "",
      avatarText,
    });
    if (!confirmed) return;
    authLogout();
    navigate("/");
  };

  const handleCopy = (val) => {
    const copiedMsg =
      language === "ru"
        ? `"${val}" скопировано в буфер обмена!`
        : language === "hu"
        ? `"${val}" a vágólapra másolva!`
        : language === "bg"
        ? `"${val}" е копирано в клипборда!`
        : language === "el"
        ? `"${val}" αντιγράφηκε στο πρόχειρο!`
        : language === "ro"
        ? `"${val}" a fost copiat în clipboard!`
        : `"${val}" copied to clipboard!`;
    setNotice(copiedMsg);
    setTimeout(() => setNotice(null), 3000);
  };

  const fullName = profile
    ? `${profile.firstName || ""} ${profile.lastName || ""}`.trim()
    : "";
  const initials = profile
    ? (
        `${profile.firstName?.[0] ?? ""}${profile.lastName?.[0] ?? ""}`.trim() ||
        String(profile.email || "").trim().charAt(0)
      ).toUpperCase()
    : "";

  return (
    <section className="profile section container">
      <div className="profile__card">
        {!profile ? (
          <div className="profile__spinner" />
        ) : (
          <>
            {notice && (
              <div className="profile__notice">
                <i className="ri-checkbox-circle-line" />
                <span>{notice}</span>
              </div>
            )}
            <div
              className={`profile__avatar ${isPrivileged(profile) ? "profile__avatar--privileged" : ""}`}
            >
              {profile.avatarUrl && !avatarImgFailed ? (
                <img
                  src={profile.avatarUrl}
                  alt={fullName || "Avatar"}
                  className="profile__avatar-img"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarImgFailed(true)}
                />
              ) : (
                initials || "?"
              )}
            </div>
            <div className="profile__name-wrap">
              <TruncatedField
                text={fullName}
                label={t("profile.userName")}
                as="h2"
                className="profile__name"
                align="center"
                onCopy={handleCopy}
              />
            </div>
            {profile.email && (
              <div className="profile__email-wrap">
                <TruncatedField
                  text={profile.email}
                  type="email"
                  label={t("auth.email")}
                  as="p"
                  className="profile__email"
                  align="center"
                  onCopy={handleCopy}
                />
              </div>
            )}

            <div className="profile__badges-container">
              {profile.status === "privileged" && (
                <span
                  className="profile__status-badge"
                  title={t("profile.privileged")}
                >
                  <i className="ri-vip-crown-fill" />
                  <span>
                    {t("profile.privileged")}
                  </span>
                </span>
              )}
              {resolveUserRoles(profile).map((role) => (
                <span
                  key={role}
                  className={`profile__role-tag profile__role-tag--${role}`}
                  title={formatRoleName(role, language)}
                >
                  {role === "developer" && <i className="ri-code-box-line" />}
                  {role === "admin" && <i className="ri-shield-star-line" />}
                  {role === "vip" && <i className="ri-medal-fill" />}
                  {role === "user" && <i className="ri-user-line" />}
                  <span>{formatRoleName(role, language)}</span>
                </span>
              ))}
            </div>

            {isPrivileged(profile) && (
              <Link
                to="/privileged"
                className="profile__privileged-badge"
                title={t("nav.controlPanel") || t("privileged.title")}
              >
                <i className="ri-shield-check-line" />
                <span>
                  {t("nav.controlPanel") || "Control Panel"}
                </span>
              </Link>
            )}

            {!isEditing ? (
              <>
                <dl className="profile__details">
                  <div className="profile__row">
                    <dt>{t("auth.firstName")}</dt>
                    <dd>
                      <TruncatedField
                        text={profile.firstName}
                        label={t("auth.firstName")}
                        onCopy={handleCopy}
                      />
                    </dd>
                  </div>
                  {profile.lastName && (
                    <div className="profile__row">
                      <dt>{t("auth.lastName")}</dt>
                      <dd>
                        <TruncatedField
                          text={profile.lastName}
                          label={t("auth.lastName")}
                          onCopy={handleCopy}
                        />
                      </dd>
                    </div>
                  )}
                  <div className="profile__row">
                    <dt>{editCopy.genderLabel}</dt>
                    <dd>
                      <span>
                        {profile.gender === "female"
                          ? editCopy.genderFemale
                          : profile.gender === "male"
                            ? editCopy.genderMale
                            : editCopy.genderNotSet}
                      </span>
                    </dd>
                  </div>
                  {profile.email && (
                    <div className="profile__row">
                      <dt>{t("auth.email")}</dt>
                      <dd>
                        <TruncatedField
                          text={profile.email}
                          type="email"
                          label={t("auth.email")}
                          onCopy={handleCopy}
                        />
                      </dd>
                    </div>
                  )}
                  {profile.phones && profile.phones.length > 0 ? (
                    <div className="profile__row">
                      <dt>{t("checkout.phone")}</dt>
                      <dd>
                        <TruncatedField
                          text={profile.phones.join(", ")}
                          items={profile.phones}
                          type="phone"
                          label={t("checkout.phone")}
                          primaryBadge={t("checkout.primaryBadge")}
                          onCopy={handleCopy}
                        />
                      </dd>
                    </div>
                  ) : profile.phone ? (
                    <div className="profile__row">
                      <dt>{t("checkout.phone")}</dt>
                      <dd>
                        <TruncatedField
                          text={profile.phone}
                          items={[profile.phone]}
                          type="phone"
                          label={t("checkout.phone")}
                          onCopy={handleCopy}
                        />
                      </dd>
                    </div>
                  ) : null}
                </dl>

                <button
                  type="button"
                  className="profile__edit-btn button button--ghost"
                  onClick={openEditProfile}
                >
                  <i className="ri-edit-line" />
                  <span>{editCopy.editBtn}</span>
                </button>
              </>
            ) : (
              <form className="profile__edit-form" onSubmit={handleSaveProfile}>
                <div className="profile__edit-field">
                  <label htmlFor="profile-edit-first">{t("auth.firstName")}</label>
                  <input
                    id="profile-edit-first"
                    type="text"
                    className="login__input"
                    value={editForm.firstName}
                    maxLength={100}
                    required
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, firstName: e.target.value }))
                    }
                  />
                </div>

                <div className="profile__edit-field">
                  <label htmlFor="profile-edit-last">{t("auth.lastName")}</label>
                  <input
                    id="profile-edit-last"
                    type="text"
                    className="login__input"
                    value={editForm.lastName}
                    maxLength={100}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, lastName: e.target.value }))
                    }
                  />
                </div>

                <div className="profile__edit-field">
                  <label>{editCopy.genderLabel}</label>
                  <div className="signup__gender-group" role="group" aria-label={editCopy.genderLabel}>
                    <button
                      type="button"
                      className={`signup__gender-btn${editForm.gender === "female" ? " is-active" : ""}`}
                      aria-pressed={editForm.gender === "female"}
                      onClick={() =>
                        setEditForm((prev) => ({
                          ...prev,
                          gender: prev.gender === "female" ? "" : "female",
                        }))
                      }
                    >
                      {editCopy.genderFemale}
                    </button>
                    <button
                      type="button"
                      className={`signup__gender-btn${editForm.gender === "male" ? " is-active" : ""}`}
                      aria-pressed={editForm.gender === "male"}
                      onClick={() =>
                        setEditForm((prev) => ({
                          ...prev,
                          gender: prev.gender === "male" ? "" : "male",
                        }))
                      }
                    >
                      {editCopy.genderMale}
                    </button>
                  </div>
                </div>

                <div className="profile__edit-field">
                  <label htmlFor="profile-edit-phone">{t("checkout.phone")}</label>
                  <input
                    id="profile-edit-phone"
                    type="tel"
                    className="login__input"
                    value={editForm.phone}
                    maxLength={40}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, phone: e.target.value }))
                    }
                  />
                </div>

                <div className="profile__edit-field">
                  <label htmlFor="profile-edit-email">{t("auth.email")}</label>
                  <input
                    id="profile-edit-email"
                    type="email"
                    className="login__input profile__input-readonly"
                    value={profile.email || ""}
                    disabled
                    readOnly
                  />
                  <span className="profile__edit-hint">{editCopy.emailReadOnly}</span>
                </div>

                {editError && (
                  <p className="profile__edit-error" role="alert">
                    {editError}
                  </p>
                )}

                <div className="profile__edit-actions">
                  <button
                    type="button"
                    className="button button--ghost"
                    disabled={savingProfile}
                    onClick={() => setIsEditing(false)}
                  >
                    {editCopy.cancelBtn}
                  </button>
                  <button
                    type="submit"
                    className="button"
                    disabled={savingProfile}
                  >
                    {savingProfile ? editCopy.savingBtn : editCopy.saveBtn}
                  </button>
                </div>
              </form>
            )}

            <button
              type="button"
              className="profile__logout button"
              onClick={handleLogout}
            >
              {t("auth.logout")}
            </button>

            <PrivacyRightsSection
              profile={profile}
              onAccountDeleted={() => {
                authLogout();
                navigate("/");
              }}
            />
          </>
        )}
      </div>
    </section>
  );
}
