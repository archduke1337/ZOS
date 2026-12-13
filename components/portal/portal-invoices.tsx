"use client"

import { EmptyState } from "@/components/ui/empty-state"
import { DocumentTotalsSummary } from "@/components/finance/document-totals-summary"

import { formatDate, localToday } from "@/lib/dates"
import { PageHeading } from "@/components/ui/page-heading"

import { usePortalInvoices, usePortalClient, usePortalInvoiceDetail } from "@/hooks/use-data"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { useState, useTransition } from "react"
import { formatCurrency } from "@/lib/finance/money"
import { isPastDue } from "@/lib/finance/invoice-state"
import { Button } from "@/components/ui/button"
import { humanizeStatus, invoiceStatusConfig } from "@/lib/ui/status"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { CalendarPlus, Printer } from "lucide-react"
import QRCode from "react-qr-code"

/** Client-facing payment state: an unpaid issued invoice reads as pending, not internal "sent". */
export function portalPaymentLabel(status: string, dueDate?: string): string {
  if ((status === "sent" || status === "partially_paid") && isPastDue(dueDate, localToday())) return "Payment overdue"
  switch (status) {
    case "sent": return "Pending payment"
    case "overdue": return "Payment overdue"
    case "partially_paid": return "Partially paid"
    case "paid": return "Paid"
    case "cancelled": return "Cancelled"
    default: return humanizeStatus(status)
  }
}

/** Client-facing labels for recorded payment methods (mirrors the staff picker). */
const portalPaymentMethodLabels: Record<string, string> = {
  bank_transfer: "Bank Transfer",
  upi: "UPI",
  cash: "Cash",
  cheque: "Cheque",
  card: "Card",
  other: "Other",
}

export function portalPaymentMethodLabel(method: string | null | undefined): string {
  return (method && portalPaymentMethodLabels[method]) || "Other"
}

function pad2(n: number) {
  return String(n).padStart(2, "0")
}

/** Downloads a one-event .ics for the invoice due date (09:00 local, 1-day alarm). */
function downloadDueDateIcs(invoiceNumber: string, dueDate: string, balance: number, currency: string) {
  const due = new Date(`${dueDate.slice(0, 10)}T09:00:00`)
  if (Number.isNaN(due.getTime())) return
  const end = new Date(due.getTime() + 60 * 60 * 1000)
  const stamp = (d: Date) => `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}T${pad2(d.getHours())}${pad2(d.getMinutes())}00`
  const utcStamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n")
  const summary = `Invoice ${invoiceNumber} due ${formatCurrency(balance, currency)}`
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ZOS//Portal Invoices//EN",
    "BEGIN:VEVENT",
    `UID:${invoiceNumber}-${dueDate.slice(0, 10)}@zos.zocav.tech`,
    `DTSTAMP:${utcStamp}`,
    `DTSTART:${stamp(due)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(summary)}`,
    `DESCRIPTION:${esc(`Payment of ${formatCurrency(balance, currency)} for invoice ${invoiceNumber} is due today.`)}`,
    "BEGIN:VALARM",
    "TRIGGER:-P1D",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(`Invoice ${invoiceNumber} is due tomorrow`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ]
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `invoice-${invoiceNumber}-due-date.ics`
  a.click()
  URL.revokeObjectURL(url)
}

export function PortalInvoices() {
  const { invoices, isLoading } = usePortalInvoices()
  const { client: portalClient } = usePortalClient()
  const viewOnly = portalClient?.role === "viewer"
  const [search, setSearch] = useState("")
  const [isPending] = useTransition()
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null)
  const { detail, isLoading: detailLoading, isError: detailIsError, mutate: mutateDetail } = usePortalInvoiceDetail(selectedInvoiceId)
  const detailCurrency = detail?.invoice.currency ?? "INR"
  const detailOverdue = detail ? isPastDue(detail.invoice.dueDate, localToday()) : false

  function openInvoice(invoiceId: string) {
    setSelectedInvoiceId(invoiceId)
  }

  const filtered = invoices.filter((inv) =>
    inv.invoiceNumber.toLowerCase().includes(search.toLowerCase()),
  )

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <PageHeading title="Invoices" />
          <Input
            placeholder="Search by invoice #..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:max-w-xs"
          />
        </div>

        {isLoading ? (
          <Skeleton className="h-64" />
        ) : filtered.length === 0 ? (
          <EmptyState contentClassName="py-10 text-center text-muted-foreground" message={search ? "No invoices match your search." : "No invoices yet."} />
        ) : (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead isRowHeader>Invoice #</TableHead>
                  <TableHead className="hidden md:table-cell">Issue Date</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Payment status</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((inv) => (
                  <TableRow key={inv.$id}>
                    <TableCell className="font-medium">{inv.invoiceNumber}</TableCell>
                    <TableCell className="hidden md:table-cell">{formatDate(inv.issueDate)}</TableCell>
                    <TableCell>{formatDate(inv.dueDate)}</TableCell>
                    <TableCell className="text-right">{formatCurrency(inv.total, inv.currency ?? "INR")}</TableCell>
                    <TableCell>
                      <Badge variant={invoiceStatusConfig[inv.status]?.variant ?? "secondary"}>
                        {portalPaymentLabel(inv.status, inv.dueDate)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        {inv.paymentUrl && !viewOnly && ["sent", "overdue", "partially_paid"].includes(inv.status) ? (
                          <Button size="sm" asChild className="min-h-11 md:min-h-8">
                            <a href={inv.paymentUrl} target="_blank" rel="noopener noreferrer">Pay invoice</a>
                          </Button>
                        ) : !viewOnly && ["sent", "overdue", "partially_paid"].includes(inv.status) ? (
                          <span className="hidden text-xs text-muted-foreground sm:inline">Agency link awaited</span>
                        ) : null}
                        <Button size="sm" variant="outline" disabled={isPending} className="min-h-11 md:min-h-8" onClick={() => openInvoice(inv.$id)}>
                          View
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>

      <Dialog open={!!selectedInvoiceId} onOpenChange={open => { if (!open) setSelectedInvoiceId(null) }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{detail?.invoice.invoiceNumber ?? "Invoice"}</DialogTitle>
            <DialogDescription>
              {detail ? `Issued ${formatDate(detail.invoice.issueDate)} · due ${formatDate(detail.invoice.dueDate)}` : ""}
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4 text-sm">
              <ul className="divide-y">
                {detail.items.map((item, index) => (
                  <li key={`${item.description}-${index}`} className="flex justify-between gap-4 py-2">
                    <span className="min-w-0">
                      {item.description}
                      <span className="block text-xs text-muted-foreground">
                        {item.quantity} × {formatCurrency(item.unitPrice, detailCurrency)}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium">{formatCurrency(item.amount, detailCurrency)}</span>
                  </li>
                ))}
              </ul>
              {detail.balance > 0 && detail.invoice.status !== "cancelled" ? (
                <div role="status" className={`rounded-lg border p-3 ${detailOverdue ? "border-destructive/50 bg-destructive/10" : "border-warning/50 bg-warning/10"}`}>
                  <p className="font-medium">{detailOverdue ? "Payment overdue" : "Payment pending"}</p>
                  <p className="text-muted-foreground">
                    {formatCurrency(detail.balance, detailCurrency)} due by {formatDate(detail.invoice.dueDate)}
                    {detail.paid > 0 || detail.tds > 0 || detail.creditsTotal > 0 ? ` · ${formatCurrency(detail.paid, detailCurrency)} paid${detail.tds > 0 ? ` + ${formatCurrency(detail.tds, detailCurrency)} TDS` : ""}${detail.creditsTotal > 0 ? ` + ${formatCurrency(detail.creditsTotal, detailCurrency)} credit` : ""}` : ""}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-2 min-h-11 bg-card sm:min-h-8"
                    onClick={() => downloadDueDateIcs(detail.invoice.invoiceNumber, detail.invoice.dueDate, detail.balance, detailCurrency)}
                  >
                    <CalendarPlus className="mr-1 h-4 w-4" aria-hidden /> Add due date to calendar
                  </Button>
                </div>
              ) : detail.invoice.status === "paid" ? (
                <div role="status" className="rounded-lg border border-primary/30 bg-primary/10 p-3">
                  <p className="font-medium">Paid in full</p>
                  <p className="text-muted-foreground">Thank you — nothing is due on this invoice.</p>
                </div>
              ) : null}
              <div className="space-y-1 border-t pt-3">
                <DocumentTotalsSummary subtotal={detail.invoice.subtotal} taxRate={detail.invoice.taxRate} taxAmount={detail.invoice.taxAmount} cgstAmount={detail.invoice.cgstAmount} sgstAmount={detail.invoice.sgstAmount} igstAmount={detail.invoice.igstAmount} discount={detail.invoice.discount} total={detail.invoice.total} currency={detailCurrency} paid={detail.paid} balance={detail.balance} />
                {detail.creditsTotal > 0 && (
                  <p className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Credit notes applied</span>
                    <span>-{formatCurrency(detail.creditsTotal, detailCurrency)}</span>
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" className="min-h-11 sm:min-h-8" asChild>
                  <a href={`/portal/invoices/${detail.invoice.$id}/print`} target="_blank" rel="noopener noreferrer">
                    <Printer className="mr-1 h-4 w-4" aria-hidden /> Print / PDF
                  </a>
                </Button>
              </div>
              {detail.payments.length > 0 && (
                <div className="space-y-2 border-t pt-3">
                  <p className="font-medium">Payment history</p>
                  <ul className="divide-y">
                    {detail.payments.map((payment, index) => (
                      <li key={`${payment.paymentDate}-${index}`} className="flex justify-between gap-4 py-2">
                        <span className="min-w-0">
                          {formatDate(payment.paymentDate)}
                          <span className="block text-xs text-muted-foreground">
                            {portalPaymentMethodLabel(payment.paymentMethod)}
                            {payment.reference && <> · <span className="font-mono">{payment.reference}</span></>}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1 text-right">
                          <span className="font-medium">
                            {formatCurrency(payment.amount, detailCurrency)}
                            {Number(payment.tdsAmount ?? 0) > 0 && (
                              <span className="block text-xs font-normal text-muted-foreground">+ {formatCurrency(Number(payment.tdsAmount), detailCurrency)} TDS</span>
                            )}
                          </span>
                          <Button type="button" variant="outline" size="sm" className="min-h-9 sm:min-h-7" asChild>
                            <a href={`/portal/receipts/${payment.$id}`} target="_blank" rel="noopener noreferrer">Receipt</a>
                          </Button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {detail.invoice.notes && <p className="text-muted-foreground">{detail.invoice.notes}</p>}
              {detail.invoice.status !== "paid" && detail.invoice.status !== "cancelled" && detail.balance > 0 && (
                viewOnly ? (
                  <p role="status" className="text-muted-foreground">Your portal access is view-only. Contact your agency to make this payment.</p>
                ) : detail.paymentLink ? (
                  <div className="space-y-2">
                    <Button asChild className="min-h-11 w-full">
                      <a href={detail.paymentLink.url} target="_blank" rel="noopener noreferrer">
                        Pay invoice · {formatCurrency(detail.balance, detailCurrency)}
                      </a>
                    </Button>
                    <div className="flex flex-col items-center gap-2 rounded-lg border p-3">
                      <QRCode value={detail.paymentLink.url} size={152} aria-label={`QR code to pay invoice ${detail.invoice.invoiceNumber}`} />
                      <p className="text-center text-xs text-muted-foreground">
                        Scan with your phone camera or any UPI app to open the secure payment page for {formatCurrency(detail.balance, detailCurrency)}.
                      </p>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Secure payment via Razorpay. This link was issued by your agency
                      {detail.paymentLink.expiresAt ? ` and expires ${formatDate(detail.paymentLink.expiresAt)}` : ""}.
                      After paying, this invoice updates automatically.
                    </p>
                  </div>
                ) : (
                  <p role="status" className="text-muted-foreground">
                    Payment pending — your agency will share a secure Razorpay payment link for this invoice.
                    You will also receive it by SMS/email if your contact details are on record.
                  </p>
                )
              )}
            </div>
          )}
          {detailLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {detailIsError && (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-destructive">That invoice could not be loaded.</p>
              <Button size="sm" variant="outline" onClick={() => { void mutateDetail() }}>Try again</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
