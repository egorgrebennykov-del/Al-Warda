import { restUrl } from "./restBase.js";

async function getBcrypt() {
  const mod = await import("bcryptjs");
  return mod.default || mod;
}

const TABLE_URL = restUrl("user");
const headers = {
  "Content-Type": "application/json",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const checkEmail = (email) => {
  const normalized = (email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(normalized)) throw new Error("Enter a valid email");
  return normalized;
};

export function generateVerificationCode() {
  const range = 900_000;
  const limit = Math.floor(0x1_0000_0000 / range) * range;
  const value = new Uint32Array(1);
  let number;
  do {
    globalThis.crypto.getRandomValues(value);
    number = value[0];
  } while (number >= limit);
  return String(100_000 + (number % range));
}

// In-memory authenticated user cache hydrated exclusively from HttpOnly session via GET /api/auth/me.
// Never stores PII or privilege flags in JS-accessible document.cookie.
let currentSessionUser = null;

function clearLegacyUserCookie() {
  if (typeof document === "undefined") return;
  const secureAttr =
    typeof window !== "undefined" && window.location?.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `user=; max-age=0; path=/; SameSite=Lax${secureAttr}`;
}

export const isLoggedIn = () => Boolean(currentSessionUser && currentSessionUser.id);

export function resolveUserRoles(user) {
  if (!user) return ["user"];

  const isPrivilegedStatus =
    user.status === "privileged" ||
    user.status === "priveleged" ||
    user.status === "привилегированный" ||
    user.role === "privileged";

  // Если пользователь не имеет статуса привилегированного, его роль всегда только 'user'
  if (!isPrivilegedStatus) {
    return ["user"];
  }

  const rawRole = user.role ?? user.roles;
  let parsedRoles = [];

  if (Array.isArray(rawRole)) {
    parsedRoles = rawRole;
  } else if (typeof rawRole === "string" && rawRole.trim()) {
    try {
      const parsed = JSON.parse(rawRole);
      if (Array.isArray(parsed)) {
        parsedRoles = parsed;
      } else if (typeof parsed === "string") {
        parsedRoles = [parsed];
      }
    } catch {
      parsedRoles = rawRole.split(",").map((r) => r.trim());
    }
  }

  const roleSet = new Set();
  // Любой привилегированный пользователь также всегда имеет статус/роль VIP
  roleSet.add("vip");

  for (const r of parsedRoles) {
    if (!r || typeof r !== "string") continue;
    const norm = r.trim().toLowerCase();
    if (norm === "admin" || norm === "админ" || norm === "administrator") {
      roleSet.add("admin");
    } else if (
      norm === "developer" ||
      norm === "девелопер" ||
      norm === "dev" ||
      norm === "разработчик"
    ) {
      roleSet.add("developer");
    } else if (norm === "vip" || norm === "вип") {
      roleSet.add("vip");
    }
  }

  // Привилегированный пользователь автоматически не может иметь роль 'user'.
  // Он должен иметь роль VIP, или разработчик, или админ.
  if (roleSet.size === 0) {
    return ["vip"];
  }

  return Array.from(roleSet);
}

export function formatRoleName(role, language = "ru") {
  const norm = String(role).trim().toLowerCase();
  if (norm === "developer") {
    if (language === "ru") return "Девелопер";
    if (language === "bg") return "Разработчик";
    if (language === "hu") return "Fejlesztő";
    if (language === "el") return "Προγραμματιστής";
    if (language === "ro") return "Dezvoltator";
    return "Developer";
  }
  if (norm === "admin") {
    if (language === "ru") return "Админ";
    if (language === "bg") return "Администратор";
    if (language === "hu") return "Adminisztrátor";
    if (language === "el") return "Διαχειριστής";
    if (language === "ro") return "Administrator";
    return "Admin";
  }
  if (norm === "vip") return "VIP";
  if (language === "ru") return "Юзер";
  if (language === "bg") return "Потребител";
  if (language === "hu") return "Felhasználó";
  if (language === "el") return "Χρήστης";
  if (language === "ro") return "Utilizator";
  return "User";
}

export function formatStatusName(status, language = "ru") {
  const norm = String(status).trim().toLowerCase();
  if (norm === "privileged" || norm === "привилегированный") {
    if (language === "ru") return "Привилегированный";
    if (language === "bg") return "Привилегирован";
    if (language === "hu") return "Kiemelt";
    if (language === "el") return "Προνομιούχος";
    if (language === "ro") return "Privilegiat";
    return "Privileged";
  }
  if (language === "ru") return "Юзер";
  if (language === "bg") return "Потребител";
  if (language === "hu") return "Felhasználó";
  if (language === "el") return "Χρήστης";
  if (language === "ro") return "Utilizator";
  return "User";
}

export const setUserCookie = (user = {}) => {
  if (!user || !user.id) {
    currentSessionUser = null;
    clearLegacyUserCookie();
    return;
  }
  const { id, role, status, roles } = user;
  const firstName = user.firstName ?? user.firstname ?? "";
  const lastName = user.lastName ?? user.lastname ?? "";
  const email = user.email || "";
  const rawGender = String(user.gender || "").trim().toLowerCase();
  const gender = rawGender === "male" || rawGender === "female" ? rawGender : "";
  const userStatus = status || (role === "privileged" ? "privileged" : "user");
  const resolvedRoles = roles || resolveUserRoles({ role, status: userStatus });
  currentSessionUser = {
    id,
    firstName,
    lastName,
    email,
    gender,
    status: userStatus,
    role: resolvedRoles[0] || "user",
    roles: resolvedRoles,
  };
  clearLegacyUserCookie();
};

export async function fetchSessionUser() {
  try {
    const res = await fetch("/api/auth/me", {
      method: "GET",
      credentials: "same-origin",
    });
    if (!res.ok) {
      currentSessionUser = null;
      clearLegacyUserCookie();
      return null;
    }
    const payload = await res.json().catch(() => null);
    if (!payload?.authenticated || !payload?.user?.id) {
      currentSessionUser = null;
      clearLegacyUserCookie();
      return null;
    }
    setUserCookie(payload.user);
    return currentSessionUser;
  } catch {
    currentSessionUser = null;
    return null;
  }
}

async function findByEmail(email) {
  const normalized = (email || "").trim();
  if (!normalized) return null;
  const encoded = encodeURIComponent(normalized);
  const response = await fetch(
    `${TABLE_URL}?select=id,firstname,lastname,email,status,role&or=(email.ilike.${encoded},firstname.ilike.${encoded})&limit=1`,
    { headers },
  );
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    console.error("findByEmail failed:", response.status, errText);
    throw new Error("Server error, try again later");
  }
  const row = (await response.json())[0] ?? null;
  if (!row) return null;
  return {
    ...row,
    firstName: row.firstname ?? row.firstName ?? "",
    lastName: row.lastname ?? row.lastName ?? "",
  };
}

export async function checkEmailAvailable(email) {
  const normalized = checkEmail(email);
  const response = await fetch("/api/auth/check-email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: normalized }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || "Server error, try again later");
  }
  if (!payload?.available) {
    throw new Error("This email is already registered");
  }
  return normalized;
}

export async function checkUserExistsForReset(email) {
  const normalized = checkEmail(email);
  const response = await fetch("/api/auth/check-email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: normalized }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || "Server error, try again later");
  }
  if (payload?.available) {
    throw new Error("No account found with this email");
  }
  return {
    email: normalized,
    firstName: "",
  };
}

const EMAIL_SEND_COPY = {
  ru: {
    unavailable: "Сервис отправки писем временно недоступен",
    failed: "Не удалось отправить код подтверждения на email",
    reader: "Читатель",
  },
  bg: {
    unavailable: "Услугата за изпращане на имейли временно не е налична",
    failed: "Не успяхме да изпратим кода за потвърждение на имейла",
    reader: "Читател",
  },
  ro: {
    unavailable: "Serviciul de trimitere a e-mailurilor este temporar indisponibil",
    failed: "Nu am putut trimite codul de verificare pe e-mail",
    reader: "Cititor",
  },
  hu: {
    unavailable: "Az e-mail küldő szolgáltatás átmenetileg nem érhető el",
    failed: "Nem sikerült elküldeni a megerősítő kódot e-mailben",
    reader: "Olvasó",
  },
  el: {
    unavailable: "Η υπηρεσία αποστολής email είναι προσωρινά μη διαθέσιμη",
    failed: "Δεν ήταν δυνατή η αποστολή του κωδικού επαλήθευσης μέσω email",
    reader: "Αναγνώστης",
  },
  en: {
    unavailable: "Email service is temporarily unavailable",
    failed: "Could not send verification code to email",
    reader: "Reader",
  },
};

const EMAIL_BODY_COPY = {
  ru: {
    signupSubject: (code) => `Код регистрации Al-Warda: ${code}`,
    resetSubject: (code) => `Код смены пароля Al-Warda: ${code}`,
    signupText: (name, code) =>
      `Здравствуйте, ${name}!\n\nВаш 6-значный код подтверждения email при регистрации в Al-Warda Parfumes:\n\n${code}\n\nВведите его на сайте, чтобы завершить создание аккаунта.`,
    resetText: (name, code) =>
      `Здравствуйте, ${name}!\n\nВаш 6-значный код для смены пароля в Al-Warda Parfumes:\n\n${code}\n\nВведите его в окне смены пароля. Если вы не запрашивали смену пароля, проигнорируйте письмо.`,
  },
  bg: {
    signupSubject: (code) => `Код за регистрация Al-Warda: ${code}`,
    resetSubject: (code) => `Код за смяна на парола Al-Warda: ${code}`,
    signupText: (name, code) =>
      `Здравейте, ${name}!\n\nВашият 6-цифрен код за потвърждение на имейла в Al-Warda Parfumes:\n\n${code}\n\nВъведете го на сайта, за да завършите регистрацията.`,
    resetText: (name, code) =>
      `Здравейте, ${name}!\n\nВашият 6-цифрен код за смяна на паролата в Al-Warda Parfumes:\n\n${code}\n\nВъведете го в прозореца за смяна на парола. Ако не сте заявявали смяна, игнорирайте писмото.`,
  },
  ro: {
    signupSubject: (code) => `Cod de înregistrare Al-Warda: ${code}`,
    resetSubject: (code) => `Cod de resetare a parolei Al-Warda: ${code}`,
    signupText: (name, code) =>
      `Bună ziua, ${name}!\n\nCodul dvs. de verificare din 6 cifre pentru Al-Warda Parfumes:\n\n${code}\n\nIntroduceți-l pe site pentru a finaliza înregistrarea.`,
    resetText: (name, code) =>
      `Bună ziua, ${name}!\n\nCodul dvs. din 6 cifre pentru resetarea parolei la Al-Warda Parfumes:\n\n${code}\n\nIntroduceți-l în fereastra de resetare a parolei. Dacă nu ați solicitat resetarea, ignorați acest email.`,
  },
  hu: {
    signupSubject: (code) => `Al-Warda regisztrációs kód: ${code}`,
    resetSubject: (code) => `Al-Warda jelszó-visszaállítási kód: ${code}`,
    signupText: (name, code) =>
      `Üdvözöljük, ${name}!\n\nAz Ön 6 jegyű megerősítő kódja az Al-Warda Parfumes oldalhoz:\n\n${code}\n\nÍrja be a weboldalon a regisztráció befejezéséhez.`,
    resetText: (name, code) =>
      `Üdvözöljük, ${name}!\n\nAz Ön 6 jegyű kódja a jelszó visszaállításához az Al-Warda Parfumes oldalon:\n\n${code}\n\nÍrja be a jelszó-visszaállítási ablakban. Ha nem Ön kérte, hagyja figyelmen kívül.`,
  },
  el: {
    signupSubject: (code) => `Κωδικός εγγραφής Al-Warda: ${code}`,
    resetSubject: (code) => `Κωδικός επαναφοράς κωδικού Al-Warda: ${code}`,
    signupText: (name, code) =>
      `Γεια σας, ${name}!\n\nΟ 6ψήφιος κωδικός επιβεβαίωσης για το Al-Warda Parfumes:\n\n${code}\n\nΕισαγάγετέ τον στον ιστότοπο για να ολοκληρώσετε την εγγραφή.`,
    resetText: (name, code) =>
      `Γεια σας, ${name}!\n\nΟ 6ψήφιος κωδικός για επαναφορά του κωδικού πρόσβασης στο Al-Warda Parfumes:\n\n${code}\n\nΕισαγάγετέ τον στο παράθυρο επαναφοράς. Αν δεν ζητήσατε επαναφορά, αγνοήστε το email.`,
  },
  en: {
    signupSubject: (code) => `Al-Warda registration code: ${code}`,
    resetSubject: (code) => `Al-Warda password reset code: ${code}`,
    signupText: (name, code) =>
      `Hello, ${name}!\n\nYour 6-digit verification code to confirm your email at Al-Warda Parfumes:\n\n${code}\n\nEnter this code on the website to complete your registration.`,
    resetText: (name, code) =>
      `Hello, ${name}!\n\nYour 6-digit code to reset your password at Al-Warda Parfumes:\n\n${code}\n\nEnter this code in the password reset window. If you did not request a reset, please ignore this email.`,
  },
};

const EMAILJS_SERVICE_ID =
  (typeof import.meta !== "undefined" &&
    import.meta.env?.VITE_EMAILJS_SERVICE_ID) ||
  "service_nx7dfot";
const EMAILJS_TEMPLATE_ID =
  (typeof import.meta !== "undefined" &&
    import.meta.env?.VITE_EMAILJS_TEMPLATE_ID) ||
  "template_tco32u6";
const EMAILJS_PUBLIC_KEY =
  (typeof import.meta !== "undefined" &&
    import.meta.env?.VITE_EMAILJS_PUBLIC_KEY) ||
  "mq7sRq7QGzp9XQUTh";
const EMAIL_LOGO_URL =
  "https://al-warda.egor-grebennykov.workers.dev/assets/img/al-warda-header-logo.png";
const EMAILJS_CANDIDATE_SERVICES = Array.from(
  new Set([EMAILJS_SERVICE_ID, "default_service"]),
).filter(Boolean);

function escapeEmailHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderVerificationEmailHtml({ subject, text, code, language }) {
  const escapedCode = escapeEmailHtml(code);
  const [beforeCode, ...afterCodeParts] = String(text).split(String(code));
  const messageHtml = [
    escapeEmailHtml(beforeCode).replace(/\n/g, "<br>"),
    `<div style="margin:22px 0;padding:16px;text-align:center;background:#1a140f;border:1px solid #d4af37;border-radius:8px;color:#f3d78a;font-size:30px;font-weight:700;letter-spacing:8px;">${escapedCode}</div>`,
    escapeEmailHtml(afterCodeParts.join(String(code))).replace(/\n/g, "<br>"),
  ].join("");

  return `<!doctype html>
<html lang="${escapeEmailHtml(language || "en")}">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
  <body style="margin:0;padding:24px 12px;background:#080605;color:#f5efe6;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#120e0b;border:1px solid #4a3a22;border-radius:14px;">
      <tr><td style="height:3px;background:#d4af37;font-size:0;line-height:0;">&nbsp;</td></tr>
      <tr><td align="center" style="padding:24px 20px 18px;border-bottom:1px solid #2e2416;">
        <img src="${EMAIL_LOGO_URL}" width="54" height="54" alt="Al-Warda Parfumes" style="display:block;width:54px;height:54px;object-fit:contain;border:0;">
        <div style="margin-top:10px;color:#d4af37;font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:700;letter-spacing:4px;">AL-WARDA</div>
        <div style="margin-top:4px;color:#b5a68e;font-size:10px;letter-spacing:3px;">PARFUMES · ARABIAN LUXURY</div>
      </td></tr>
      <tr><td style="padding:26px 28px;color:#e9dfd2;font-size:15px;line-height:1.75;">
        <h1 style="margin:0 0 18px;color:#f3d78a;font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:600;">${escapeEmailHtml(subject)}</h1>
        <div>${messageHtml}</div>
      </td></tr>
      <tr><td align="center" style="padding:18px 20px;border-top:1px solid #2a2115;color:#8e806f;font-size:12px;">
        Al-Warda Parfumes · Authentic Arabian &amp; Niche Fragrances
      </td></tr>
    </table>
  </body>
</html>`;
}

async function getEmailJs() {
  const mod = await import("@emailjs/browser");
  return mod.default || mod;
}

function logEmailUsage(provider) {
  if (typeof window === "undefined") return;
  fetch("/api/email/log-usage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider }),
    keepalive: true,
  }).catch(() => {});
}

export async function sendVerificationCodeEmail({
  email,
  code,
  purpose = "signup",
  firstName = "",
  language = "ru",
}) {
  const cleanEmail = checkEmail(email);
  const cleanCode = String(code || "").trim();
  const copy = EMAIL_SEND_COPY[language] || EMAIL_SEND_COPY.en;
  const bodyCopy = EMAIL_BODY_COPY[language] || EMAIL_BODY_COPY.en;
  const cleanName = (firstName || "").trim() || copy.reader;
  const isReset = purpose === "reset";
  const subject = isReset
    ? bodyCopy.resetSubject(cleanCode)
    : bodyCopy.signupSubject(cleanCode);
  const text = isReset
    ? bodyCopy.resetText(cleanName, cleanCode)
    : bodyCopy.signupText(cleanName, cleanCode);

  if (!/^\d{6}$/.test(cleanCode)) {
    throw new Error(copy.failed);
  }

  const emailHtml = renderVerificationEmailHtml({
    subject,
    text,
    code: cleanCode,
    language,
  });

  const templateParams = {
    to_email: cleanEmail,
    email: cleanEmail,
    user_email: cleanEmail,
    recipient: cleanEmail,
    to: cleanEmail,
    to_name: cleanName,
    user_name: cleanName,
    name: "Al-Warda Parfumes",
    from_name: "Al-Warda Parfumes",
    admin_name: "Al-Warda Parfumes",
    sender_name: "Al-Warda Parfumes",
    subject,
    title: subject,
    message: text,
    text,
    reply: text,
    content: text,
    html: emailHtml,
    email_html: emailHtml,
    code: cleanCode,
    verification_code: cleanCode,
    otp: cleanCode,
    time: new Date().toLocaleString(),
    reply_to: "alwardaperf@gmail.com",
  };

  try {
    const emailjs = await getEmailJs();
    let lastError;
    for (const serviceId of EMAILJS_CANDIDATE_SERVICES) {
      try {
        await emailjs.send(serviceId, EMAILJS_TEMPLATE_ID, templateParams, {
          publicKey: EMAILJS_PUBLIC_KEY,
        });
        logEmailUsage("emailjs");
        return { success: true, provider: "emailjs" };
      } catch (error) {
        lastError = error;
        console.warn(
          `[EmailJS] Service ${serviceId} attempt failed:`,
          error?.text || error?.message || error,
        );
      }
    }

    const error = new Error(copy.failed);
    error.cause = lastError;
    throw error;
  } catch (error) {
    if (error?.message === copy.failed) throw error;
    const unavailable = new Error(copy.unavailable);
    unavailable.code = "EMAIL_NOT_CONFIGURED";
    unavailable.cause = error;
    throw unavailable;
  }
}

export async function resetPasswordByEmail(email, newPassword) {
  const normalized = checkEmail(email);
  if (!newPassword || newPassword.length < 8) {
    throw new Error("Password must be at least 8 characters");
  }
  const response = await fetch("/api/auth/reset-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ email: normalized, newPassword }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.user) {
    throw new Error(payload?.error || "Could not update password");
  }
  setUserCookie(payload.user);
  return payload.user;
}

export function parseUserPhones(rawPhone) {
  if (!rawPhone) return [];
  if (Array.isArray(rawPhone)) {
    return rawPhone
      .map((p) =>
        typeof p === "string" ? p.trim() : (p?.phone || p?.number || "").trim(),
      )
      .filter(Boolean);
  }
  if (typeof rawPhone === "string") {
    try {
      const parsed = JSON.parse(rawPhone);
      if (Array.isArray(parsed)) {
        return parsed
          .map((p) =>
            typeof p === "string"
              ? p.trim()
              : (p?.phone || p?.number || "").trim(),
          )
          .filter(Boolean);
      }
      if (typeof parsed === "string" && parsed.trim()) {
        return [parsed.trim()];
      }
    } catch {
      // not JSON
    }
    if (rawPhone.trim()) return [rawPhone.trim()];
  }
  if (typeof rawPhone === "object") {
    const val = rawPhone.phone || rawPhone.number;
    if (typeof val === "string" && val.trim()) return [val.trim()];
  }
  return [];
}

export async function register({
  firstName,
  lastName,
  email,
  password,
  phone,
  gender,
}) {
  const normalized = checkEmail(email);
  const cleanFirstName = (firstName || "").trim();
  const cleanLastName = (lastName || "").trim();
  const normGender = String(gender || "").trim().toLowerCase();
  const safeGender = normGender === "male" || normGender === "female" ? normGender : null;

  const response = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({
      firstName: cleanFirstName,
      lastName: cleanLastName,
      email: normalized,
      password,
      phone: phone && phone.trim() ? phone.trim() : "",
      gender: safeGender,
    }),
  });
  const payload = await response.json().catch(() => null);
  if (response.status === 409) {
    throw new Error("This email is already registered");
  }
  if (!response.ok || !payload?.user) {
    throw new Error(payload?.error || "Could not create the account");
  }
  setUserCookie(payload.user);
  return payload.user;
}

export async function login(email, password) {
  const identifier = (email || "").trim();
  if (!identifier || !password) {
    throw new Error("Enter an email or login");
  }
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ identifier, password }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.user) {
    throw new Error(payload?.error || "Invalid email or password");
  }
  setUserCookie(payload.user);
  return payload.user;
}

export function getCookieUser() {
  return currentSessionUser;
}

export function logout() {
  currentSessionUser = null;
  clearLegacyUserCookie();
  if (typeof fetch === "function") {
    fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    }).catch(() => {});
  }
  invalidateProfileCache();
}

// Short-TTL profile cache: getProfile() is called independently by several
// components on mount (Checkout, MessengerModal, Testimonial, Privileged,
// AuthContext). Cache the normalized profile for a minute and dedupe
// concurrent calls so a cluster of mounts triggers one DB read, not many.
let profileCache = null;
let profileCacheExpiry = 0;
let profileInflight = null;
const PROFILE_CACHE_TTL_MS = 60_000;

export function invalidateProfileCache() {
  profileCache = null;
  profileCacheExpiry = 0;
  profileInflight = null;
}

async function fetchProfile() {
  const cookieUser = getCookieUser();
  if (!cookieUser) return null;

  const response = await fetch(
    `${TABLE_URL}?select=id,firstname,lastname,email,phone,adresses,status,role,gender&id=eq.${encodeURIComponent(cookieUser.id)}&limit=1`,
    { headers },
  );
  const row = response.ok ? (await response.json())[0] : null;
  if (response.ok && !row) {
    logout();
    return null;
  }
  const phones = parseUserPhones(row?.phone);
  const primaryPhone =
    phones[0] || (typeof row?.phone === "string" ? row.phone.trim() : "");

  const userStatus =
    row?.status || (row?.role === "privileged" ? "privileged" : "user");
  const userRoles = resolveUserRoles({ status: userStatus, role: row?.role });
  const primaryRole = userRoles[0] || "user";
  const userFirstName =
    row?.firstname ?? row?.firstName ?? cookieUser.firstName ?? "";
  const userLastName =
    row?.lastname ?? row?.lastName ?? cookieUser.lastName ?? "";

  setUserCookie({
    id: cookieUser.id,
    firstName: userFirstName,
    lastName: userLastName,
    email: row?.email || cookieUser.email || "",
    gender: row?.gender || cookieUser.gender || "",
    status: userStatus,
    role: primaryRole,
    roles: userRoles,
  });

  const rawAdresses = Array.isArray(row?.adresses)
    ? row.adresses
    : row?.adresses && typeof row.adresses === "object"
      ? [row.adresses]
      : [];
  const googleMeta =
    rawAdresses.find((a) => a && typeof a === "object" && a.__type === "oauth_google") || null;
  const cleanAdresses = rawAdresses.filter(
    (a) => !(a && typeof a === "object" && a.__type === "oauth_google"),
  );

  return {
    id: cookieUser.id,
    firstName: userFirstName,
    lastName: userLastName,
    email: row?.email || cookieUser.email || "",
    status: userStatus,
    role: primaryRole,
    roles: userRoles,
    ...(row || {}),
    adresses: cleanAdresses,
    googleId: googleMeta?.googleId || null,
    avatarUrl: googleMeta?.picture || "",
    firstName: userFirstName,
    lastName: userLastName,
    phone: primaryPhone,
    phones,
  };
}

export async function getProfile() {
  const cookieUser = getCookieUser();
  if (!cookieUser) return null;
  const now = Date.now();
  if (
    profileCache &&
    profileCache.id === cookieUser.id &&
    now < profileCacheExpiry
  ) {
    return profileCache.profile;
  }
  if (profileInflight) return profileInflight;

  profileInflight = fetchProfile()
    .then((profile) => {
      if (profile) {
        profileCache = { id: cookieUser.id, profile };
        profileCacheExpiry = now + PROFILE_CACHE_TTL_MS;
      }
      return profile;
    })
    .finally(() => {
      profileInflight = null;
    });
  return profileInflight;
}

export function isPrivileged(user) {
  const u = user ?? getCookieUser();
  if (!u) return false;
  if (
    u.status === "privileged" ||
    u.status === "priveleged" ||
    u.status === "привилегированный"
  )
    return true;
  const roles = resolveUserRoles(u);
  return roles.some(
    (r) =>
      r === "admin" || r === "developer" || r === "vip" || r === "privileged",
  );
}

export function hasRole(user, roleName) {
  const roles = resolveUserRoles(user);
  return roles.includes(roleName.toLowerCase().trim());
}

export async function getAllUsers() {
  try {
    const response = await fetch(
      `${TABLE_URL}?select=id,created_at,firstname,lastname,email,phone,status,role,gender&order=created_at.desc`,
      { headers },
    );
    if (!response.ok) return [];
    const list = await response.json();
    if (!Array.isArray(list)) return [];
    return list.map((u) => {
      let userStatus = u.status;
      if (userStatus === "priveleged") userStatus = "privileged";
      if (!userStatus) {
        userStatus = u.role === "privileged" ? "privileged" : "user";
      }
      const userRoles = resolveUserRoles({ status: userStatus, role: u.role });
      return {
        ...u,
        firstName: u.firstname ?? u.firstName ?? "",
        lastName: u.lastname ?? u.lastName ?? "",
        status: userStatus,
        roles: userRoles,
        role: u.role,
      };
    });
  } catch (err) {
    console.warn("Error fetching users:", err);
    return [];
  }
}

export async function updateUserStatus(userId, newStatus) {
  const payload = { status: newStatus };
  if (newStatus === "user") {
    payload.role = JSON.stringify(["user"]);
  } else if (newStatus === "privileged") {
    payload.role = JSON.stringify(["vip"]);
  }
  const response = await fetch(
    `${TABLE_URL}?id=eq.${encodeURIComponent(userId)}`,
    {
      method: "PATCH",
      headers: { ...headers, Prefer: "return=representation" },
      body: JSON.stringify(payload),
    },
  );
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.message || "Could not update user status");
  }
  return (await response.json())[0];
}

export async function updateUserRoles(userId, newRoles) {
  let rolesArray = Array.isArray(newRoles) ? newRoles : [newRoles];
  rolesArray = rolesArray.filter(
    (r) => r === "developer" || r === "admin" || r === "vip",
  );
  if (rolesArray.length === 0) {
    rolesArray = ["vip"];
  }
  const payload = { role: JSON.stringify(rolesArray), status: "privileged" };
  const response = await fetch(
    `${TABLE_URL}?id=eq.${encodeURIComponent(userId)}`,
    {
      method: "PATCH",
      headers: { ...headers, Prefer: "return=representation" },
      body: JSON.stringify(payload),
    },
  );
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.message || "Could not update user roles");
  }
  return (await response.json())[0];
}

export async function updateUserRole(userId, newRole) {
  if (newRole === "privileged" || newRole === "user") {
    return updateUserStatus(userId, newRole);
  }
  return updateUserRoles(userId, Array.isArray(newRole) ? newRole : [newRole]);
}

export async function createUserByAdmin({
  firstName,
  lastName = "",
  email,
  password,
  phone = "",
  status = "user",
  roles = ["user"],
}) {
  const cleanEmail = (email || "").trim();
  if (!cleanEmail) {
    throw new Error("Email/login is required");
  }
  if (!password || password.length < 4) {
    throw new Error("Password must be at least 4 characters");
  }

  // Check if a user with this email/login already exists
  const existing = await findByEmail(cleanEmail);
  if (existing) {
    throw new Error("User with this email/login already exists");
  }

  const phoneArray = Array.isArray(phone)
    ? phone
    : typeof phone === "string" && phone.trim()
      ? [phone.trim()]
      : [];

  // Hash the password with bcrypt (10 salt rounds)
  const bcrypt = await getBcrypt();
  const hashedPassword = await bcrypt.hash(password, 10);

  const isPriv = status === "privileged";
  let finalRoles;
  if (isPriv) {
    const filtered = (Array.isArray(roles) ? roles : [roles]).filter(
      (r) => r === "vip" || r === "admin" || r === "developer",
    );
    finalRoles = filtered.length > 0 ? filtered : ["vip"];
  } else {
    finalRoles = ["user"];
  }

  const payload = {
    firstname: (firstName || "").trim() || cleanEmail,
    lastname: (lastName || "").trim(),
    email: cleanEmail,
    password_hash: hashedPassword,
    phone: phoneArray,
    status: isPriv ? "privileged" : "user",
    role: JSON.stringify(finalRoles),
  };

  const response = await fetch(TABLE_URL, {
    method: "POST",
    headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify(payload),
  });

  if (
    response.status === 409 ||
    (await response.clone().text()).includes("23505")
  ) {
    throw new Error("User with this email/login already exists");
  }

  if (!response.ok) {
    const errText = await response.text();
    console.error("Could not create user:", errText);
    throw new Error("Could not create user in database");
  }

  const data = await response.json();
  const created = data && data[0];
  if (!created) {
    throw new Error("Failed to receive created user data");
  }

  const userStatus =
    created.status || (created.role === "privileged" ? "privileged" : "user");
  const userRoles = resolveUserRoles({
    status: userStatus,
    role: created.role,
  });

  return {
    ...created,
    status: userStatus,
    roles: userRoles,
    role: created.role,
  };
}

export async function updateUserByAdmin(
  userId,
  {
    firstName,
    lastName,
    email,
    phone,
    gender,
    password,
    status = "user",
    roles = ["user"],
  },
) {
  if (!userId) throw new Error("User ID is required");
  const cleanEmail = (email || "").trim().toLowerCase();
  if (!cleanEmail) throw new Error("Email/login is required");

  const phoneArray = Array.isArray(phone)
    ? phone.map((p) => String(p || "").trim()).filter(Boolean)
    : typeof phone === "string"
      ? phone
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean)
      : [];

  const isPriv = status === "privileged";
  let finalRoles;
  if (isPriv) {
    const filtered = (Array.isArray(roles) ? roles : [roles]).filter(
      (r) => r === "vip" || r === "admin" || r === "developer",
    );
    finalRoles = filtered.length > 0 ? filtered : ["vip"];
  } else {
    finalRoles = ["user"];
  }

  const normGender = String(gender || "").trim().toLowerCase();
  const safeGender = normGender === "male" || normGender === "female" ? normGender : null;

  const payload = {
    firstname: (firstName || "").trim() || cleanEmail,
    lastname: (lastName || "").trim() || null,
    email: cleanEmail,
    phone: phoneArray,
    gender: safeGender,
    status: isPriv ? "privileged" : "user",
    role: JSON.stringify(finalRoles),
  };

  if (password && String(password).trim()) {
    const cleanPass = String(password).trim();
    if (cleanPass.length < 4) {
      throw new Error("Password must be at least 4 characters");
    }
    const bcrypt = await getBcrypt();
    payload.password_hash = await bcrypt.hash(cleanPass, 10);
  }

  const response = await fetch(
    `${TABLE_URL}?id=eq.${encodeURIComponent(userId)}`,
    {
      method: "PATCH",
      headers: { ...headers, Prefer: "return=representation" },
      credentials: "same-origin",
      body: JSON.stringify(payload),
    },
  );
  if (
    response.status === 409 ||
    (await response.clone().text()).includes("23505")
  ) {
    throw new Error("User with this email/login already exists");
  }
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.message || err?.error || "Could not update user");
  }
  const rows = await response.json();
  const updated = rows?.[0];
  if (!updated) throw new Error("Could not update user");

  const userStatus =
    updated.status || (updated.role === "privileged" ? "privileged" : "user");
  const userRoles = resolveUserRoles({
    status: userStatus,
    role: updated.role,
  });
  return {
    ...updated,
    firstName: updated.firstname ?? updated.firstName ?? "",
    lastName: updated.lastname ?? updated.lastName ?? "",
    status: userStatus,
    roles: userRoles,
    role: updated.role,
  };
}

export async function deleteUserByAdmin(userId) {
  if (!userId) throw new Error("User ID is required");
  const encodedId = encodeURIComponent(userId);
  // Best-effort cleanup of dependent user rows (cart, favorites) before deleting user
  await Promise.all([
    fetch(`${restUrl("cart")}?user_id=eq.${encodedId}`, {
      method: "DELETE",
      credentials: "same-origin",
    }).catch(() => {}),
    fetch(`${restUrl("favorites")}?user_id=eq.${encodedId}`, {
      method: "DELETE",
      credentials: "same-origin",
    }).catch(() => {}),
  ]);

  const response = await fetch(`${TABLE_URL}?id=eq.${encodedId}`, {
    method: "DELETE",
    headers,
    credentials: "same-origin",
  });
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.message || err?.error || "Could not delete user");
  }
  return true;
}

export async function getUserPhones(userId) {
  const id = userId ?? getCookieUser()?.id;
  if (!id) return [];
  const response = await fetch(
    `${TABLE_URL}?select=phone&id=eq.${encodeURIComponent(id)}&limit=1`,
    { headers },
  );
  if (!response.ok) return [];
  const data = await response.json();
  return parseUserPhones(data?.[0]?.phone);
}

export async function saveUserPhone(userId, newPhone) {
  const id = userId ?? getCookieUser()?.id;
  if (!id) throw new Error("User ID is required");
  if (!newPhone || typeof newPhone !== "string" || !newPhone.trim()) {
    return await getUserPhones(id);
  }
  const cleanPhone = newPhone.trim();
  const current = await getUserPhones(id);
  const normNew = cleanPhone.replace(/[^\d+]/g, "");
  const exists = current.some((p) => p.replace(/[^\d+]/g, "") === normNew);
  if (exists) {
    return current;
  }
  const updated = [...current, cleanPhone];
  const response = await fetch(`${TABLE_URL}?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify({ phone: updated }),
  });
  if (!response.ok) {
    throw new Error("Could not save phone to profile");
  }
  return updated;
}

export async function deleteUserPhone(userId, phoneToDelete) {
  const id = userId ?? getCookieUser()?.id;
  if (!id) throw new Error("User ID is required");
  const current = await getUserPhones(id);
  const normDelete = phoneToDelete.replace(/[^\d+]/g, "");
  const updated = current.filter(
    (p) => p.replace(/[^\d+]/g, "") !== normDelete,
  );
  const response = await fetch(`${TABLE_URL}?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify({ phone: updated }),
  });
  if (!response.ok) {
    throw new Error("Could not delete phone");
  }
  return updated;
}

async function getRawUserAdresses(id) {
  const response = await fetch(
    `${TABLE_URL}?select=adresses&id=eq.${encodeURIComponent(id)}&limit=1`,
    { headers },
  );
  if (!response.ok) return [];
  const data = await response.json();
  const raw = data?.[0]?.adresses;
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") return [raw];
  return [];
}

export async function getUserAddresses(userId) {
  const id = userId ?? getCookieUser()?.id;
  if (!id) return [];
  const raw = await getRawUserAdresses(id);
  return raw.filter((item) => !(item && typeof item === "object" && item.__type === "oauth_google"));
}

export async function saveUserAddress(userId, newAddress) {
  const id = userId ?? getCookieUser()?.id;
  if (!id) throw new Error("User ID is required");
  const raw = await getRawUserAdresses(id);
  const metaEntries = raw.filter(
    (item) => item && typeof item === "object" && item.__type === "oauth_google",
  );
  const current = raw.filter(
    (item) => !(item && typeof item === "object" && item.__type === "oauth_google"),
  );
  const addressToSave = {
    id:
      newAddress.id ||
      `addr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    recipientName: newAddress.recipientName || "",
    country: newAddress.country || "",
    city: newAddress.city || "",
    street: newAddress.street || "",
    postalCode: newAddress.postalCode || "",
    savedAt: new Date().toISOString(),
  };
  const updated = [...current, addressToSave, ...metaEntries];
  const response = await fetch(`${TABLE_URL}?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify({ adresses: updated }),
  });
  if (!response.ok) {
    throw new Error("Could not save address to profile");
  }
  return addressToSave;
}

export async function deleteUserAddress(userId, addressId) {
  const id = userId ?? getCookieUser()?.id;
  if (!id) throw new Error("User ID is required");
  const raw = await getRawUserAdresses(id);
  const metaEntries = raw.filter(
    (item) => item && typeof item === "object" && item.__type === "oauth_google",
  );
  const updatedAddresses = raw.filter(
    (addr) =>
      !(addr && typeof addr === "object" && addr.__type === "oauth_google") &&
      addr.id !== addressId,
  );
  const response = await fetch(`${TABLE_URL}?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify({ adresses: [...updatedAddresses, ...metaEntries] }),
  });
  if (!response.ok) {
    throw new Error("Could not delete address");
  }
  return updatedAddresses;
}
