/**
 * Centralized Authoritative Store, Operator & Launch-Readiness Configuration
 * (Single Source of Truth)
 *
 * Used across LegalPage.jsx, legalPagesData.js, server/legalSsrHtml.js,
 * contactConfig.js, Footer.jsx, Checkout.jsx, blazoDelivery.js, and server/worker.js.
 *
 * ABSOLUTE COMPLIANCE RULES:
 * - Never invent EIK/BULSTAT, VAT IDs, registered company seats, courier contracts,
 *   or regulatory approvals.
 * - Never store or expose the owner's EGN.
 * - Hungary (HU) remains disabled until explicitly approved after legal, tax, and
 *   shipping verification.
 */

export const LAUNCH_STAGE = {
  DEVELOPMENT: "development",
  LEGAL_SETUP_IN_PROGRESS: "legal_setup_in_progress",
  READY_FOR_OWNER_REVIEW: "ready_for_owner_review",
  APPROVED_FOR_PRODUCTION: "approved_for_production",
};

export const SUPPORTED_DESTINATION_COUNTRIES = [
  { code: "BG", nameEn: "Bulgaria", nameLocal: "България", language: "bg", currency: "EUR" },
  { code: "RO", nameEn: "Romania", nameLocal: "România", language: "ro", currency: "RON" },
  { code: "GR", nameEn: "Greece", nameLocal: "Ελλάδα", language: "el", currency: "EUR" },
];

export const DISABLED_DESTINATION_COUNTRIES = [
  {
    code: "HU",
    nameEn: "Hungary",
    reason: "Disabled pending shipping, tax, and Hungarian legal/labelling verification and owner approval.",
  },
];

export const OPERATOR_CONFIG = {
  // Operational & launch-readiness stage flags
  launchStage: LAUNCH_STAGE.LEGAL_SETUP_IN_PROGRESS,
  isPreLaunchMode: false,
  isRegisteredCompany: false,
  courierContractConfirmed: false,
  cosmeticsComplianceVerified: false,

  // Public storefront identity
  brandName: "Al-Warda",
  tradingName: "Al-Warda Parfumes",
  websiteUrl: "https://al-warda.egor-grebennykov.workers.dev",

  // Confirmed owner & contact details (source of truth; EGN is NEVER stored or published)
  legalName: "Yegor Grebennykov (Егор Гребенников)",
  legalNameLatin: "Yegor Grebennykov",
  legalNameBulgarian: "Егор Гребенников",
  legalForm: "Individual (no Bulgarian commercial entity registered yet)",
  country: "Bulgaria",
  countryCode: "BG",
  postalAddress: "ВК „Ясен“, к.к. Слънчев бряг, 8240, Bulgaria",
  postalAddressNote:
    "Owner residence address provided for identification; official registered business address will be updated upon company registration.",
  contactEmail: "alwardaperf@gmail.com",
  privacyEmail: "alwardaperf@gmail.com",
  returnsEmail: "alwardaperf@gmail.com",
  phone: "+359879485078",
  workingHours: "By email or phone inquiry (fixed support hours will be published before commercial launch)",

  // Commercial / company registration details (NEVER invented before registration)
  commercialRegister: "Not yet registered — Bulgarian Commercial Register filing pending",
  registrationNumber: "Not yet registered (EIK / BULSTAT pending)",
  vatNumber: "Not yet registered (VAT registration pending)",
  nraEshopRegistration: "Pending (Bulgarian NRA Ordinance N-18 Annex No. 33 registration required before first sale)",

  // Supported markets, payments & fulfilment (strictly truthful)
  supportedCountries: SUPPORTED_DESTINATION_COUNTRIES,
  disabledCountries: DISABLED_DESTINATION_COUNTRIES,
  supportedPaymentMethods: ["paypal"],
  paymentProviderName: "PayPal (Europe) S.à r.l. et Cie, S.C.A.",
  potentialCouriers: ["Econt", "Speedy"],
  shippingContractStatus:
    "No courier contract confirmed yet. Perfume shipments (UN 1266, Class 3 flammable liquids) require written carrier approval and verified tariffs before commercial orders.",

  // Supplier (publicly verified B2B wholesaler)
  primarySupplierName: "Luxus Aroma GmbH (AromaDeal)",
  primarySupplierUrl: "https://aromadeal.de/",

  // Data Protection Officer
  dpoDetails:
    "No Data Protection Officer has been designated (not legally required at current scale). Privacy requests can be sent to alwardaperf@gmail.com.",
};

export const STORE_CONFIG = OPERATOR_CONFIG;

function isPlaceholder(value) {
  const s = String(value || "").trim();
  return !s || (s.includes("[") && s.includes("]"));
}

/**
 * Returns true ONLY when minimum required operator identity & contact fields
 * contain real non-placeholder values.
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

/**
 * Checks whether a destination country ISO-2 code is enabled for Al-Warda sales.
 * Initial target countries: BG, RO, GR. Hungary (HU) and unverified countries are blocked.
 */
export function isDestinationCountryAllowed(countryCode, config = OPERATOR_CONFIG) {
  const code = String(countryCode || "").trim().toUpperCase();
  if (!code) return false;
  const list = Array.isArray(config?.supportedCountries)
    ? config.supportedCountries
    : SUPPORTED_DESTINATION_COUNTRIES;
  return list.some((c) => c.code === code);
}

/**
 * Evaluates technical, legal, and operational launch readiness without combining
 * them into a misleading single "READY" flag.
 */
export function evaluateLaunchReadiness(config = OPERATOR_CONFIG) {
  const blockers = [];

  if (!isOperatorIdentityConfirmed(config)) {
    blockers.push("Operator identity and contact details are incomplete.");
  }
  if (!config.isRegisteredCompany) {
    blockers.push(
      "Bulgarian commercial entity registration (EOOD/ET) and EIK/BULSTAT are not yet completed.",
    );
  }
  if (!config.courierContractConfirmed) {
    blockers.push(
      "Courier contract and written perfume (UN 1266 Class 3) shipping approval with Econt/Speedy are not yet confirmed.",
    );
  }
  if (!config.cosmeticsComplianceVerified) {
    blockers.push(
      "Per-SKU EU Cosmetics Regulation (EC) 1223/2009 verification (Responsible Person, INCI, BG/RO/EL labels) is not yet completed.",
    );
  }
  if (config.launchStage !== LAUNCH_STAGE.APPROVED_FOR_PRODUCTION) {
    blockers.push(
      `Store launch stage is "${config.launchStage}" (must be "${LAUNCH_STAGE.APPROVED_FOR_PRODUCTION}" after owner approval).`,
    );
  }

  return {
    launchStage: config.launchStage,
    canAcceptLivePublicOrders: blockers.length === 0,
    isRegisteredCompany: Boolean(config.isRegisteredCompany),
    courierContractConfirmed: Boolean(config.courierContractConfirmed),
    cosmeticsComplianceVerified: Boolean(config.cosmeticsComplianceVerified),
    blockers,
  };
}
