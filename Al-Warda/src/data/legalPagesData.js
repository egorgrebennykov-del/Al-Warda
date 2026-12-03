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
    version: "1.3",
    lastUpdated: "3 December 2026",
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "[FULL LEGAL NAME OF THE INDIVIDUAL OR COMPANY]",
      "[LEGAL FORM, IF APPLICABLE]",
      "[FULL POSTAL ADDRESS]",
      "[OFFICIAL CONTACT EMAIL]",
      "[COMPANY/TRADE REGISTER NUMBER, IF APPLICABLE]",
      "[PRIVACY CONTACT EMAIL]",
      "[DPO NAME AND CONTACT DETAILS, IF A DPO IS LEGALLY REQUIRED OR HAS BEEN APPOINTED]",
      "[INSERT VERIFIED PROVIDER LIST AND WHAT DATA EACH RECEIVES]",
      "[LIST ACTUAL TRANSFERS AND SAFEGUARDS, OR STATE THAT NO SUCH TRANSFERS ARE MADE AFTER VERIFYING THIS]",
      "[PERIOD REQUIRED UNDER APPLICABLE BULGARIAN LAW]",
      "[CHOOSE AND COMPLETE ONE OPTION]",
      "[LEGAL NAME]",
      "[POSTAL ADDRESS]",
    ],
  },
  {
    route: "/cookie-policy",
    slug: "cookie-policy",
    title: "Cookie Policy",
    version: "1.2",
    lastUpdated: "3 December 2026",
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "[LIST EACH VERIFIED THIRD-PARTY COOKIE OR SIMILAR TECHNOLOGY, ITS PROVIDER, PURPOSE AND DURATION. IF NONE ARE USED, STATE THIS ONLY AFTER VERIFYING THE LIVE SITE.]",
      "[OFFICIAL CONTACT EMAIL]",
    ],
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
    version: "1.2",
    lastUpdated: "3 December 2026",
    publicationStatus: PUBLICATION_STATUS.AWAITING_BUSINESS_INFO,
    unresolvedPlaceholders: [
      "[EXACT NAME AS SHOWN IN OFFICIAL DOCUMENTS]",
      "[LEGAL FORM, IF APPLICABLE]",
      "[FULL POSTAL ADDRESS: STREET, NUMBER, POSTCODE, CITY, COUNTRY]",
      "[OFFICIAL EMAIL ADDRESS]",
      "[TELEPHONE NUMBER, IF YOU CHOOSE TO PROVIDE ONE]",
      "[NAME OF THE OFFICIAL REGISTER, IF REGISTERED]",
      "[OFFICIAL REGISTRATION NUMBER, IF APPLICABLE]",
      "[VALID VAT ID, IF THE ACTIVITY IS SUBJECT TO VAT]",
      "[ADAPT THIS SECTION TO THE ACTUAL CHECKOUT AND TAX TREATMENT.]",
      "[LINK, IF AVAILABLE]",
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
Email: alwardaperf@gmail.com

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
