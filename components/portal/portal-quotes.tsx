"use client"

import { PageHeading } from "@/components/ui/page-heading"

import { usePortalQuotations } from "@/hooks/use-data"
import { PortalLayout } from "./portal-layout"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { useState } from "react"

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  accepted: "default",
  sent: "secondary",
  draft: "outline",
  rejected: "destructive",
  expired: "destructive",
}

export function PortalQuotes() {
  const { quotations, isLoading } = usePortalQuotations()
  const [search, setSearch] = useState("")

  const filtered = quotations.filter((q) =>
    q.quotationNumber.toLowerCase().includes(search.toLowerCase()),
  )

  const fmt = (n: number) =>
    n.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })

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
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((q) => (
                  <TableRow key={q.$id}>
                    <TableCell className="font-medium">{q.quotationNumber}</TableCell>
                    <TableCell>
                      {q.validUntil ? new Date(q.validUntil).toLocaleDateString() : "—"}
                    </TableCell>
                    <TableCell className="text-right">{fmt(q.total)}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[q.status] ?? "secondary"}>
                        {q.status}
                      </Badge>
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
