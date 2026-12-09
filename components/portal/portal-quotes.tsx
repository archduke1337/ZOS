"use client"

import { formatDate } from "@/lib/dates"
import { PageHeading } from "@/components/ui/page-heading"

import { usePortalQuotations, usePortalClient } from "@/hooks/use-data"
import { formatCurrency } from "@/lib/finance/money"
import { respondToQuotation } from "@/lib/appwrite/data-actions"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { PortalLayout } from "./portal-layout"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { useState, useTransition } from "react"
import { quotationStatusConfig, type StatusVariant } from "@/lib/ui/status"

const statusVariant: Record<string, StatusVariant> = Object.fromEntries(
  Object.entries(quotationStatusConfig).map(([status, meta]) => [status, meta.variant]),
)

export function PortalQuotes() {
  const { quotations, isLoading, mutate } = usePortalQuotations()
  const { client: portalClient } = usePortalClient()
  const viewOnly = portalClient?.role === "viewer"
  const [now] = useState(() => Date.now())
  const [search, setSearch] = useState("")
  const [isPending, startTransition] = useTransition()
  const { toast } = useToast()

  function respond(id: string, quotationNumber: string, decision: "accepted" | "rejected") {
    const question = decision === "accepted"
      ? `Accept quotation ${quotationNumber}? Your agency will be notified on their dashboard.`
      : `Decline quotation ${quotationNumber}? You can still contact your agency to discuss it.`
    if (!window.confirm(question)) return
    startTransition(async () => {
      try {
        await respondToQuotation(id, decision)
        await mutate()
        toast({ title: decision === "accepted" ? "Quotation accepted" : "Quotation declined" })
      } catch (error) {
        toast({
          title: "Could not save your response",
          description: error instanceof Error ? error.message : "Try again or contact your agency.",
          variant: "destructive",
        })
      }
    })
  }

  const filtered = quotations.filter((q) =>
    q.quotationNumber.toLowerCase().includes(search.toLowerCase()),
  )

  const fmt = (n: number) => formatCurrency(n, "INR", "en-IN", 0)

  return (
    <PortalLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <PageHeading title="Quotes" />
          <Input
            placeholder="Search by quote #..."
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
              {search ? "No quotes match your search." : "No quotes yet."}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead isRowHeader>Quote #</TableHead>
                  <TableHead>Valid Until</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((q) => (
                  <TableRow key={q.$id}>
                    <TableCell className="font-medium">{q.quotationNumber}</TableCell>
                    <TableCell>
                      {q.validUntil ? formatDate(q.validUntil) : "—"}
                    </TableCell>
                    <TableCell className="text-right">{fmt(q.total)}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[q.status] ?? "secondary"}>
                        {quotationStatusConfig[q.status]?.label ?? q.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {q.status === "sent" && !viewOnly && !(q.validUntil && new Date(q.validUntil).getTime() < now) ? (
                        <div className="flex justify-end gap-2">
                          <Button size="sm" disabled={isPending} onClick={() => respond(q.$id, q.quotationNumber, "accepted")}>
                            Accept
                          </Button>
                          <Button size="sm" variant="outline" disabled={isPending} onClick={() => respond(q.$id, q.quotationNumber, "rejected")}>
                            Decline
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>
    </PortalLayout>
  )
}
