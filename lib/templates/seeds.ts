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
    description: "Due date, payment methods, TDS note and dispute window for invoice notes.",
    body: `Payment terms

Invoice {{invoice_number}} for {{amount}} is due by {{due_date}}.

You can pay securely using the payment link sent with this invoice (UPI, card or net banking), or by bank transfer using the details shared separately. Please quote the invoice number as your payment reference so we can match it quickly.

If your accounts team deducts TDS on this payment, please share the TDS details/certificate once deposited so we can reconcile the balance.

If anything on this invoice looks incorrect, write to us within 7 days of the invoice date and we will look into it right away. Amounts unpaid after {{due_date}} may attract a late fee, and work may be paused until the account is current.

Thank you for your business, {{client_name}}.`,
  },
  {
    kind: "invoice",
    name: "Bank transfer details + thank you",
    description: "Bank-transfer instructions with placeholders to fill in, plus UTR confirmation request.",
    body: `Thank you, {{client_name}} — please use the bank details below for invoice {{invoice_number}} ({{amount}}, due {{due_date}}).

Bank: [Bank]
Account name: [Account Name]
Account number: [Account Number]
IFSC: [IFSC]
Branch: [Branch]

Please include the invoice number as the transfer reference. Once you have paid, send us the UTR/reference number and we will confirm receipt promptly. If your team deducts TDS, sharing the TDS details helps us close the invoice without follow-ups.

Replace the bracketed details above with the current account details before sending this invoice.`,
  },
  {
    kind: "quotation",
    name: "Standard proposal cover",
    description: "Opening note for a quotation: understanding, what is covered, validity and next steps.",
    body: `Thank you for asking us to look at {{project_name}}.

We have put together this quotation based on our understanding of your requirement. It sets out the scope of work, deliverables, timeline and investment, so you can see exactly what is included before we begin.

Pricing in this proposal is based on the information available today and holds until {{valid_until}}. If any part of the scope changes, we will confirm the revised investment in writing before proceeding — the number we agree is the number you pay.

Next step is simple: accept this quotation in the portal (or reply to us), and we will share the kickoff plan and schedule the start.

Happy to walk you through this on a short call if anything is unclear.`,
  },
  {
    kind: "quotation",
    name: "3-day validity offer",
    description: "Short validity window: pricing and slot reserved for 3 days from the quotation date.",
    body: `This quotation is valid for 3 days from the date of issue, until {{valid_until}}.

We are reserving the team slot and the pricing below for this window so we can start on the timeline discussed. After {{valid_until}}, we may need to revisit the quote if team availability or third-party costs have changed.

To accept, approve the quotation in the portal before it expires and we will hold the slot and share next steps right away. If you simply need a little more time, write to us — a short extension is usually no problem.

Questions before then? We are happy to clarify anything in the scope or timeline.`,
  },
  {
    kind: "quotation",
    name: "Scope and assumptions",
    description: "Detailed scope paragraph with assumptions, review turnaround and exclusions.",
    body: `Scope of services

{{scope_of_services}}

How we will work together
1. Content, images, creatives and access credentials needed for the work will be provided by you within the agreed timeline.
2. Each deliverable includes up to 2 rounds of revisions. A revision round is one consolidated set of feedback on a shared preview.
3. Reviews: we will need your consolidated feedback within 2 business days at each stage to hold the timeline. New requirements discovered during review are quoted separately before we start them.
4. Timelines assume single-point coordination from your side and timely provision of inputs.

Not included unless listed in the quotation items: third-party licences and subscriptions, stock purchases, paid advertising spend, and work outside the scope above. Any additional work will be estimated and approved by you before it begins, so there are no surprise bills.`,
  },
  {
    kind: "contract",
    name: "Master Services Agreement (short)",
    description: "Short-form MSA draft: services, fees, payment, IP, confidentiality, termination and liability.",
    body: `Master Services Agreement

This Agreement is between {{agency_name}} ("Provider") and {{client_company}} ("Client"), and takes effect on the start date below.

1. Services. Provider will provide: {{scope_of_services}}. Each engagement may be described further in a Statement of Work signed under this Agreement.
2. Term. This Agreement begins on {{start_date}} and continues until {{end_date}}, unless terminated earlier under clause 8. Services under a signed Statement of Work continue until that work is completed and paid for.
3. Fees and taxes. Fees are as set out in the applicable quotation or Statement of Work (indicative total: {{total_value}}), plus applicable taxes. Provider may revise rates on 30 days' written notice for work not yet started.
4. Payment. Invoices are payable within {{payment_terms_days}} days of issue. Amounts unpaid after the due date may attract interest of 1.5% per month, and Provider may pause work until the account is current. If Client deducts tax at source, Client will share the TDS certificate/details promptly.
5. Revisions. Each deliverable includes up to 2 revision rounds within the agreed scope. Material changes to scope, timeline or deliverables require a written amendment before the changed work starts.
6. Intellectual property. Until the relevant invoice is paid in full, all work product remains Provider's property and previews may be used only for review. On full payment, ownership of final deliverables produced for Client transfers to Client (third-party and open-source components remain under their own licences). Provider retains its pre-existing tools, templates and know-how, and may describe the work in its portfolio unless Client objects in writing.
7. Confidentiality. Each party will keep the other's non-public information confidential, use it only to perform this Agreement, and protect it with reasonable care. This duty continues for 3 years after disclosure. Information that becomes public without breach, or was already known, is not confidential.
8. Termination. Either party may terminate on 30 days' written notice. Either party may terminate immediately for material breach not cured within 14 days of written notice. Fees for work done up to termination remain payable.
9. Liability. To the extent permitted by law, neither party is liable for indirect or consequential loss. Provider's total liability is capped at the fees paid under the applicable Statement of Work in the 12 months before the claim. Nothing limits liability that cannot be limited by law.
10. Governing law. This Agreement is governed by the laws of India, and the courts of {{jurisdiction_city}} have exclusive jurisdiction. Notices under this Agreement may be sent by email to the addresses on record.

Draft — for review before signature.`,
  },
  {
    kind: "contract",
    name: "Statement of Work",
    description: "Per-project SOW: objective, deliverables, milestones, fees and acceptance.",
    body: `Statement of Work — {{project_name}}

This Statement of Work ("SOW") is issued under the agreement between {{agency_name}} and {{client_company}} and describes one specific engagement.

Objective
{{scope_of_services}}

Deliverables
{{deliverables}}

Timeline and milestones
To be completed per the milestone schedule shared with this SOW. Client will review each deliverable within 5 business days of delivery; if no written objection is received in that period, the deliverable is deemed accepted.

Fees
Total value: {{total_value}}, payable within {{payment_terms_days}} days of each invoice, plus applicable taxes. If Client deducts TDS, please share the TDS details/certificate so we can reconcile.

Assumptions
1. Inputs, content and access needed for the work will be provided by Client as per the agreed schedule.
2. Two revision rounds are included per deliverable within the agreed scope.
3. Changes to deliverables, timeline or value require a written amendment to this SOW, agreed before the changed work starts.

Work on this SOW begins once it is accepted below. Unaccepted or superseded versions of this SOW have no effect.

Draft — for review before signature.`,
  },
  {
    kind: "contract",
    name: "Mutual NDA",
    description: "Short mutual confidentiality draft: definition, purpose, obligations and term.",
    body: `Mutual Non-Disclosure Agreement

This Agreement between {{agency_name}} and {{client_company}} takes effect on {{effective_date}}. Either party may be a "Disclosing Party" or a "Receiving Party" depending on what it shares.

1. Purpose. The parties will share confidential information solely for {{purpose_note}}.
2. Confidential information. Non-public business, technical or financial information shared by either party, whether marked confidential or reasonably understood to be confidential from the nature of the information and the circumstances of disclosure.
3. Obligations. Each party will: (a) use the other's confidential information only for the Purpose; (b) limit access to people who need it to perform the Purpose; (c) protect it with at least reasonable care; and (d) not disclose it to anyone else without prior written consent.
4. Exclusions. Information is not confidential if it: becomes public without fault of the Receiving Party; was already known without a duty of confidence; is received from a third party who lawfully holds it; or must be disclosed by law or a competent authority (with prompt notice to the Disclosing Party where permitted).
5. Return of materials. On written request when the Purpose ends, each party will return or delete the other's confidential information in its possession, except archival copies kept solely for legal compliance.
6. Term. Confidentiality obligations under this Agreement last for three years from {{effective_date}}.
7. No licence. Nothing here grants either party rights in the other's intellectual property, or obliges either party to proceed with any transaction or engagement.

Draft — for review before signature.`,
  },
]
