import { formatCurrency } from "@/lib/finance/money"

/**
 * Subtotal/tax/discount/total rows shared by the staff invoice and quotation
 * view dialogs and the client portal invoice detail. Callers supply the
 * surrounding box (border, muted panel, portal top rule).
 */
export function DocumentTotalsSummary({ subtotal, taxRate, taxAmount, discount, total, paid, balance, accent = false }: {
  subtotal: number
  taxRate?: number | null
  taxAmount?: number | null
  discount?: number | null
  total: number
  paid?: number
  balance?: number
  accent?: boolean
}) {
  return (
    <>
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">Subtotal</span>
        <span>{formatCurrency(subtotal)}</span>
      </div>
      {Number(taxRate ?? 0) > 0 && (
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Tax ({taxRate}%)</span>
          <span>{formatCurrency(taxAmount ?? 0)}</span>
        </div>
      )}
      {Number(discount ?? 0) > 0 && (
        <div className={`flex justify-between text-sm ${accent ? "text-destructive" : ""}`}>
          <span className={accent ? "" : "text-muted-foreground"}>Discount</span>
          <span>-{formatCurrency(discount ?? 0)}</span>
        </div>
      )}
      <div className={`flex justify-between border-t pt-2 ${accent ? "font-bold text-lg" : "font-semibold"}`}>
        <span>Total</span>
        <span className={accent ? "text-primary" : undefined}>{formatCurrency(total)}</span>
      </div>
      {paid !== undefined && paid > 0 && (
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Paid so far</span>
          <span>{formatCurrency(paid)}</span>
        </div>
      )}
      {paid !== undefined && paid > 0 && balance !== undefined && balance > 0 && (
        <div className="flex justify-between text-sm font-medium">
          <span>Balance due</span>
          <span>{formatCurrency(balance)}</span>
        </div>
      )}
    </>
  )
}
