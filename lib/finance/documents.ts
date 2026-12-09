import { AppError } from "@/lib/errors"

export type DocumentLine = { quantity: number; unitPrice: number }
export type DocumentTotals = { subtotal: number; taxAmount: number; total: number }

function finiteNumber(value: number, field: string) {
  if (!Number.isFinite(value) || value < 0) throw new AppError("invalid", `${field} must be a nonnegative number.`)
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) throw new AppError("invalid", "Amounts must be finite.")
  const rounded = Math.round(value * (1 + Number.EPSILON) * 100) / 100
  return Object.is(rounded, -0) ? 0 : rounded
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
export function splitTax(taxAmount: number, agencyState?: string | null, clientState?: string | null): { cgstAmount: number; sgstAmount: number; igstAmount: number } {
  finiteNumber(taxAmount, "Tax amount")
  const agency = agencyState?.trim().toLowerCase() ?? ""
  const client = clientState?.trim().toLowerCase() ?? ""
  if (agency && client && agency === client) {
    const cgstAmount = roundMoney(taxAmount / 2)
    return { cgstAmount, sgstAmount: roundMoney(taxAmount - cgstAmount), igstAmount: 0 }
  }
  return { cgstAmount: 0, sgstAmount: 0, igstAmount: taxAmount }
}
