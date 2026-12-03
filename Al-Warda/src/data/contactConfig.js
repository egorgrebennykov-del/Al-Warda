import { OPERATOR_CONFIG, isOperatorIdentityConfirmed } from "./operatorConfig.js";

/**
 * Storefront contact details derived from the single centralized OPERATOR_CONFIG.
 * Placeholders remain until real operator contact details are confirmed.
 */
export const STORE_CONTACT_CONFIG = {
  isConfirmed: isOperatorIdentityConfirmed(OPERATOR_CONFIG),
  email: OPERATOR_CONFIG.contactEmail,
  phone: OPERATOR_CONFIG.phone,
  postalAddress: OPERATOR_CONFIG.postalAddress,
  workingHours: OPERATOR_CONFIG.workingHours,
};
