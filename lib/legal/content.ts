export const TERMS_VERSION = "1.0"
export const PRIVACY_VERSION = "1.0"

export type LegalSection = {
  heading: string
  paragraphs: string[]
}

export function replaceAgency(text: string, agency: string): string {
  return text.replaceAll("{agency}", agency)
}

export const TERMS_SECTIONS: LegalSection[] = [
  {
    heading: "Services scope",
    paragraphs: [
      "These terms govern the design, development and related professional services (\"Services\") that {agency} (\"we\", \"us\") provides to you (\"Client\") under quotations, invoices and the client portal. The scope, deliverables and timelines for each engagement are those described in the quotation or statement of work accepted for that engagement.",
      "You may use the client portal to review quotations and invoices, follow project progress and make payments. Portal access is personal to the named contact on your account. Please keep your sign-in details confidential and tell us promptly if you believe your account has been compromised.",
    ],
  },
  {
    heading: "Quotations and prices",
    paragraphs: [
      "A quotation is valid for 3 days from the date it is issued, unless a different validity period is stated on the quotation. After that period we may revise prices, scope or availability, and a fresh quotation will be needed before work starts.",
      "Quotations are based on the information available when they were prepared and exclude taxes unless stated otherwise. If the scope changes materially, or if work is paused at your request for more than 30 days, we may issue a revised quotation for the remaining work.",
    ],
  },
  {
    heading: "Payment terms",
    paragraphs: [
      "Invoices are due on or before the due date shown on the invoice. Please pay through the payment link or the method shown on your invoice, and quote the invoice number with your payment.",
      "Late payments may attract interest of 1.5% per month, or the maximum rate permitted by law if lower, on the outstanding amount from the due date until payment is received. If an amount remains unpaid, we may pause work, suspend portal access or withhold deliverables until the account is brought current.",
      "If you believe an invoice contains an error, please raise it within 7 days of the invoice date so we can investigate. Amounts properly paid are non-refundable except where these terms or applicable law provide otherwise.",
    ],
  },
  {
    heading: "Revisions",
    paragraphs: [
      "Each deliverable or milestone includes up to 2 rounds of revisions within the agreed scope. A revision round is one consolidated set of comments you send after reviewing a deliverable.",
      "New features, changed requirements or a redesign after approval are additional work rather than revisions and will be quoted separately before we proceed.",
    ],
  },
  {
    heading: "Intellectual property",
    paragraphs: [
      "Until the relevant invoice is paid in full, all deliverables and work product remain our property, and you may use proofs and previews only to review the work.",
      "On receipt of full payment, ownership of the final deliverables transfers to you, subject to third-party and open-source components, which remain under their own licences. We retain the right to reuse general know-how, techniques and non-confidential elements created during the engagement, and to describe the work in our portfolio unless you ask us not to.",
    ],
  },
  {
    heading: "Confidentiality",
    paragraphs: [
      "Each party agrees to keep the other party's non-public information confidential and to use it only to perform these terms. Information that becomes public without breach of this section, or that the receiving party already knew or receives from a third party without a duty of confidence, is not confidential under this section.",
      "We may disclose confidential information where required by law or by a competent authority. This section continues for 3 years after disclosure.",
    ],
  },
  {
    heading: "Termination",
    paragraphs: [
      "Either party may terminate an engagement on written notice. You remain liable for work completed and costs reasonably incurred up to termination, and for amounts already invoiced under these terms.",
      "On termination we will make the paid-for deliverables available to you and may withdraw portal access once final amounts are settled and handover is complete.",
    ],
  },
  {
    heading: "Limitation of liability",
    paragraphs: [
      "To the maximum extent permitted by law, our total liability arising out of or in connection with the Services is capped at the fees actually paid by you for the engagement giving rise to the claim. We are not liable for indirect or consequential loss, including lost profits or revenue, even if advised of the possibility of such loss.",
      "Nothing in these terms limits liability that cannot be limited under applicable law.",
    ],
  },
  {
    heading: "Governing law",
    paragraphs: [
      "These terms are governed by the laws of India. The parties will first try to resolve any dispute in good faith, and subject to applicable law the courts at [City], India have exclusive jurisdiction over any dispute arising from these terms.",
    ],
  },
  {
    heading: "Changes to these terms",
    paragraphs: [
      "We may update these terms from time to time. Material changes will be notified to you, and the version you accepted will be recorded on your account. Continuing an engagement after updated terms take effect constitutes acceptance of the updated terms.",
      "If any provision of these terms is held unenforceable, the remaining provisions continue in effect.",
    ],
  },
  {
    heading: "Contact",
    paragraphs: [
      "Questions about these terms can be sent to {agency} at [contact email] or [contact phone].",
    ],
  },
]

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: "Information we collect",
    paragraphs: [
      "We collect the information needed to run your account and engagements: your name and email address, the client and project details associated with your account, quotations, invoices and payment records, documents you share with us, and your communications with us.",
      "We also record technical information where it is relevant to security and consent, such as your IP address and browser user agent when you accept these terms, and standard server logs generated when you use the portal.",
      "Payment card details are collected and processed by our payment provider and are not stored on our systems.",
    ],
  },
  {
    heading: "How we use your information",
    paragraphs: [
      "We use your information to provide the Services, operate the client portal, issue quotations and invoices, take payments, send service communications such as payment confirmations and acceptance receipts, protect accounts against misuse, and comply with our legal and accounting obligations.",
      "We do not sell personal data, and we do not use it for advertising.",
    ],
  },
  {
    heading: "Processors and sharing",
    paragraphs: [
      "We share personal data only with the processors needed to run the Services: Razorpay for payment processing, Appwrite for hosting, authentication and database services, and our email providers for transactional messages such as invitations and receipts.",
      "We may also disclose information where required by law or by a lawful request from a competent authority.",
    ],
  },
  {
    heading: "Retention",
    paragraphs: [
      "We keep account and project information while your account is active and for as long as needed to provide the Services and meet our legal and accounting obligations. Invoice and payment records are retained for the periods required by applicable Indian tax and company law, and records of terms acceptance are retained to evidence your consent.",
      "When information is no longer needed for these purposes, we delete it or make it anonymous.",
    ],
  },
  {
    heading: "Your rights",
    paragraphs: [
      "In line with the Digital Personal Data Protection Act, 2023, you may request access to your personal data, correction of inaccurate data, erasure of data that is no longer needed (subject to legal retention duties), and withdrawal of consent for optional processing. To make a request, contact {agency} at [contact email].",
      "We will respond to verified requests within a reasonable time and in accordance with applicable law.",
    ],
  },
  {
    heading: "Cookies",
    paragraphs: [
      "We use a session cookie to keep you signed in and to protect your account. We do not use advertising or behavioural tracking cookies.",
    ],
  },
  {
    heading: "Security and contact",
    paragraphs: [
      "We apply reasonable technical and organisational safeguards, including access controls and encrypted connections, to protect personal data. No system is completely secure, so please also keep your sign-in details confidential.",
      "Questions or grievances about this policy can be sent to {agency} at [contact email] or [contact phone].",
    ],
  },
]
