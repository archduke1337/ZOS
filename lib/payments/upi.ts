/** UPI deep links work on phones with a UPI app installed; no account or KYC needed. */

export function isValidUpiId(upiId: string): boolean {
  return /^[A-Za-z0-9._-]{2,}@[A-Za-z][A-Za-z0-9]{1,}$/.test(upiId.trim())
}

export function buildUpiDeepLink(input: {
  upiId: string
  amount: number
  invoiceNumber?: string
  payeeName?: string
}): string {
  const upiId = input.upiId.trim()
  if (!isValidUpiId(upiId)) throw new Error("A valid UPI ID is required.")
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error("Amount must be greater than zero.")

  const params = new URLSearchParams({
    pa: upiId,
    cu: "INR",
    am: input.amount.toFixed(2),
  })
  if (input.payeeName?.trim()) params.set("pn", input.payeeName.trim())
  if (input.invoiceNumber?.trim()) params.set("tn", input.invoiceNumber.trim())
  return `upi://pay?${params.toString()}`
}
