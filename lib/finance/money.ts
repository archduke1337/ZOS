/** Whole-rupee label for activity-log targets, e.g. "₹1,250". */
export function rupeeLabel(amount: number): string {
  return `₹${Number(amount ?? 0).toLocaleString("en-IN")}`
}

/** Whole-rupee currency formatting for list/overview displays (no paise). */
export function formatWholeRupees(amount: number): string {
  return formatCurrency(amount, "INR", "en-IN", 0)
}

/** Compact Cr/L/K rendering for KPI cards and chart axes. */
export function formatCompactCurrency(amount: number): string {
  if (!Number.isFinite(amount)) return "₹0"
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`
  return `₹${amount}`
}

export function formatCurrency(amount: number, currency = "INR", locale = "en-IN", fractionDigits = 2): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0
  const digits = Number.isInteger(fractionDigits) && fractionDigits >= 0 && fractionDigits <= 3 ? fractionDigits : 2
  const candidate = typeof currency === "string" ? currency.trim().toUpperCase() : ""
  const safeCurrency = /^[A-Z]{3}$/.test(candidate) ? candidate : "INR"
  const options = { style: "currency", currency: safeCurrency, minimumFractionDigits: digits, maximumFractionDigits: digits } as const
  try {
    return new Intl.NumberFormat(locale, options).format(safeAmount)
  } catch {
    try {
      return `${new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(safeAmount)} ${safeCurrency}`
    } catch {
      return `${safeAmount.toFixed(2)} ${safeCurrency}`
    }
  }
}
