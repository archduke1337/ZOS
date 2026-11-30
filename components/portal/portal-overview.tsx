"use client"

import { usePortalClient, usePortalProjects, usePortalInvoices, usePortalQuotations } from "@/hooks/use-data"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { FolderKanban, Receipt, FileText, DollarSign } from "lucide-react"
import Link from "next/link"
import { PortalLayout } from "./portal-layout"

export function PortalOverview() {
  const { client, isLoading: cl } = usePortalClient()
  const { projects, isLoading: pl } = usePortalProjects()
  const { invoices, isLoading: il } = usePortalInvoices()
  const { quotations, isLoading: ql } = usePortalQuotations()

  const isLoading = cl || pl || il || ql

  const totalInvoiced = invoices.reduce((s, i) => s + i.total, 0)
  const totalPaid = invoices.filter((i) => i.status === "paid").reduce((s, i) => s + i.total, 0)
  const outstanding = totalInvoiced - totalPaid

  if (isLoading) {
    return (
      <PortalLayout>
        <div className="space-y-6">
          <Skeleton className="h-8 w-64" />
          <div className="grid gap-4 md:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        </div>
      </PortalLayout>
    )
  }

  if (!client) {
    return (
      <PortalLayout>
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <h2 className="text-xl font-semibold">No client account linked</h2>
          <p className="text-muted-foreground mt-2">
            Your user account is not associated with any client. Contact your agency to get access.
          </p>
        </div>
      </PortalLayout>
    )
  }

  return (
    <PortalLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Welcome, {client.name}</h1>
          <p className="text-muted-foreground">Here&apos;s an overview of your account.</p>
        </div>

        {/* Stat cards */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Projects</CardTitle>
              <FolderKanban className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{projects.length}</div>
              <p className="text-xs text-muted-foreground">
                {projects.filter((p) => p.status === "active").length} active
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Invoices</CardTitle>
              <Receipt className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{invoices.length}</div>
              <p className="text-xs text-muted-foreground">
                {invoices.filter((i) => i.status === "paid").length} paid
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Quotes</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{quotations.length}</div>
              <p className="text-xs text-muted-foreground">
                {quotations.filter((q) => q.status === "sent").length} pending review
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Outstanding</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {outstanding.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}
              </div>
              <p className="text-xs text-muted-foreground">
                of {totalInvoiced.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })} total
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Recent projects */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Recent Projects</CardTitle>
              <CardDescription>Your active and recent projects</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {projects.slice(0, 5).map((p) => (
                <div key={p.$id} className="flex items-center justify-between">
                  <span className="font-medium text-sm">{p.name}</span>
                  <Badge variant={p.status === "active" ? "default" : "secondary"}>
                    {p.status}
                  </Badge>
                </div>
              ))}
              {projects.length === 0 && (
                <p className="text-sm text-muted-foreground">No projects yet.</p>
              )}
              {projects.length > 5 && (
                <Link href="/portal/projects" className="text-sm text-primary hover:underline block pt-1">
                  View all projects &rarr;
                </Link>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Invoices</CardTitle>
              <CardDescription>Your latest invoices</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {invoices.slice(0, 5).map((inv) => (
                <div key={inv.$id} className="flex items-center justify-between">
                  <span className="font-medium text-sm">{inv.invoiceNumber}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">
                      {inv.total.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}
                    </span>
                    <Badge
                      variant={inv.status === "paid" ? "default" : inv.status === "overdue" ? "destructive" : "secondary"}
                    >
                      {inv.status}
                    </Badge>
                  </div>
                </div>
              ))}
              {invoices.length === 0 && (
                <p className="text-sm text-muted-foreground">No invoices yet.</p>
              )}
              {invoices.length > 5 && (
                <Link href="/portal/invoices" className="text-sm text-primary hover:underline block pt-1">
                  View all invoices &rarr;
                </Link>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </PortalLayout>
  )
}
