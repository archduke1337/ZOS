"use client"

import { EmptyState } from "@/components/ui/empty-state"
import { DocumentTotalsSummary } from "@/components/finance/document-totals-summary"

import { formatDate } from "@/lib/dates"
import { PageHeading } from "@/components/ui/page-heading"

import { usePortalInvoices, usePaymentProviders, usePortalClient, usePortalInvoiceDetail } from "@/hooks/use-data"
import { PaymentOptions } from "@/components/payments/payment-options"
import { PortalLayout } from "./portal-layout"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { useState, useTransition } from "react"
import { createPortalPaymentLink } from "@/lib/appwrite/data-actions"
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
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null)
  const { detail, isLoading: detailLoading, isError: detailIsError, mutate: mutateDetail } = usePortalInvoiceDetail(selectedInvoiceId)

  function openInvoice(invoiceId: string) {
    setSelectedInvoiceId(invoiceId)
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
          <EmptyState contentClassName="py-10 text-center text-muted-foreground" message={search ? "No invoices match your search." : "No invoices yet."} />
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

      <Dialog open={!!selectedInvoiceId} onOpenChange={open => { if (!open) setSelectedInvoiceId(null) }}>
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
              <div className="space-y-1 border-t pt-3">
                <DocumentTotalsSummary subtotal={detail.invoice.subtotal} taxRate={detail.invoice.taxRate} taxAmount={detail.invoice.taxAmount} discount={detail.invoice.discount} total={detail.invoice.total} paid={detail.paid} balance={detail.balance} />
              </div>
              {detail.invoice.notes && <p className="text-muted-foreground">{detail.invoice.notes}</p>}
              {detail.invoice.status !== "paid" && detail.invoice.status !== "cancelled" && detail.balance > 0 && !viewOnly && (
                <PaymentOptions
                  amount={detail.balance}
                  providers={providers}
                  onCreateLink={provider => createPortalPaymentLink(detail.invoice.$id, provider)}
                />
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
    </PortalLayout>
  )
}
