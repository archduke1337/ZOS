"use client"

import Link from "next/link"
import { ArrowLeft, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatDate } from "@/lib/dates"
import { formatCurrency } from "@/lib/finance/money"
import { portalPaymentLabel } from "@/components/portal/portal-invoices"
import type { getPortalInvoicePrintData } from "@/lib/appwrite/data-actions"

type PrintData = Awaited<ReturnType<typeof getPortalInvoicePrintData>>

/**
 * Client-facing printable invoice (portal). Mirrors the staff sheet but is
 * fed by the portal-scoped action and uses client-facing status labels.
 * The .invoice-sheet scope in globals.css keeps it light-paper in dark mode.
 */
export function PortalInvoicePrint({ data }: { data: PrintData | null }) {
  if (!data) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <div className="print:hidden">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/portal/invoices"><ArrowLeft className="mr-1 h-4 w-4" /> Back to invoices</Link>
          </Button>
        </div>
        <p role="alert" className="text-sm text-destructive">That invoice could not be found.</p>
      </div>
    )
  }

  const { invoice, client, agency } = data
  const currency = invoice.currency ?? "INR"
  const taxRate = Number(invoice.taxRate ?? 0)
  const discount = Number(invoice.discount ?? 0)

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
            <p className="mt-1 text-sm text-foreground">Invoice</p>
            {agency.gstin && <p className="text-sm text-foreground">GSTIN: {agency.gstin}</p>}
            {agency.address && <p className="whitespace-pre-line text-sm text-foreground">{agency.address}</p>}
            {agency.email && <p className="text-sm text-foreground">{agency.email}</p>}
            {agency.phone && <p className="text-sm text-foreground">{agency.phone}</p>}
          </div>
          <div className="text-right text-sm">
            <p className="text-lg font-semibold">{invoice.invoiceNumber}</p>
            <p className="text-foreground">{portalPaymentLabel(invoice.status, invoice.dueDate)}</p>
          </div>
        </header>

        <section className="grid gap-6 py-6 text-sm sm:grid-cols-2">
          <div>
            <p className="font-medium text-muted-foreground">Billed to</p>
            <p className="mt-1 font-semibold">{client.name || "—"}</p>
            {client.address && <p className="whitespace-pre-line text-foreground">{client.address}</p>}
            {client.email && <p className="text-foreground">{client.email}</p>}
            {client.phone && <p className="text-foreground">{client.phone}</p>}
            {client.gstin && <p className="text-foreground">GSTIN: {client.gstin}</p>}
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
              {data.items.length === 0 ? (
                <tr className="border-b"><td colSpan={4} className="py-3 text-muted-foreground">No line items</td></tr>
              ) : data.items.map((item, index) => (
                <tr key={`${item.description}-${index}`} className="border-b">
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
              <div className="flex justify-between"><span className="text-foreground">CGST ({taxRate / 2}%)</span><span>{formatCurrency(Number(invoice.cgstAmount), currency)}</span></div>
              <div className="flex justify-between"><span className="text-foreground">SGST ({taxRate / 2}%)</span><span>{formatCurrency(Number(invoice.sgstAmount), currency)}</span></div>
            </>
          ) : taxRate > 0 && Number(invoice.igstAmount ?? 0) > 0 ? (
            <div className="flex justify-between"><span className="text-foreground">IGST ({invoice.taxRate}%)</span><span>{formatCurrency(Number(invoice.igstAmount), currency)}</span></div>
          ) : taxRate > 0 ? (
            <div className="flex justify-between"><span className="text-foreground">Tax ({invoice.taxRate}%)</span><span>{formatCurrency(Number(invoice.taxAmount), currency)}</span></div>
          ) : null}
          {discount !== 0 && (
            <div className="flex justify-between"><span className="text-foreground">Discount</span><span>-{formatCurrency(discount, currency)}</span></div>
          )}
          <div className="flex justify-between border-t pt-2 text-base font-bold"><span>Total</span><span>{formatCurrency(Number(invoice.total), currency)}</span></div>
          {data.paid > 0 && (
            <div className="flex justify-between"><span className="text-foreground">Paid so far</span><span>{formatCurrency(data.paid, currency)}</span></div>
          )}
          {data.balance > 0 && (
            <div className="flex justify-between font-semibold"><span>Balance due</span><span>{formatCurrency(data.balance, currency)}</span></div>
          )}
        </section>

        {invoice.notes && (
          <section className="mt-8 text-sm">
            <p className="font-medium text-muted-foreground">Notes</p>
            <p className="mt-1 whitespace-pre-line">{invoice.notes}</p>
          </section>
        )}

        <footer className="mt-10 border-t pt-4 text-sm text-foreground">
          {data.paymentLinkUrl?.trim() && (
            <p className="mb-2 break-all"><span className="font-medium text-foreground">Payment link:</span> {data.paymentLinkUrl.trim()}</p>
          )}
          <p>Thank you — {data.agencyName}</p>
        </footer>
      </article>
    </div>
  )
}
