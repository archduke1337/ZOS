"use client"

import { toastActionError } from "@/lib/ui/action-error"
import { confirmAction } from "@/lib/ui/confirm"

import { EmptyState } from "@/components/ui/empty-state"

import { formatDate } from "@/lib/dates"
import { PageHeading } from "@/components/ui/page-heading"

import { usePortalQuotations, usePortalClient } from "@/hooks/use-data"
import { formatWholeRupees } from "@/lib/finance/money"
import { respondToQuotation } from "@/lib/appwrite/data-actions"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { useState, useTransition } from "react"
import { quotationStatusConfig } from "@/lib/ui/status"
import { DataLoadError } from "@/components/ui/data-load-error"

export function PortalQuotes() {
  const { quotations, isLoading, isError, mutate } = usePortalQuotations()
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
    startTransition(async () => {
      if (!(await confirmAction(question))) return
      try {
        await respondToQuotation(id, decision)
      } catch (error) {
        toastActionError(toast, error, "Try again or contact your agency.", "Could not save your response")
        return
      }
      toast({ title: decision === "accepted" ? "Quotation accepted" : "Quotation declined" })
      void mutate()
    })
  }

  const filtered = quotations.filter((q) =>
    q.quotationNumber.toLowerCase().includes(search.toLowerCase()),
  )



  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <PageHeading title="Quotes" />
          <Input
            placeholder="Search by quote #..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:max-w-xs"
          />
        </div>

        {isError ? (
          <DataLoadError message="Could not load your quotes." onRetry={() => { void mutate() }} />
        ) : isLoading ? (
          <Skeleton className="h-64" />
        ) : filtered.length === 0 ? (
          <EmptyState contentClassName="py-10 text-center text-muted-foreground" message={search ? "No quotes match your search." : "No quotes yet."} />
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
                    <TableCell className="text-right">{formatWholeRupees(q.total)}</TableCell>
                    <TableCell>
                      {q.status === "sent" && q.validUntil && new Date(q.validUntil).getTime() < now ? (
                        <Badge variant="destructive">Expired</Badge>
                      ) : (
                        <Badge variant={quotationStatusConfig[q.status]?.variant ?? "secondary"}>
                          {quotationStatusConfig[q.status]?.label ?? q.status}
                        </Badge>
                      )}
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
    </>
  )
}
