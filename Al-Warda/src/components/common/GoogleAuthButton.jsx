import { useState } from "react";
import "./GoogleAuthButton.css";

const LABELS = {
  ru: {
    or: "Или",
    button: "Продолжить с Google",
    loading: "Переход в Google...",
    errors: {
      cancelled: "Вход через Google был отменён.",
      unverified_email: "Email вашего аккаунта Google не подтверждён. Подтвердите email в Google и попробуйте снова.",
      invalid_state: "Сессия авторизации истекла или некорректна. Попробуйте войти через Google ещё раз.",
      replay: "Эта ссылка авторизации уже была использована. Начните вход заново.",
      not_configured: "Авторизация через Google ещё не настроена администратором сайта.",
      account_conflict: "Этот email уже связан с другим аккаунтом Google.",
      service_unavailable: "Сервис авторизации временно недоступен. Попробуйте чуть позже.",
      default: "Не удалось выполнить вход через Google. Попробуйте ещё раз.",
    },
  },
  en: {
    or: "Or",
    button: "Continue with Google",
    loading: "Redirecting to Google...",
    errors: {
      cancelled: "Google sign-in was cancelled.",
      unverified_email: "Your Google account email is not verified. Please verify it in Google and try again.",
      invalid_state: "The sign-in session expired or is invalid. Please try again.",
      replay: "This sign-in link has already been used. Please start again.",
      not_configured: "Google sign-in is not configured yet.",
      account_conflict: "This email is already linked to a different Google account.",
      service_unavailable: "Authentication service is temporarily unavailable. Please try again shortly.",
      default: "Could not sign in with Google. Please try again.",
    },
  },
  bg: {
    or: "Или",
    button: "Продължи с Google",
    loading: "Пренасочване към Google...",
    errors: {
      cancelled: "Входът с Google беше отменен.",
      unverified_email: "Имейлът на вашия Google акаунт не е потвърден.",
      invalid_state: "Сесията за вход е изтекла или невалидна. Опитайте отново.",
      replay: "Тази връзка за вход вече е използвана. Опитайте отново.",
      not_configured: "Входът с Google все още не е конфигуриран.",
      account_conflict: "Този имейл вече е свързан с друг Google акаунт.",
      service_unavailable: "Услугата за вход е временно недостъпна.",
      default: "Неуспешен вход с Google. Моля, опитайте отново.",
    },
  },
  ro: {
    or: "Sau",
    button: "Continuă cu Google",
    loading: "Redirecționare către Google...",
    errors: {
      cancelled: "Autentificarea cu Google a fost anulată.",
      unverified_email: "Adresa de email a contului Google nu este verificată.",
      invalid_state: "Sesiunea de autentificare a expirat sau este invalidă. Încercați din nou.",
      replay: "Acest link de autentificare a fost deja folosit. Încercați din nou.",
      not_configured: "Autentificarea cu Google nu este încă configurată.",
      account_conflict: "Acest email este deja asociat cu un alt cont Google.",
      service_unavailable: "Serviciul de autentificare este temporar indisponibil.",
      default: "Autentificarea cu Google a eșuat. Vă rugăm să încercați din nou.",
    },
  },
  el: {
    or: "Ή",
    button: "Συνέχεια με Google",
    loading: "Μετάβαση στο Google...",
    errors: {
      cancelled: "Η σύνδεση με Google ακυρώθηκε.",
      unverified_email: "Το email του λογαριασμού σας Google δεν έχει επαληθευτεί.",
      invalid_state: "Η συνεδρία σύνδεσης έληξε ή δεν είναι έγκυρη. Δοκιμάστε ξανά.",
      replay: "Αυτός ο σύνδεσμος σύνδεσης έχει ήδη χρησιμοποιηθεί. Δοκιμάστε ξανά.",
      not_configured: "Η σύνδεση με Google δεν έχει ρυθμιστεί ακόμη.",
      account_conflict: "Αυτό το email είναι ήδη συνδεδεμένο με άλλο λογαριασμό Google.",
      service_unavailable: "Η υπηρεσία σύνδεσης δεν είναι προσωρινά διαθέσιμη.",
      default: "Αποτυχία σύνδεσης με Google. Δοκιμάστε ξανά.",
    },
  },
  hu: {
    or: "Vagy",
    button: "Folytatás Google-fiókkal",
    loading: "Átirányítás a Google-ra...",
    errors: {
      cancelled: "A Google bejelentkezés megszakadt.",
      unverified_email: "A Google-fiók e-mail címe nincs megerősítve.",
      invalid_state: "A bejelentkezési munkamenet lejárt vagy érvénytelen. Próbálja újra.",
      replay: "Ezt a bejelentkezési hivatkozást már felhasználták. Próbálja újra.",
      not_configured: "A Google bejelentkezés még nincs beállítva.",
      account_conflict: "Ez az e-mail cím már egy másik Google-fiókhoz van társítva.",
      service_unavailable: "A hitelesítési szolgáltatás átmenetileg nem érhető el.",
      default: "Nem sikerült bejelentkezni Google-fiókkal. Próbálja újra.",
    },
  },
};

export function getGoogleOAuthErrorMessage(errorCode, language = "ru") {
  if (!errorCode) return "";
  const lang = LABELS[language] || LABELS.en;
  return lang.errors[errorCode] || lang.errors.default;
}

function GoogleLogoSvg() {
  return (
    <svg
      className="warda-google-btn__icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export default function GoogleAuthButton({
  language = "ru",
  mode = "login",
  redirect = "/",
  disabled = false,
}) {
  const [loading, setLoading] = useState(false);
  const copy = LABELS[language] || LABELS.en;

  const handleGoogleClick = () => {
    if (disabled || loading) return;
    setLoading(true);
    const safeRedirect =
      typeof redirect === "string" && redirect.startsWith("/") && !redirect.startsWith("//")
        ? redirect
        : "/";
    const params = new URLSearchParams({
      mode: mode === "signup" ? "signup" : "login",
      redirect: safeRedirect,
    });
    window.location.assign(`/api/auth/google/start?${params.toString()}`);
  };

  return (
    <div className="warda-google-auth">
      <div className="warda-google-divider" role="separator">
        <span>{copy.or}</span>
      </div>
      <button
        type="button"
        className="warda-google-btn"
        onClick={handleGoogleClick}
        disabled={disabled || loading}
        aria-busy={loading}
      >
        {loading ? (
          <span className="warda-google-btn__spinner" aria-hidden="true" />
        ) : (
          <GoogleLogoSvg />
        )}
        <span>{loading ? copy.loading : copy.button}</span>
      </button>
    </div>
  );
}
