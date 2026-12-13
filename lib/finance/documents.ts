import { AppError } from "@/lib/errors"
import { roundMoney } from "@/lib/finance/money"

export { roundMoney } from "@/lib/finance/money"

/** Random numeric suffix (default 6 digits) for document numbers. */
export function randomNumericSuffix(digits = 6): string {
  const min = 10 ** (digits - 1)
  return String(Math.floor(min + Math.random() * (10 ** digits - min)))
}

/** Random uppercase alphanumeric suffix for document numbers (default 4 chars). */
export function randomAlphanumericSuffix(length = 4): string {
  let suffix = ""
  while (suffix.length < length) suffix += Math.random().toString(36).slice(2)
  return suffix.slice(0, length).toUpperCase()
}

export type DocumentLine = { quantity: number; unitPrice: number }
export type DocumentTotals = { subtotal: number; taxAmount: number; total: number }

function finiteNumber(value: number, field: string) {
  if (!Number.isFinite(value) || value < 0) throw new AppError("invalid", `${field} must be a nonnegative number.`)
}

export function lineAmount(quantity: number, unitPrice: number): number {
  finiteNumber(quantity, "Quantity")
  finiteNumber(unitPrice, "Unit price")
  return roundMoney(quantity * unitPrice)
}

export function calculateDocumentTotals(items: DocumentLine[], taxRate = 0, discount = 0): DocumentTotals {
  finiteNumber(taxRate, "Tax rate")
  finiteNumber(discount, "Discount")
  if (taxRate > 100) throw new AppError("invalid", "Tax rate cannot exceed 100.")
  if (items.length === 0) throw new AppError("invalid", "At least one item is required.")

  const subtotal = roundMoney(items.reduce((sum, item) => sum + lineAmount(item.quantity, item.unitPrice), 0))
  const taxAmount = roundMoney(subtotal * (taxRate / 100))
  const total = roundMoney(subtotal + taxAmount - discount)
  if (discount > subtotal + taxAmount) throw new AppError("invalid", "Discount cannot exceed subtotal plus tax.")
  if (total < 0) throw new AppError("invalid", "Total cannot be negative.")
  return { subtotal, taxAmount, total }
}

/**
 * GST split for an invoice tax amount. Intra-state supplies (agency state
 * equals client state) split evenly into CGST + SGST; everything else —
 * inter-state, or either state unknown — is IGST. The SGST half absorbs the
 * rounding remainder so the parts always sum back to the tax amount.
 */
const STATE_ALIASES: Record<string, string> = {
  mh: "maharashtra", maharashtra: "maharashtra",
  ka: "karnataka", karnataka: "karnataka",
  tn: "tamilnadu", tamilnadu: "tamilnadu", "tamil nadu": "tamilnadu",
  dl: "delhi", delhi: "delhi",
  gj: "gujarat", gujarat: "gujarat",
  hr: "haryana", haryana: "haryana",
  up: "uttarpradesh", uttarpradesh: "uttarpradesh", "uttar pradesh": "uttarpradesh",
  wb: "westbengal", westbengal: "westbengal", "west bengal": "westbengal",
  mp: "madhyapradesh", madhyapradesh: "madhyapradesh", "madhya pradesh": "madhyapradesh",
  ts: "telangana", telangana: "telangana",
  ap: "andhrapradesh", andhrapradesh: "andhrapradesh", "andhra pradesh": "andhrapradesh",
  kl: "kerala", kerala: "kerala",
  rj: "rajasthan", rajasthan: "rajasthan",
  ga: "goa", goa: "goa",
  od: "odisha", or: "odisha", odisha: "odisha", orissa: "odisha",
  pb: "punjab", punjab: "punjab",
  br: "bihar", bihar: "bihar",
  as: "assam", assam: "assam",
  jh: "jharkhand", jharkhand: "jharkhand",
  cg: "chhattisgarh", chhattisgarh: "chhattisgarh",
  uk: "uttarakhand", ut: "uttarakhand", uttarakhand: "uttarakhand",
  hp: "himachalpradesh", himachalpradesh: "himachalpradesh", "himachal pradesh": "himachalpradesh",
  jk: "jammuandkashmir", jammuandkashmir: "jammuandkashmir", "jammu and kashmir": "jammuandkashmir",
}

function normalizeState(state?: string | null): string {
  const raw = state?.trim().toLowerCase() ?? ""
  if (!raw) return ""
  return STATE_ALIASES[raw] ?? raw.replace(/[\s-]+/g, "")
}

/** State name for a GSTIN's state code (first two digits), when the free-text state is missing. */
export function stateFromGstin(gstin?: string | null): string | null {
  const code = gstin?.trim().slice(0, 2) ?? ""
  const byCode: Record<string, string> = {
    "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "06": "Haryana",
    "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "11": "Sikkim", "13": "Bihar",
    "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "23": "Madhya Pradesh",
    "24": "Gujarat", "27": "Maharashtra", "29": "Karnataka", "31": "Goa", "32": "Kerala",
    "33": "Tamil Nadu", "34": "Puducherry", "36": "Telangana", "37": "Andhra Pradesh",
  }
  return byCode[code] ?? null
}

export function splitTax(taxAmount: number, agencyState?: string | null, clientState?: string | null): { cgstAmount: number; sgstAmount: number; igstAmount: number } {
  finiteNumber(taxAmount, "Tax amount")
  const agency = normalizeState(agencyState)
  const client = normalizeState(clientState)
  if (agency && client && agency === client) {
    const cgstAmount = roundMoney(taxAmount / 2)
    return { cgstAmount, sgstAmount: roundMoney(taxAmount - cgstAmount), igstAmount: 0 }
  }
  return { cgstAmount: 0, sgstAmount: 0, igstAmount: taxAmount }
}
