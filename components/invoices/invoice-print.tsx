"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { InvoiceSheet } from "@/components/invoices/invoice-sheet"
import { currencyOrInr } from "@/lib/finance/money"
import { getClients, getCreditNotes, getInvoice, getInvoiceItems, getWorkspacePayments } from "@/lib/appwrite/data-actions"
import { relationId } from "@/lib/appwrite/activity-project"
import { creditsTotalCents, remainingCents, settledCents } from "@/lib/finance/invoice-state"
import { invoiceStatusConfig } from "@/lib/ui/status"
import type { Client, Invoice, InvoiceItem } from "@/lib/appwrite/types"

export function InvoicePrint({ invoiceId, workspaceName, paymentLinkUrl, paid: paidProp, balance: balanceProp }: {
  invoiceId: string
  workspaceName?: string
  paymentLinkUrl?: string | null
  paid?: number
  balance?: number
}) {
  const router = useRouter()
  const [invoice, setInvoice] = useState<Invoice | null>(null)
  const [items, setItems] = useState<InvoiceItem[]>([])
  const [client, setClient] = useState<Client | null>(null)
  const [fetchedPaid, setFetchedPaid] = useState(0)
  const [fetchedBalance, setFetchedBalance] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const [invoiceRow, invoiceItems, clients, paymentsData, credits] = await Promise.all([
          getInvoice(invoiceId),
          getInvoiceItems(invoiceId),
          // Secondary data degrades gracefully: a clients/payments failure
          // must not blank the whole sheet.
          getClients().catch(() => []),
          getWorkspacePayments().catch(() => ({ payments: [], credits: [] })),
          getCreditNotes(invoiceId).catch(() => []),
        ])
        if (cancelled) return
        if (!invoiceRow) {
          setError("Invoice not found.")
          return
        }
        const invoicePayments = paymentsData.payments.filter(payment => relationId(payment.invoice) === invoiceId)
        setInvoice(invoiceRow)
        setItems(invoiceItems)
        setClient(clients.find(row => row.$id === relationId(invoiceRow.client)) ?? null)
        const creditsCents = creditsTotalCents(credits)
        setFetchedPaid((settledCents(invoicePayments) + creditsCents) / 100)
        setFetchedBalance(Math.max(0, remainingCents(Number(invoiceRow.total), invoicePayments) - creditsCents) / 100)
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error && loadError.message ? loadError.message : "Failed to load the invoice.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [invoiceId])

  const agencyName = workspaceName?.trim() || "ZOS"
  const paid = paidProp ?? fetchedPaid
  const balance = balanceProp ?? fetchedBalance

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4" aria-busy="true">
        <div className="h-10 w-48 animate-pulse rounded bg-muted-bg" />
        <div className="h-64 animate-pulse rounded bg-muted-bg" />
        <p className="text-sm text-muted-foreground">Loading invoice…</p>
      </div>
    )
  }

  if (error || !invoice) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <div className="print:hidden">
          <Button type="button" variant="outline" size="sm" onClick={() => router.back()}>
            <ArrowLeft className="mr-1 h-4 w-4" /> Back
          </Button>
        </div>
        <p role="alert" className="text-sm text-destructive">{error ?? "Invoice not found."}</p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl p-4 print:p-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button type="button" variant="outline" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="mr-1 h-4 w-4" /> Back
        </Button>
        <Button type="button" size="sm" onClick={() => window.print()}>
          <Printer className="mr-1 h-4 w-4" /> Print / PDF
        </Button>
      </div>

      <InvoiceSheet
        agencyName={agencyName}
        statusLabel={invoiceStatusConfig[invoice.status]?.label ?? invoice.status}
        invoiceNumber={invoice.invoiceNumber}
        client={{
          name: client?.name ?? "",
          address: client?.address ?? null,
          email: client?.email ?? null,
          phone: client?.phone ?? null,
          gstin: client?.gstin ?? null,
        }}
        issueDate={invoice.issueDate}
        dueDate={invoice.dueDate}
        items={items}
        subtotal={Number(invoice.subtotal)}
        taxRate={Number(invoice.taxRate ?? 0)}
        cgstAmount={invoice.cgstAmount}
        sgstAmount={invoice.sgstAmount}
        igstAmount={invoice.igstAmount}
        taxAmount={invoice.taxAmount}
        discount={Number(invoice.discount ?? 0)}
        total={Number(invoice.total)}
        paid={paid}
        balance={balance}
        notes={invoice.notes}
        paymentLinkUrl={paymentLinkUrl}
        currency={currencyOrInr(invoice.currency)}
      />
    </div>
  )
}
