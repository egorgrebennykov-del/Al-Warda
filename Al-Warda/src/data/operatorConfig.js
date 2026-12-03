/**
 * Centralized Operator & Pre-Launch Identity Configuration (Single Source of Truth)
 *
 * Used across LegalPage.jsx, server/legalSsrHtml.js, contactConfig.js, and Footer.jsx.
 *
 * IMPORTANT:
 * - The business/company is NOT yet registered (`isRegisteredCompany: false`).
 * - Do NOT invent legal names, addresses, emails, EIK, or VAT numbers.
 * - Replace bracketed [PLACEHOLDERS] below ONLY with verified details supplied by the operator.
 * - `isOperatorIdentityConfirmed()` automatically returns `false` while any required
 *   pre-launch field still contains a bracketed placeholder.
 */

export const OPERATOR_CONFIG = {
  // Operational stage flags
  isPreLaunchMode: false,
  isRegisteredCompany: false,

  // Public storefront identity
  tradingName: "Al-Warda Parfumes",
  websiteUrl: "https://al-warda.egor-grebennykov.workers.dev",

  // Pre-launch operator details (REQUIRED before running public Instagram ads)
  legalName: "[FULL LEGAL NAME OF OPERATOR]",
  legalForm: "Pre-launch individual operator (company not yet registered)",
  postalAddress: "[FULL POSTAL ADDRESS: STREET, NUMBER, POSTCODE, CITY, COUNTRY]",
  contactEmail: "alwardaperf@gmail.com",
  privacyEmail: "alwardaperf@gmail.com",
  phone: "[TELEPHONE NUMBER, IF PROVIDED]",
  workingHours: "[CONFIRMED WORKING HOURS]",

  // Commercial / company registration details (ONLY after company registration)
  commercialRegister: "Not applicable — company not yet registered (pre-launch stage)",
  registrationNumber: "Not applicable — company not yet registered (pre-launch stage)",
  vatNumber: "Not applicable — company not yet registered (pre-launch stage)",

  // Data Protection Officer (remove/set null if not legally required)
  dpoDetails:
    "No Data Protection Officer has been designated. Privacy requests can be sent to the privacy contact email above.",
};

function isPlaceholder(value) {
  const s = String(value || "").trim();
  return !s || (s.includes("[") && s.includes("]"));
}

/**
 * Returns true ONLY when minimum required pre-launch operator identity fields
 * (legalName, postalAddress, contactEmail, privacyEmail) contain real non-placeholder values.
 */
export function isOperatorIdentityConfirmed(config = OPERATOR_CONFIG) {
  return (
    !isPlaceholder(config.legalName) &&
    !isPlaceholder(config.postalAddress) &&
    !isPlaceholder(config.contactEmail) &&
    !isPlaceholder(config.privacyEmail) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(config.contactEmail).trim()) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(config.privacyEmail).trim())
  );
}

/**
 * Lists every operator field still containing an unresolved placeholder.
 */
export function getMissingOperatorFields(config = OPERATOR_CONFIG) {
  const required = ["legalName", "postalAddress", "contactEmail", "privacyEmail"];
  return required.filter((k) => isPlaceholder(config[k]));
}
