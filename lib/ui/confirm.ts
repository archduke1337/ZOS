/**
 * One destructive-action confirmation for the whole app.
 *
 * Thirteen screens each built their own prompt, so the wording and the protection
 * differed per page. Routing them through one function keeps the copy uniform,
 * keeps the "this cannot be undone" claim in one place, and leaves a single point
 * to swap in an in-page dialog later.
 *
 * Status changes (cancelling an invoice, for example) are not deletions and are
 * confirmed separately where they happen.
 */
export function confirmDelete(subject: string, detail?: string): boolean {
  if (typeof window === "undefined") return false
  const consequence = detail ? ` ${detail}` : ""
  return window.confirm(`Delete ${subject}?${consequence} This cannot be undone.`)
}

/** Non-destructive confirmations (status changes, MFA off) — same single swap point. */
export function confirmAction(message: string): boolean {
  if (typeof window === "undefined") return false
  return window.confirm(message)
}
