"use client"

import Link from "next/link"
import { ArrowLeft, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatDate } from "@/lib/dates"
import { currencyOrInr, formatCurrency } from "@/lib/finance/money"
import { portalPaymentMethodLabel } from "@/components/portal/portal-invoices"
import type { getPortalPaymentReceipt } from "@/lib/appwrite/data-actions"

type ReceiptData = Awaited<ReturnType<typeof getPortalPaymentReceipt>>

/** Printable payment receipt for the portal (print/PDF via browser). */
export function PortalPaymentReceipt({ data }: { data: ReceiptData | null }) {
  if (!data) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <div className="print:hidden">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/portal/invoices"><ArrowLeft className="mr-1 h-4 w-4" /> Back to invoices</Link>
          </Button>
        </div>
        <p role="alert" className="text-sm text-destructive">That receipt could not be found.</p>
      </div>
    )
  }

  const { invoice, payment, agency } = data
  const currency = currencyOrInr(invoice.currency)
  const amount = Number(payment.amount ?? 0)
  const tds = Number(payment.tdsAmount ?? 0)

  return (
    <div className="mx-auto max-w-3xl p-4 print:p-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button type="button" variant="outline" size="sm" asChild>
          <Link href="/portal/invoices"><ArrowLeft className="mr-1 h-4 w-4" /> Back to invoices</Link>
        </Button>
        <Button type="button" size="sm" onClick={() => window.print()}>
          <Printer className="mr-1 h-4 w-4" /> Print / PDF
        </Button>
      </div>

      <article className="invoice-sheet border bg-card p-6 text-foreground shadow-sm sm:p-10 print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-foreground pb-6">
          <div>
            <p className="text-2xl font-bold">{data.agencyName}</p>
            <p className="mt-1 text-sm text-foreground">Payment receipt</p>
            {agency.gstin && <p className="text-sm text-foreground">GSTIN: {agency.gstin}</p>}
            {agency.address && <p className="whitespace-pre-line text-sm text-foreground">{agency.address}</p>}
            {agency.email && <p className="text-sm text-foreground">{agency.email}</p>}
            {agency.phone && <p className="text-sm text-foreground">{agency.phone}</p>}
          </div>
          <div className="text-right text-sm">
            <p className="text-lg font-semibold">{invoice.invoiceNumber}</p>
            <p className="text-foreground">Paid {formatDate(payment.paymentDate)}</p>
          </div>
        </header>

        <section className="grid gap-6 py-6 text-sm sm:grid-cols-2">
          <div>
            <p className="font-medium text-muted-foreground">Received from</p>
            <p className="mt-1 font-semibold">{data.client.name || "—"}</p>
            {data.client.email && <p className="text-foreground">{data.client.email}</p>}
          </div>
          <div className="sm:text-right">
            <p><span className="text-muted-foreground">Invoice: </span>{invoice.invoiceNumber}</p>
            <p><span className="text-muted-foreground">Invoice total: </span>{formatCurrency(Number(invoice.total), currency)}</p>
          </div>
        </section>

        <section className="ml-auto w-full max-w-xs space-y-1 text-sm">
          <div className="flex justify-between"><span className="text-foreground">Amount received</span><span>{formatCurrency(amount, currency)}</span></div>
          {tds > 0 && (
            <div className="flex justify-between"><span className="text-foreground">TDS deducted</span><span>{formatCurrency(tds, currency)}</span></div>
          )}
          <div className="flex justify-between border-t pt-2 text-base font-bold">
            <span>Settled by this payment</span>
            <span>{formatCurrency(amount + tds, currency)}</span>
          </div>
          {data.balance > 0 && (
            <div className="flex justify-between font-semibold"><span>Current balance due</span><span>{formatCurrency(data.balance, currency)}</span></div>
          )}
          {data.balance <= 0 && invoice.status !== "cancelled" && (
            <p className="pt-1 text-foreground">This invoice is now settled in full.</p>
          )}
        </section>

        <section className="mt-8 grid gap-2 text-sm sm:grid-cols-2">
          <p><span className="text-muted-foreground">Payment method: </span>{portalPaymentMethodLabel(payment.paymentMethod)}</p>
          {payment.reference && (
            <p><span className="text-muted-foreground">Reference: </span><span className="font-mono">{payment.reference}</span></p>
          )}
        </section>

        <footer className="mt-10 border-t pt-4 text-sm text-foreground">
          <p>Thank you — {data.agencyName}</p>
        </footer>
      </article>
    </div>
  )
}
