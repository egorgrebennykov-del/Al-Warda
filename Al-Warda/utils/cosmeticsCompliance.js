/**
 * Cosmetics Regulation (EC) No 1223/2009 compliance verification model & publication gate.
 *
 * Distinguishes between:
 * - On-label / consumer-facing statutory fields (Art. 19 Reg. 1223/2009)
 * - Internal business / supply-chain traceability records (Art. 7 & Art. 11)
 *
 * Products without explicit human verification and complete mandatory fields
 * ALWAYS default to "NOT VERIFIED" and are never auto-approved.
 */

export const COSMETICS_STATUS = {
  VERIFIED: "VERIFIED",
  NOT_VERIFIED: "NOT VERIFIED",
};

export const REQUIRED_LABEL_FIELDS = [
  "inciIngredients",
  "responsiblePersonName",
  "responsiblePersonAddress",
  "countryOfOrigin",
  "batchNumber",
  "paoOrExpiry",
  "warnings",
];

export const REQUIRED_BUSINESS_RECORDS = [
  "manufacturerName",
  "supplierName",
  "proofOfPurchaseRef",
  "labelPhotoUrls",
];

function hasNonEmptyValue(val) {
  if (Array.isArray(val)) return val.length > 0 && val.every((v) => String(v || "").trim().length > 0);
  return typeof val === "string" ? val.trim().length > 0 : Boolean(val);
}

/**
 * Evaluates a product row against Regulation (EC) No 1223/2009 mandatory fields.
 * Never fabricates missing information or auto-approves incomplete rows.
 */
export function evaluateCosmeticsCompliance(perfume) {
  const compliance =
    perfume?.info?.cosmeticsCompliance && typeof perfume.info.cosmeticsCompliance === "object"
      ? perfume.info.cosmeticsCompliance
      : {};

  const missingLabelFields = REQUIRED_LABEL_FIELDS.filter(
    (field) => !hasNonEmptyValue(compliance[field]),
  );
  const missingBusinessRecords = REQUIRED_BUSINESS_RECORDS.filter(
    (field) => !hasNonEmptyValue(compliance[field]),
  );

  const explicitlyVerified = compliance.verified === true && Boolean(compliance.verifiedBy);
  const isComplete =
    missingLabelFields.length === 0 &&
    missingBusinessRecords.length === 0 &&
    explicitlyVerified;

  return {
    status: isComplete ? COSMETICS_STATUS.VERIFIED : COSMETICS_STATUS.NOT_VERIFIED,
    missingLabelFields,
    missingBusinessRecords,
    explicitlyVerified,
    verifiedAt: compliance.verifiedAt || null,
    verifiedBy: compliance.verifiedBy || null,
  };
}

/**
 * System-level publication gate: when `requireCosmeticsVerified` is enabled,
 * prevents `NOT VERIFIED` products from being published for commercial sale.
 */
export function canPublishProductCommercially(
  perfume,
  { requireCosmeticsVerified = false } = {},
) {
  if (!perfume) return false;
  if (perfume.in_stock === false || perfume.inStock === false) return false;
  if (perfume.info?.googleTrends?.hiddenFromSite === true) return false;
  if (requireCosmeticsVerified) {
    return evaluateCosmeticsCompliance(perfume).status === COSMETICS_STATUS.VERIFIED;
  }
  return true;
}
