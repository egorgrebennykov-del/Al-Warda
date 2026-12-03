export const PUBLICATION_STATUS = {
  DRAFT: "Draft",
  AWAITING_BUSINESS_INFO: "Awaiting business information",
  AWAITING_LEGAL_REVIEW: "Awaiting legal review",
  APPROVED: "Approved for publication",
};

export const LEGAL_PAGE_REGISTRY = [
  {
    route: "/terms",
    slug: "terms",
    title: "Terms and Conditions",
    version: "1.0",
    lastUpdated: "[DATE]",
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "[DATE]",
      "[FULL LEGAL NAME]",
      "[LEGAL FORM]",
      "[EIK, IF APPLICABLE]",
      "[VAT NUMBER, IF APPLICABLE]",
      "[REGISTERED ADDRESS]",
      "[OFFICIAL CUSTOMER SERVICE EMAIL]",
      "[PHONE NUMBER, IF APPLICABLE]",
      "[POSTAL ADDRESS]",
    ],
  },
  {
    route: "/privacy-policy",
    slug: "privacy-policy",
    title: "Privacy Policy",
    version: "1.2",
    lastUpdated: "3 December 2026",
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "[FULL LEGAL NAME OR REGISTERED COMPANY NAME]",
      "[LEGAL FORM]",
      "[STREET, NUMBER, POSTCODE, CITY, COUNTRY]",
      "[REGISTRATION NUMBER, IF APPLICABLE]",
      "[VAT NUMBER, IF REGISTERED]",
      "[OFFICIAL CONTACT EMAIL]",
      "[PRIVACY CONTACT EMAIL]",
      "[PERIOD OR CRITERIA]",
      "[APPLICABLE STATUTORY PERIOD]",
      "[PERIOD]",
      "[PERIOD NECESSARY TO DOCUMENT CONSENT AND COMPLIANCE]",
      "[ACTUAL STORAGE DURATION]",
      "[VERIFY CURRENT OFFICIAL AUTHORITY ADDRESS BEFORE PUBLICATION]",
      "[FULL LEGAL NAME]",
      "[REGISTERED POSTAL ADDRESS]",
    ],
  },
  {
    route: "/cookie-policy",
    slug: "cookie-policy",
    title: "Cookie Policy",
    version: "1.1",
    lastUpdated: "3 December 2026",
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: ["[FULL LEGAL NAME]", "[CONTACT EMAIL]"],
  },
  {
    route: "/returns-refunds",
    slug: "returns-refunds",
    title: "Returns and Refunds",
    version: "1.0",
    lastUpdated: "[DATE]",
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "[DATE]",
      "[RETURNS EMAIL]",
      "[RETURN POSTAL ADDRESS]",
      "[FULL LEGAL SELLER NAME]",
      "[SELLER POSTAL ADDRESS]",
    ],
  },
  {
    route: "/shipping",
    slug: "shipping",
    title: "Shipping and Delivery",
    version: "1.0",
    lastUpdated: "[DATE]",
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "[DATE]",
      "[CUSTOMER SERVICE EMAIL]",
      "[PHONE NUMBER, IF AVAILABLE]",
    ],
  },
  {
    route: "/legal-information",
    slug: "legal-information",
    title: "Legal Information",
    version: "1.1",
    lastUpdated: "3 December 2026",
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "[FULL OFFICIAL LEGAL NAME]",
      "[LEGAL FORM]",
      "[STREET AND NUMBER, POSTCODE, CITY, COUNTRY]",
      "[COUNTRY]",
      "[REGISTER NAME, IF APPLICABLE]",
      "[OFFICIAL REGISTRATION NUMBER, IF APPLICABLE]",
      "[VAT NUMBER, IF APPLICABLE]",
      "[OFFICIAL BUSINESS EMAIL]",
      "[BUSINESS TELEPHONE, IF APPLICABLE]",
      "[FULL POSTAL ADDRESS]",
      "[ACCURATE DESCRIPTION OF PRODUCTS AND SERVICES]",
      "[FULL LEGAL NAME]",
    ],
  },
  {
    route: "/contact",
    slug: "contact",
    title: "Contact Al-Warda",
    version: "1.0",
    lastUpdated: "[DATE]",
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "[OFFICIAL CUSTOMER SERVICE EMAIL]",
      "[PHONE NUMBER, IF AVAILABLE]",
      "[POSTAL ADDRESS]",
      "[CONFIRMED WORKING HOURS]",
    ],
  },
];

export const MODEL_WITHDRAWAL_FORM_TEXT = `Model Withdrawal Form

To: [FULL LEGAL SELLER NAME]
Address: [SELLER POSTAL ADDRESS]
Email: [RETURNS EMAIL]

I hereby give notice that I withdraw from my contract of sale of the following goods:

- Product name:
- Order number:
- Date of order:
- Date of receipt:
- Consumer name:
- Consumer address:
- Consumer email:

Signature (only if this form is submitted on paper):

Date:

This form is optional. Customers may exercise their right of withdrawal through another unequivocal statement.

Do not require customers to use this specific form.`;
