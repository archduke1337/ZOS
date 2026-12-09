"use client"

import { EmptyState } from "@/components/ui/empty-state"

import { formatDate } from "@/lib/dates"
import { PageHeading } from "@/components/ui/page-heading"

import { usePortalProjects } from "@/hooks/use-data"
import { PortalLayout } from "./portal-layout"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Input } from "@/components/ui/input"
import { useState } from "react"
import { projectStatusConfig } from "@/lib/ui/status"

export function PortalProjects() {
  const { projects, isLoading } = usePortalProjects()
  const [search, setSearch] = useState("")

  const filtered = projects.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()),
  )

  return (
    <PortalLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <PageHeading title="Projects" />
          <Input
            placeholder="Search projects..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-xs"
          />
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-36" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState contentClassName="py-10 text-center text-muted-foreground" message={search ? "No projects match your search." : "No projects yet."} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((p) => (
              <Card key={p.$id}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between">
                    <CardTitle className="text-base">{p.name}</CardTitle>
                    <Badge variant={projectStatusConfig[p.status]?.variant ?? "secondary"}>{projectStatusConfig[p.status]?.label ?? p.status}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-sm text-muted-foreground">
                  {p.description && <p className="line-clamp-2">{p.description}</p>}
                  <div className="flex justify-between pt-1">
                    <span>Priority: {p.priority}</span>
                    {p.expectedEndDate && (
                      <span>Due: {formatDate(p.expectedEndDate)}</span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </PortalLayout>
  )
}
