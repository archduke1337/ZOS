"use client"

import Link from "next/link"
import { ArrowLeft, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { InvoiceSheet } from "@/components/invoices/invoice-sheet"
import { currencyOrInr } from "@/lib/finance/money"
import { portalPaymentLabel } from "@/components/portal/portal-invoices"
import type { getPortalInvoicePrintData } from "@/lib/appwrite/data-actions"

type PrintData = Awaited<ReturnType<typeof getPortalInvoicePrintData>>

/**
 * Client-facing printable invoice (portal). Data comes from the
 * portal-scoped action; rendering is the shared InvoiceSheet with
 * client-facing status wording and the agency GST/contact lines.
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

  const { invoice, agency } = data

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

      <InvoiceSheet
        agencyName={data.agencyName}
        agencyLines={(
          <>
            {agency.gstin && <p className="text-sm text-foreground">GSTIN: {agency.gstin}</p>}
            {agency.address && <p className="whitespace-pre-line text-sm text-foreground">{agency.address}</p>}
            {agency.email && <p className="text-sm text-foreground">{agency.email}</p>}
            {agency.phone && <p className="text-sm text-foreground">{agency.phone}</p>}
          </>
        )}
        statusLabel={portalPaymentLabel(invoice.status, invoice.dueDate)}
        invoiceNumber={invoice.invoiceNumber}
        client={data.client}
        issueDate={invoice.issueDate}
        dueDate={invoice.dueDate}
        items={data.items}
        subtotal={Number(invoice.subtotal)}
        taxRate={Number(invoice.taxRate ?? 0)}
        cgstAmount={invoice.cgstAmount}
        sgstAmount={invoice.sgstAmount}
        igstAmount={invoice.igstAmount}
        taxAmount={invoice.taxAmount}
        discount={Number(invoice.discount ?? 0)}
        total={Number(invoice.total)}
        paid={data.paid}
        balance={data.balance}
        notes={invoice.notes}
        paymentLinkUrl={data.paymentLinkUrl}
        currency={currencyOrInr(invoice.currency)}
      />
    </div>
  )
}
