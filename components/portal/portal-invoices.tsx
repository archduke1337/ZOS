"use client"

import { formatDate } from "@/lib/dates"
import { PageHeading } from "@/components/ui/page-heading"

import { usePortalInvoices, usePaymentProviders, usePortalClient } from "@/hooks/use-data"
import { PaymentOptions } from "@/components/payments/payment-options"
import { PortalLayout } from "./portal-layout"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { useState, useTransition } from "react"
import { createPortalPaymentLink, getPortalInvoiceDetail } from "@/lib/appwrite/data-actions"
import { formatCurrency } from "@/lib/finance/money"
import { Button } from "@/components/ui/button"
import { invoiceStatusConfig, type StatusVariant } from "@/lib/ui/status"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"

const statusVariant: Record<string, StatusVariant> = Object.fromEntries(
  Object.entries(invoiceStatusConfig).map(([status, meta]) => [status, meta.variant]),
)

export function PortalInvoices() {
  const { invoices, isLoading } = usePortalInvoices()
  const { providers } = usePaymentProviders()
  const { client: portalClient } = usePortalClient()
  const viewOnly = portalClient?.role === "viewer"
  const [search, setSearch] = useState("")
  const [isPending, startTransition] = useTransition()
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof getPortalInvoiceDetail>> | null>(null)
  const [detailError, setDetailError] = useState("")

  function openInvoice(invoiceId: string) {
    setDetailError("")
    startTransition(async () => {
      try {
        setDetail(await getPortalInvoiceDetail(invoiceId))
      } catch {
        setDetailError("That invoice could not be loaded. Try again.")
      }
    })
  }

  const filtered = invoices.filter((inv) =>
    inv.invoiceNumber.toLowerCase().includes(search.toLowerCase()),
  )

  const fmt = (n: number) => formatCurrency(n, "INR", "en-IN", 0)

  return (
    <PortalLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <PageHeading title="Invoices" />
          <Input
            placeholder="Search by invoice #..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-xs"
          />
        </div>

        {isLoading ? (
          <Skeleton className="h-64" />
        ) : filtered.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground">
              {search ? "No invoices match your search." : "No invoices yet."}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead isRowHeader>Invoice #</TableHead>
                  <TableHead>Issue Date</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((inv) => (
                  <TableRow key={inv.$id}>
                    <TableCell className="font-medium">{inv.invoiceNumber}</TableCell>
                    <TableCell>{formatDate(inv.issueDate)}</TableCell>
                    <TableCell>{formatDate(inv.dueDate)}</TableCell>
                    <TableCell className="text-right">{fmt(inv.total)}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[inv.status] ?? "secondary"}>
                        {invoiceStatusConfig[inv.status]?.label ?? inv.status.replace("_", " ")}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" disabled={isPending} onClick={() => openInvoice(inv.$id)}>
                        View
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>

      <Dialog open={!!detail} onOpenChange={open => { if (!open) setDetail(null) }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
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
                        {item.quantity} × {formatCurrency(item.unitPrice)}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium">{formatCurrency(item.amount)}</span>
                  </li>
                ))}
              </ul>
              <dl className="space-y-1 border-t pt-3">
                <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{formatCurrency(detail.invoice.subtotal)}</dd></div>
                {Number(detail.invoice.taxRate ?? 0) > 0 && (
                  <div className="flex justify-between"><dt className="text-muted-foreground">Tax ({detail.invoice.taxRate}%)</dt><dd>{formatCurrency(detail.invoice.taxAmount ?? 0)}</dd></div>
                )}
                {Number(detail.invoice.discount ?? 0) > 0 && (
                  <div className="flex justify-between"><dt className="text-muted-foreground">Discount</dt><dd>-{formatCurrency(detail.invoice.discount ?? 0)}</dd></div>
                )}
                <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{formatCurrency(detail.invoice.total)}</dd></div>
                {detail.paid > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">Paid so far</dt><dd>{formatCurrency(detail.paid)}</dd></div>}
                {detail.paid > 0 && detail.balance > 0 && <div className="flex justify-between font-medium"><dt>Balance due</dt><dd>{formatCurrency(detail.balance)}</dd></div>}
              </dl>
              {detail.invoice.notes && <p className="text-muted-foreground">{detail.invoice.notes}</p>}
              {detail.invoice.status !== "paid" && detail.invoice.status !== "cancelled" && detail.balance > 0 && !viewOnly && (
                <PaymentOptions
                  invoiceNumber={detail.invoice.invoiceNumber}
                  amount={detail.balance}
                  upiId={detail.invoice.upiId}
                  providers={providers}
                  onCreateLink={provider => createPortalPaymentLink(detail.invoice.$id, provider)}
                />
              )}
            </div>
          )}
          {detailError && <p role="alert" className="text-sm text-destructive">{detailError}</p>}
        </DialogContent>
      </Dialog>
    </PortalLayout>
  )
}
