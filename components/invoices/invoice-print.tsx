"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getClients, getCreditNotes, getInvoice, getInvoiceItems, getWorkspacePayments } from "@/lib/appwrite/data-actions"
import { relationId } from "@/lib/appwrite/activity-project"
import { formatDate } from "@/lib/dates"
import { formatCurrency } from "@/lib/finance/money"
import { remainingCents, settledCents } from "@/lib/finance/invoice-state"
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
        const creditsCents = credits.reduce((sum, credit) => sum + Math.round(Number(credit.amount ?? 0) * 100), 0)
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
        <div className="h-10 w-48 animate-pulse rounded bg-muted" />
        <div className="h-64 animate-pulse rounded bg-muted" />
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

  const statusLabel = invoiceStatusConfig[invoice.status]?.label ?? invoice.status
  const taxRate = Number(invoice.taxRate ?? 0)
  const discount = Number(invoice.discount ?? 0)
  const currency = invoice.currency ?? "INR"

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

      <article className="invoice-sheet border bg-card p-6 text-foreground shadow-sm sm:p-10 print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-foreground pb-6">
          <div>
            <p className="text-2xl font-bold">{agencyName}</p>
            <p className="mt-1 text-sm text-foreground">Invoice</p>
          </div>
          <div className="text-right text-sm">
            <p className="text-lg font-semibold">{invoice.invoiceNumber}</p>
            <p className="text-foreground">{statusLabel}</p>
          </div>
        </header>

        <section className="grid gap-6 py-6 text-sm sm:grid-cols-2">
          <div>
            <p className="font-medium text-muted-foreground">Billed to</p>
            <p className="mt-1 font-semibold">{client?.name ?? "—"}</p>
            {client?.address && <p className="whitespace-pre-line text-foreground">{client.address}</p>}
            {client?.email && <p className="text-foreground">{client.email}</p>}
            {client?.phone && <p className="text-foreground">{client.phone}</p>}
            {client?.gstin && <p className="text-foreground">GSTIN: {client.gstin}</p>}
          </div>
          <div className="sm:text-right">
            <p><span className="text-muted-foreground">Issue date: </span>{formatDate(invoice.issueDate)}</p>
            <p><span className="text-muted-foreground">Due date: </span>{formatDate(invoice.dueDate)}</p>
          </div>
        </section>

        <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full border-collapse overflow-x-auto text-sm">
          <thead className="sticky top-0 z-10 bg-card">
            <tr className="border-b border-foreground text-left">
              <th scope="col" className="py-2 pr-4 font-semibold">Description</th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">Qty</th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">Unit price</th>
              <th scope="col" className="py-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr className="border-b"><td colSpan={4} className="py-3 text-muted-foreground">No line items</td></tr>
            ) : items.map(item => (
              <tr key={item.$id} className="border-b">
                <td className="py-2 pr-4">{item.description}</td>
                <td className="py-2 pr-4 text-right">{item.quantity}</td>
                <td className="py-2 pr-4 text-right">{formatCurrency(Number(item.unitPrice), currency)}</td>
                <td className="py-2 text-right">{formatCurrency(typeof item.amount === "number" ? item.amount : Number(item.quantity) * Number(item.unitPrice), currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>

        <section className="ml-auto mt-6 w-full max-w-xs space-y-1 text-sm">
          <div className="flex justify-between"><span className="text-foreground">Subtotal</span><span>{formatCurrency(Number(invoice.subtotal), currency)}</span></div>
          {taxRate > 0 && Number(invoice.cgstAmount ?? 0) + Number(invoice.sgstAmount ?? 0) > 0 ? (
            <>
              <div className="flex justify-between"><span className="text-foreground">CGST ({taxRate / 2}%)</span><span>{formatCurrency(Number(invoice.cgstAmount ?? 0), currency)}</span></div>
              <div className="flex justify-between"><span className="text-foreground">SGST ({taxRate / 2}%)</span><span>{formatCurrency(Number(invoice.sgstAmount ?? 0), currency)}</span></div>
            </>
          ) : taxRate > 0 && Number(invoice.igstAmount ?? 0) > 0 ? (
            <div className="flex justify-between"><span className="text-foreground">IGST ({invoice.taxRate}%)</span><span>{formatCurrency(Number(invoice.igstAmount), currency)}</span></div>
          ) : taxRate > 0 ? (
            <div className="flex justify-between"><span className="text-foreground">Tax ({invoice.taxRate}%)</span><span>{formatCurrency(Number(invoice.taxAmount ?? 0), currency)}</span></div>
          ) : null}
          {discount !== 0 && (
            <div className="flex justify-between"><span className="text-foreground">Discount</span><span>-{formatCurrency(discount, currency)}</span></div>
          )}
          <div className="flex justify-between border-t pt-2 text-base font-bold"><span>Total</span><span>{formatCurrency(Number(invoice.total), currency)}</span></div>
          {paid > 0 && (
            <div className="flex justify-between"><span className="text-foreground">Paid so far</span><span>{formatCurrency(paid, currency)}</span></div>
          )}
          {balance > 0 && (
            <div className="flex justify-between font-semibold"><span>Balance due</span><span>{formatCurrency(balance, currency)}</span></div>
          )}
        </section>

        {invoice.notes && (
          <section className="mt-8 text-sm">
            <p className="font-medium text-muted-foreground">Notes</p>
            <p className="mt-1 whitespace-pre-line">{invoice.notes}</p>
          </section>
        )}

        <footer className="mt-10 border-t pt-4 text-sm text-foreground">
          {paymentLinkUrl?.trim() && (
            <p className="mb-2 break-all"><span className="font-medium text-foreground">Payment link:</span> {paymentLinkUrl.trim()}</p>
          )}
          <p>Thank you — {agencyName}</p>
        </footer>
      </article>
    </div>
  )
}
