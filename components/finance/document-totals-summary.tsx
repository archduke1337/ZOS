import { formatCurrency } from "@/lib/finance/money"

/**
 * Subtotal/tax/discount/total rows shared by the staff invoice and quotation
 * view dialogs and the client portal invoice detail. Callers supply the
 * surrounding box (border, muted panel, portal top rule).
 */
export function DocumentTotalsSummary({ subtotal, taxRate, taxAmount, cgstAmount, sgstAmount, igstAmount, discount, total, paid, balance, currency = "INR", accent = false }: {
  subtotal: number
  taxRate?: number | null
  taxAmount?: number | null
  cgstAmount?: number | null
  sgstAmount?: number | null
  igstAmount?: number | null
  discount?: number | null
  total: number
  paid?: number
  balance?: number
  currency?: string
  accent?: boolean
}) {
  const cgst = cgstAmount == null ? null : Number(cgstAmount)
  const sgst = sgstAmount == null ? null : Number(sgstAmount)
  const igst = igstAmount == null ? null : Number(igstAmount)
  const showSplit = (cgst != null || sgst != null) && (cgst ?? 0) + (sgst ?? 0) > 0
  const showIgst = !showSplit && igst != null && igst > 0
  const showTax = !showSplit && !showIgst && Number(taxRate ?? 0) > 0
  const halfRate = Number(taxRate ?? 0) / 2
  return (
    <>
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">Subtotal</span>
        <span>{formatCurrency(subtotal, currency)}</span>
      </div>
      {showSplit && (
        <>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">CGST ({halfRate}%)</span>
            <span>{formatCurrency(cgst ?? 0, currency)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">SGST ({halfRate}%)</span>
            <span>{formatCurrency(sgst ?? 0, currency)}</span>
          </div>
        </>
      )}
      {showIgst && (
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">IGST ({taxRate}%)</span>
          <span>{formatCurrency(igst, currency)}</span>
        </div>
      )}
      {showTax && (
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Tax ({taxRate}%)</span>
          <span>{formatCurrency(taxAmount ?? 0, currency)}</span>
        </div>
      )}
      {Number(discount ?? 0) > 0 && (
        <div className={`flex justify-between text-sm ${accent ? "text-destructive" : ""}`}>
          <span className={accent ? "" : "text-muted-foreground"}>Discount</span>
          <span>-{formatCurrency(discount ?? 0, currency)}</span>
        </div>
      )}
      <div className={`flex justify-between border-t pt-2 ${accent ? "font-bold text-lg" : "font-semibold"}`}>
        <span>Total</span>
        <span className={accent ? "text-primary" : undefined}>{formatCurrency(total, currency)}</span>
      </div>
      {paid !== undefined && paid > 0 && (
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Paid so far</span>
          <span>{formatCurrency(paid, currency)}</span>
        </div>
      )}
      {paid !== undefined && paid > 0 && balance !== undefined && balance > 0 && (
        <div className="flex justify-between text-sm font-medium">
          <span>Balance due</span>
          <span>{formatCurrency(balance, currency)}</span>
        </div>
      )}
    </>
  )
}
