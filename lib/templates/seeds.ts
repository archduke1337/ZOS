import type { TemplateKind } from "@/lib/appwrite/types"

/**
 * Starter template drafts for the templates library. These are ordinary rows
 * once seeded: edit them in the Templates library before relying on them, and
 * fill in the bracketed bank placeholders in the invoice template.
 *
 * Seeding itself (scripts/setup-database.ts, like DEFAULT_ROLES) is wired up
 * by the integrator; this list is the single source of the default content.
 */
export interface TemplateSeed {
  kind: TemplateKind
  name: string
  description: string
  body: string
}

export const DEFAULT_TEMPLATES: TemplateSeed[] = [
  {
    kind: "invoice",
    name: "Standard payment terms",
    description: "Payment due date, accepted methods and a brief late-payment note for invoice notes.",
    body: `Payment terms

Invoice {{invoice_number}} for {{amount}} is due by {{due_date}}.

Please pay by bank transfer, UPI or card using the details on this invoice. If you are paying by transfer, include the invoice number as the payment reference so we can match it quickly.

If anything on this invoice looks incorrect, please let us know before the due date and we will reissue it.

A late-payment fee may apply to amounts unpaid after {{due_date}}. Thank you for your business.`,
  },
  {
    kind: "invoice",
    name: "Bank transfer details + thank you",
    description: "Bank-transfer instructions with placeholders to fill in, plus a short thank-you note.",
    body: `Thank you, {{client_name}} — please use the bank details below for this payment.

Bank: [Bank]
Account name: [Account Name]
Account number: [Account Number]
IFSC: [IFSC]
Branch: [Branch]

Please include your invoice number as the transfer reference. Once payment is made, send us the UTR/reference number and we will confirm receipt right away.

Replace the bracketed details above with the current account details before sending this invoice.`,
  },
  {
    kind: "quotation",
    name: "Standard proposal cover",
    description: "Short opening note for a quotation: what the proposal covers and how long pricing holds.",
    body: `Thank you for asking us to look at {{project_name}}.

This quotation sets out the scope, deliverables, timeline and investment for the work described below. Pricing in this document is based on the information currently available and holds until {{valid_until}}.

If any part of the scope changes, we will confirm the revised investment in writing before proceeding, so there are no surprises later.

We would be glad to walk you through this proposal on a short call.`,
  },
  {
    kind: "quotation",
    name: "3-day validity offer",
    description: "Urgency variant: pricing explicitly valid for 3 days from the quotation date.",
    body: `This quotation is valid for 3 days from the date of issue, until {{valid_until}}.

The pricing and availability in this offer are reserved for that period only. After {{valid_until}}, we may need to revisit the quote if team availability or third-party costs have changed.

To accept, simply reply confirming you would like to proceed and we will hold the slot and share next steps.

Questions before then? We are happy to clarify anything in the scope or timeline.`,
  },
  {
    kind: "quotation",
    name: "Scope and assumptions",
    description: "Scope paragraph plus the usual assumptions and exclusions, for quotation notes.",
    body: `Scope of services

{{scope_of_services}}

Assumptions
1. Content, images and access credentials needed for the work will be provided by the client within the agreed timeline.
2. Two rounds of revisions are included unless stated otherwise in the quotation items.
3. The timeline assumes timely feedback at each review stage.

Not included unless listed in the quotation items: third-party licences, stock purchases, paid advertising spend and work outside the scope above. Any additional work will be quoted separately before it starts.`,
  },
  {
    kind: "contract",
    name: "Master Services Agreement (short)",
    description: "Short-form MSA draft with numbered clauses — for admin/legal review before use.",
    body: `Master Services Agreement (short)

This Agreement is between {{agency_name}} ("Provider") and {{client_company}} ("Client"), effective from the start date below.

1. Services. Provider will deliver the following services: {{scope_of_services}}.
2. Term. This Agreement begins on {{start_date}} and continues until {{end_date}}, unless terminated earlier under clause 7.
3. Fees. The total value for the services is {{total_value}}, payable within {{payment_terms_days}} days of each invoice.
4. Revisions. The scope may be changed only through a written amendment signed by both parties.
5. Intellectual property. On full payment, final deliverables produced for the Client become the Client's property. Provider retains ownership of pre-existing tools, templates and know-how used to deliver the services.
6. Confidentiality. Each party will keep the other's confidential information private and use it only to perform this Agreement.
7. Termination. Either party may terminate with written notice if the other materially breaches this Agreement and does not cure the breach within 14 days.
8. Liability. Neither party is liable for indirect or consequential loss. Total liability under this Agreement is capped at the amounts paid under it.
9. Governing law. This Agreement is governed by the laws of India, and the courts of {{jurisdiction_city}} have jurisdiction.

Draft — for review before signature.`,
  },
  {
    kind: "contract",
    name: "Statement of Work",
    description: "Per-project SOW: project name, deliverables list and total value.",
    body: `Statement of Work — {{project_name}}

This Statement of Work forms part of the agreement between the parties and describes a specific engagement.

Project: {{project_name}}

Deliverables
{{deliverables}}

Total value: {{total_value}}

Milestones and payment schedule are as set out in the associated quotation/invoice. Work begins once this Statement of Work is approved in writing by the Client.

Any changes to deliverables, timeline or value require a written amendment to this Statement of Work before the changed work starts.`,
  },
  {
    kind: "contract",
    name: "Mutual NDA",
    description: "Short mutual confidentiality agreement draft — for admin/legal review before use.",
    body: `Mutual Non-Disclosure Agreement

This Agreement between {{agency_name}} ("Disclosing Party" / "Receiving Party", as applicable) and {{client_company}} takes effect on {{effective_date}}.

1. Purpose. The parties will share confidential information held solely for {{purpose_note}}.
2. Confidential information. Non-public business, technical or financial information shared by either party, marked or reasonably understood to be confidential.
3. Obligations. Each party will use the other's confidential information only for the purpose above, limit access to people who need it, and protect it with reasonable care.
4. Exclusions. Information that is public through no fault of the receiving party, already known, or received from a third party without a duty of confidence is not covered.
5. Term. Confidentiality obligations last for three years from {{effective_date}}.
6. Governing law. This Agreement is governed by the laws of India, and the courts of {{jurisdiction_city}} have jurisdiction.

Draft — for review before signature.`,
  },
]
