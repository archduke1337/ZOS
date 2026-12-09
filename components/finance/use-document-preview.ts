import { calculateDocumentTotals, type DocumentTotals } from "@/lib/finance/documents"

type PreviewItem = { description: string; quantity: number; unitPrice: number }

/**
 * Create-form preview totals shared by the invoice and quotation builders:
 * the server's own rounding via `calculateDocumentTotals`, falling back to
 * raw sums while the form is still incomplete.
 */
export function useDocumentPreview<T extends PreviewItem>(items: T[], taxRate: number, discount: number) {
  const validItems = items.filter(item => item.description.trim() && Number.isFinite(item.quantity) && item.quantity > 0 && Number.isFinite(item.unitPrice) && item.unitPrice > 0)
  const rawSubtotal = validItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  let previewTotals: DocumentTotals | null = null
  try {
    previewTotals = validItems.length > 0 ? calculateDocumentTotals(validItems, taxRate || 0, discount || 0) : null
  } catch {
    previewTotals = null
  }
  const subtotal = previewTotals?.subtotal ?? rawSubtotal
  const tax = previewTotals?.taxAmount ?? rawSubtotal * ((taxRate || 0) / 100)
  const total = previewTotals?.total ?? rawSubtotal + tax - (discount || 0)
  return { validItems, rawSubtotal, previewTotals, subtotal, tax, total }
}
