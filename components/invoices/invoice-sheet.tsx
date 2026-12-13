"use client"

import type { ReactNode } from "react"
import { formatDate } from "@/lib/dates"
import { formatCurrency } from "@/lib/finance/money"

export interface InvoiceSheetClient {
  name: string
  address?: string | null
  email?: string | null
  phone?: string | null
  gstin?: string | null
}

export interface InvoiceSheetItem {
  description: string
  quantity: number
  unitPrice: number
  amount?: number | null
}

/**
 * The printable invoice sheet shared by the staff print page and the portal
 * print page. Purely presentational: callers fetch their scoped data and
 * pass a status label in their own vocabulary (staff config vs portal
 * client-facing wording). The .invoice-sheet scope in globals.css keeps it
 * light-paper even in dark mode.
 */
export function InvoiceSheet({
  agencyName,
  agencyLines,
  statusLabel,
  invoiceNumber,
  client,
  issueDate,
  dueDate,
  items,
  subtotal,
  taxRate,
  cgstAmount,
  sgstAmount,
  igstAmount,
  taxAmount,
  discount,
  total,
  paid,
  balance,
  notes,
  paymentLinkUrl,
  currency,
}: {
  agencyName: string
  agencyLines?: ReactNode
  statusLabel: string
  invoiceNumber: string
  client: InvoiceSheetClient
  issueDate: string
  dueDate: string
  items: InvoiceSheetItem[]
  subtotal: number
  taxRate: number
  cgstAmount?: number | null
  sgstAmount?: number | null
  igstAmount?: number | null
  taxAmount?: number | null
  discount: number
  total: number
  paid: number
  balance: number
  notes?: string | null
  paymentLinkUrl?: string | null
  currency: string
}) {
  return (
    <article className="invoice-sheet border bg-card p-6 text-foreground shadow-sm sm:p-10 print:border-0 print:p-0 print:shadow-none">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-foreground pb-6">
        <div>
          <p className="text-2xl font-bold">{agencyName}</p>
          <p className="mt-1 text-sm text-foreground">Invoice</p>
          {agencyLines}
        </div>
        <div className="text-right text-sm">
          <p className="text-lg font-semibold">{invoiceNumber}</p>
          <p className="text-foreground">{statusLabel}</p>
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
          <p><span className="text-muted-foreground">Issue date: </span>{formatDate(issueDate)}</p>
          <p><span className="text-muted-foreground">Due date: </span>{formatDate(dueDate)}</p>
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
            ) : items.map((item, index) => (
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

      <section className="ml-auto mt-6 w-full max-w-xs space-y-1 text-sm tabular-nums">
        <div className="flex justify-between"><span className="text-foreground">Subtotal</span><span>{formatCurrency(Number(subtotal), currency)}</span></div>
        {taxRate > 0 && Number(cgstAmount ?? 0) + Number(sgstAmount ?? 0) > 0 ? (
          <>
            <div className="flex justify-between"><span className="text-foreground">CGST ({taxRate / 2}%)</span><span>{formatCurrency(Number(cgstAmount), currency)}</span></div>
            <div className="flex justify-between"><span className="text-foreground">SGST ({taxRate / 2}%)</span><span>{formatCurrency(Number(sgstAmount), currency)}</span></div>
          </>
        ) : taxRate > 0 && Number(igstAmount ?? 0) > 0 ? (
          <div className="flex justify-between"><span className="text-foreground">IGST ({taxRate}%)</span><span>{formatCurrency(Number(igstAmount), currency)}</span></div>
        ) : taxRate > 0 ? (
          <div className="flex justify-between"><span className="text-foreground">Tax ({taxRate}%)</span><span>{formatCurrency(Number(taxAmount), currency)}</span></div>
        ) : null}
        {discount !== 0 && (
          <div className="flex justify-between"><span className="text-foreground">Discount</span><span>-{formatCurrency(discount, currency)}</span></div>
        )}
        <div className="flex justify-between border-t pt-2 text-base font-bold"><span>Total</span><span>{formatCurrency(Number(total), currency)}</span></div>
        {paid > 0 && (
          <div className="flex justify-between"><span className="text-foreground">Paid so far</span><span>{formatCurrency(paid, currency)}</span></div>
        )}
        {balance > 0 && (
          <div className="flex justify-between font-semibold"><span>Balance due</span><span>{formatCurrency(balance, currency)}</span></div>
        )}
      </section>

      {notes && (
        <section className="mt-8 text-sm">
          <p className="font-medium text-muted-foreground">Notes</p>
          <p className="mt-1 whitespace-pre-line">{notes}</p>
        </section>
      )}

      <footer className="mt-10 border-t pt-4 text-sm text-foreground">
        {paymentLinkUrl?.trim() && (
          <p className="mb-2 break-all"><span className="font-medium text-foreground">Payment link:</span> {paymentLinkUrl.trim()}</p>
        )}
        <p>Thank you — {agencyName}</p>
      </footer>
    </article>
  )
}
