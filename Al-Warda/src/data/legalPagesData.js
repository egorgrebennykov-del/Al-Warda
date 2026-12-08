import { OPERATOR_CONFIG } from "./operatorConfig.js";

export const PUBLICATION_STATUS = {
  DRAFT: "Draft",
  AWAITING_BUSINESS_INFO: "Awaiting business information",
  AWAITING_LEGAL_REVIEW: "Awaiting legal review",
  APPROVED: "Approved for publication",
};

const CURRENT_DOC_DATE = "6 December 2026";

export const LEGAL_PAGE_REGISTRY = [
  {
    route: "/terms",
    slug: "terms",
    title: "Terms and Conditions",
    version: "1.1",
    lastUpdated: CURRENT_DOC_DATE,
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "Bulgarian company registration (EIK / legal form)",
      "VAT registration number (if applicable)",
      "Confirmed courier contract and shipping tariffs",
    ],
  },
  {
    route: "/privacy-policy",
    slug: "privacy-policy",
    title: "Privacy Policy",
    version: "1.4",
    lastUpdated: CURRENT_DOC_DATE,
    publicationStatus: PUBLICATION_STATUS.AWAITING_LEGAL_REVIEW,
    unresolvedPlaceholders: [
      "Bulgarian company registration (EIK / legal form)",
      "Owner verification of signed Data Processing Agreements (Cloudflare, Nhost, EmailJS, Google)",
    ],
  },
  {
    route: "/cookie-policy",
    slug: "cookie-policy",
    title: "Cookie Policy",
    version: "1.3",
    lastUpdated: CURRENT_DOC_DATE,
    publicationStatus: PUBLICATION_STATUS.AWAITING_LEGAL_REVIEW,
    unresolvedPlaceholders: [
      "Final live-site browser cookie verification after production deployment",
    ],
  },
  {
    route: "/returns-refunds",
    slug: "returns-refunds",
    title: "Returns and Refunds",
    version: "1.1",
    lastUpdated: CURRENT_DOC_DATE,
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "Registered company name and final return postal address after business registration",
    ],
  },
  {
    route: "/shipping",
    slug: "shipping",
    title: "Shipping and Delivery",
    version: "1.1",
    lastUpdated: CURRENT_DOC_DATE,
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "Confirmed courier contracts (Econt / Speedy) and written perfume shipping conditions",
      "Verified shipping rates and transit estimates for BG, RO, GR",
    ],
  },
  {
    route: "/legal-information",
    slug: "legal-information",
    title: "Legal Information",
    version: "1.3",
    lastUpdated: CURRENT_DOC_DATE,
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "Bulgarian Commercial Register EIK number",
      "VAT identification number (if applicable)",
      "NRA Ordinance N-18 e-shop registration confirmation",
    ],
  },
  {
    route: "/contact",
    slug: "contact",
    title: "Contact Al-Warda",
    version: "1.1",
    lastUpdated: CURRENT_DOC_DATE,
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "Confirmed customer support working hours",
      "Registered business seat address (once registered)",
    ],
  },
];

export function buildModelWithdrawalFormText(fields = {}) {
  return `Model Withdrawal Form

To: ${OPERATOR_CONFIG.legalName} (${OPERATOR_CONFIG.tradingName})
Address: ${OPERATOR_CONFIG.postalAddress}
Email: ${OPERATOR_CONFIG.returnsEmail}

I hereby give notice that I withdraw from my contract of sale of the following goods:

- Product name: ${fields.productName || ""}
- Order number: ${fields.orderNumber || ""}
- Date of order: ${fields.orderDate || ""}
- Date of receipt: ${fields.receiptDate || ""}
- Consumer name: ${fields.consumerName || ""}
- Consumer address: ${fields.consumerAddress || ""}
- Consumer email: ${fields.consumerEmail || ""}

Signature (only if this form is submitted on paper):

Date: ${fields.date || ""}

This form is optional. Customers may exercise their right of withdrawal through another unequivocal statement.`;
}

export const MODEL_WITHDRAWAL_FORM_TEXT = buildModelWithdrawalFormText();
