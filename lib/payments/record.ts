import "server-only"

import { ID, Query } from "node-appwrite"
import { createAdminClient } from "@/lib/appwrite/server"
import { appwriteConfig } from "@/lib/appwrite/config"
import { workspaceDatabaseId } from "@/lib/workspaces/current"
import { listAllDocuments } from "@/lib/appwrite/list"
import { TxAbort, withTransaction } from "@/lib/appwrite/transaction"
import { remainingCents, statusAfterPaymentChange } from "@/lib/finance/invoice-state"
import { isNotFoundError } from "@/lib/errors"
import { mapGatewayMethod, type ParsedGatewayPayment } from "./webhook"
import type { Invoice, InvoicePayment } from "@/lib/appwrite/types"

const C = appwriteConfig.collections

export type RecordGatewayResult =
  | { recorded: true; status: string }
  | { recorded: false; reason: "duplicate" | "already_paid" | "cancelled" | "draft" | "invoice_not_found" }

/**
 * Record a verified gateway payment against its invoice, using the same
 * transactional staging as the staff recordPayment action. Idempotent by
 * provider payment id (stored in the payment `reference`): Razorpay retries
 * webhooks, so a redelivery must never double-record.
 */
export async function recordGatewayPayment(parsed: ParsedGatewayPayment): Promise<RecordGatewayResult> {
  const { databases } = await createAdminClient()
  const databaseId = await workspaceDatabaseId()
  const reference = `razorpay:${parsed.providerPaymentId}`

  try {
    return await withTransaction(databases, async transactionId => {
      let invoice: Invoice
      try {
        const row = await databases.getRow({ databaseId, tableId: C.invoices, rowId: parsed.invoiceId, transactionId })
        invoice = row as unknown as Invoice
      } catch (error) {
        if (isNotFoundError(error)) throw new TxAbort<RecordGatewayResult>({ recorded: false, reason: "invoice_not_found" })
        throw error
      }

      if (invoice.status === "cancelled") throw new TxAbort<RecordGatewayResult>({ recorded: false, reason: "cancelled" })
      if (invoice.status === "draft") throw new TxAbort<RecordGatewayResult>({ recorded: false, reason: "draft" })

      // Stage the invoice row so a concurrent staff payment conflicts instead
      // of both passing the balance check.
      await databases.updateRow({
        databaseId, tableId: C.invoices, rowId: invoice.$id,
        data: { status: invoice.status }, permissions: undefined, transactionId,
      })

      const existing = await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
        Query.equal("invoice", invoice.$id), Query.orderAsc("$id"),
      ], transactionId)
      if (existing.some(payment => payment.reference === reference)) {
        throw new TxAbort<RecordGatewayResult>({ recorded: false, reason: "duplicate" })
      }

      const remaining = remainingCents(invoice.total, existing)
      if (remaining <= 0) throw new TxAbort<RecordGatewayResult>({ recorded: false, reason: "already_paid" })

      // The gateway collected the full link amount; if staff also recorded
      // part of it manually in the meantime, only the remainder is booked so
      // the ledger never exceeds the invoice total.
      const amountCents = Math.min(parsed.amountPaise, remaining)
      const capped = amountCents < parsed.amountPaise
      await databases.createRow({
        databaseId, tableId: C.invoicePayments, rowId: ID.unique(),
        data: {
          invoice: invoice.$id,
          amount: amountCents / 100,
          paymentDate: parsed.paidAt,
          paymentMethod: mapGatewayMethod(parsed.method),
          reference,
          notes: capped ? "Razorpay payment (partially recorded earlier)" : "Razorpay payment link",
        },
        permissions: undefined, transactionId,
      })

      const updatedPayments = [...existing, { amount: amountCents / 100 } as InvoicePayment]
      const status = statusAfterPaymentChange(invoice, updatedPayments, new Date().toISOString().slice(0, 10))
      if (status !== invoice.status) {
        await databases.updateRow({
          databaseId, tableId: C.invoices, rowId: invoice.$id,
          data: { status }, permissions: undefined, transactionId,
        })
      }

      return { recorded: true, status } satisfies RecordGatewayResult
    })
  } catch (error) {
    if (error instanceof TxAbort) return error.reason as RecordGatewayResult
    throw error
  }
}
