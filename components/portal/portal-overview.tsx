"use client"

import { formatWholeRupees } from "@/lib/finance/money"
import { formatDate } from "@/lib/dates"
import { humanizeStatus } from "@/lib/ui/status"

import { PageHeading } from "@/components/ui/page-heading"
import { StatCard } from "@/components/ui/stat-card"

import { usePortalOverview } from "@/hooks/use-data"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { FolderKanban, Receipt, FileText, DollarSign } from "lucide-react"
import { getStatusMeta, invoiceStatusConfig, projectStatusConfig, quotationStatusConfig } from "@/lib/ui/status"
import Link from "next/link"
import { DataLoadError } from "@/components/ui/data-load-error"

export function PortalOverview() {
  const { client, projects, invoices, quotations, financials, isLoading, isError, mutate } = usePortalOverview()
  const { totalInvoiced, outstanding } = financials

  if (isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading overview">
        <div className="space-y-2">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <PageHeading title="Overview" />
        <DataLoadError message="Could not load your overview." onRetry={() => { void mutate() }} />
      </div>
    )
  }

  if (!client) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <h2 className="text-xl font-semibold">No client account linked</h2>
        <p className="text-muted-foreground mt-2">
          Your user account is not associated with any client. Contact your agency to get access.
        </p>
      </div>
    )
  }

  const pendingQuotes = quotations.filter(q => q.status === "sent")

  return (
    <div className="space-y-6">
      <PageHeading title="Overview" description={`Projects, quotes, and invoices for ${client.name}.`} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={FolderKanban} label="Projects" value={projects.length} sublabel={`${projects.filter(p => p.status === "active").length} active`} />
        <StatCard icon={Receipt} label="Invoices" value={invoices.length} sublabel={`${invoices.filter(i => i.status === "paid").length} paid`} />
        <StatCard icon={FileText} label="Quotes" value={quotations.length} sublabel={`${pendingQuotes.length} pending review`} />
        <StatCard icon={DollarSign} label="Pending payment" value={formatWholeRupees(outstanding)} sublabel={outstanding > 0 ? `of ${formatWholeRupees(totalInvoiced)} total invoiced` : "Nothing due — all paid"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle>Recent Projects</CardTitle>
            <CardDescription className="text-muted-foreground">Your active and recent projects</CardDescription>
          </CardHeader>
          <CardContent>
            {projects.length === 0 ? (
              <p className="text-sm text-muted-foreground">No projects yet.</p>
            ) : (
              <ul className="divide-y">
                {projects.slice(0, 5).map(p => {
                  const meta = getStatusMeta(projectStatusConfig, p.status, "draft")
                  return (
                    <li key={p.$id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{p.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {humanizeStatus(p.priority)} priority{p.expectedEndDate ? ` · due ${formatDate(p.expectedEndDate)}` : ""}
                        </p>
                      </div>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </li>
                  )
                })}
              </ul>
            )}
            {projects.length > 5 && (
              <Link href="/portal/projects" className="mt-2 block w-fit rounded-sm text-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                View all projects &rarr;
              </Link>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle>Recent Invoices</CardTitle>
            <CardDescription className="text-muted-foreground">Your latest invoices</CardDescription>
          </CardHeader>
          <CardContent>
            {invoices.length === 0 ? (
              <p className="text-sm text-muted-foreground">No invoices yet.</p>
            ) : (
              <ul className="divide-y">
                {invoices.slice(0, 5).map(inv => {
                  const meta = getStatusMeta(invoiceStatusConfig, inv.status, "draft")
                  return (
                    <li key={inv.$id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{inv.invoiceNumber}</p>
                        <p className="text-xs text-muted-foreground">Due {formatDate(inv.dueDate)}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-sm font-medium">{formatWholeRupees(inv.total)}</span>
                        <Badge variant={meta.variant}>{inv.status === "sent" ? "Pending payment" : inv.status === "overdue" ? "Payment overdue" : meta.label}</Badge>
                        {inv.paymentUrl && client?.role !== "viewer" && ["sent", "overdue", "partially_paid"].includes(inv.status) && (
                          <a
                            href={inv.paymentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-11 items-center rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 md:min-h-8"
                          >
                            Pay invoice
                          </a>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
            {invoices.length > 5 && (
              <Link href="/portal/invoices" className="mt-2 block text-sm text-primary hover:underline">
                View all invoices &rarr;
              </Link>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Quotes awaiting your response</CardTitle>
          <CardDescription className="text-muted-foreground">Proposals sent by your agency</CardDescription>
        </CardHeader>
        <CardContent>
          {pendingQuotes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No quotes are waiting for your response.</p>
          ) : (
            <ul className="divide-y">
              {pendingQuotes.slice(0, 5).map(q => {
                const meta = getStatusMeta(quotationStatusConfig, q.status, "draft")
                return (
                  <li key={q.$id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{q.quotationNumber}</p>
                      <p className="text-xs text-muted-foreground">{q.validUntil ? `Valid until ${formatDate(q.validUntil)}` : "No expiry date"}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-sm font-medium">{formatWholeRupees(q.total)}</span>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          <Link href="/portal/quotes" className="mt-2 block text-sm text-primary hover:underline">
            View quotes &rarr;
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}
