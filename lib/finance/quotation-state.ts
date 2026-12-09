import { AppError } from "@/lib/errors"

/**
 * A quotation the client has accepted (or declined) is a closed commercial
 * record: its number, parties, and amounts must not change underneath the
 * agreement. Reopening (marking it sent again) is the deliberate path back
 * to editable, mirroring how cancelled invoices freeze totals.
 */
export function isQuotationFrozen(status: string): boolean {
  return status === "accepted" || status === "rejected"
}

export function assertQuotationEditable(status: string): void {
  if (isQuotationFrozen(status)) {
    throw new AppError(
      "invalid",
      "This quotation has been accepted or declined, so its amounts cannot be changed. Mark it as sent to reopen editing.",
    )
  }
}
