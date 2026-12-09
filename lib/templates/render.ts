export const TEMPLATE_KINDS = ["invoice", "quotation", "contract"] as const

const TEMPLATE_VARIABLE_PATTERN = /{{\s*([a-z_][a-z0-9_]*)\s*}}/g

/** Variable names used in a template body (`{{due_date}}`), unique, in first-use order. */
export function extractTemplateVariables(body: string): string[] {
  const seen = new Set<string>()
  const variables: string[] = []
  for (const match of body.matchAll(TEMPLATE_VARIABLE_PATTERN)) {
    const name = match[1]
    if (!seen.has(name)) {
      seen.add(name)
      variables.push(name)
    }
  }
  return variables
}

/** Replace `{{var}}` placeholders; vars with no supplied value stay as written. */
export function renderTemplateText(body: string, values: Record<string, string>): string {
  return body.replace(TEMPLATE_VARIABLE_PATTERN, (placeholder, name: string) => values[name] ?? placeholder)
}

export const TEMPLATE_VARIABLE_LABELS: Record<string, string> = {
  client_name: "Client name",
  client_company: "Client company",
  invoice_number: "Invoice number",
  quotation_number: "Quotation number",
  amount: "Amount",
  total: "Total",
  due_date: "Due date",
  valid_until: "Valid until",
  project_name: "Project name",
  agency_name: "Agency name",
  scope_of_services: "Scope of services",
  total_value: "Total value",
  start_date: "Start date",
  end_date: "End date",
  payment_terms_days: "Payment terms (days)",
  jurisdiction_city: "Jurisdiction city",
  deliverables: "Deliverables",
  effective_date: "Effective date",
  purpose_note: "Purpose note",
}

export const SAMPLE_VALUES: Record<string, string> = {
  client_name: "Acme Traders",
  client_company: "Acme Traders Pvt. Ltd.",
  invoice_number: "INV-2026-014",
  quotation_number: "QT-2026-008",
  amount: "₹50,000",
  total: "₹59,000",
  due_date: "20 December 2026",
  valid_until: "24 December 2026",
  project_name: "Brand website redesign",
  agency_name: "Zocav Studio",
  scope_of_services: "Design and development of a five-page marketing website, including copy editing and launch support.",
  total_value: "₹1,50,000",
  start_date: "5 January 2027",
  end_date: "28 February 2027",
  payment_terms_days: "30",
  jurisdiction_city: "Mumbai",
  deliverables: "Homepage and interior page designs, the responsive website build, and handover documentation.",
  effective_date: "1 January 2027",
  purpose_note: "exploring a potential engagement with your team",
}
