export const RETURN_EMAIL_LANGUAGES = Object.freeze(["en", "bg", "ru", "ro", "el", "hu"]);

export function normalizeReturnEmailLanguage(value) {
  const language = String(value || "").trim().toLowerCase().split(/[-_]/)[0];
  return RETURN_EMAIL_LANGUAGES.includes(language) ? language : null;
}
