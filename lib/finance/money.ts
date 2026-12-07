export function formatCurrency(amount: number, currency = "INR", locale = "en-IN"): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0
  const candidate = typeof currency === "string" ? currency.trim().toUpperCase() : ""
  const safeCurrency = /^[A-Z]{3}$/.test(candidate) ? candidate : "INR"
  const options = { style: "currency", currency: safeCurrency, minimumFractionDigits: 2, maximumFractionDigits: 2 } as const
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
