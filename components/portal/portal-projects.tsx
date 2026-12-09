"use client"

import { EmptyState } from "@/components/ui/empty-state"

import { formatDate } from "@/lib/dates"
import { PageHeading } from "@/components/ui/page-heading"

import { usePortalProjects } from "@/hooks/use-data"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Input } from "@/components/ui/input"
import { useState } from "react"
import { projectStatusConfig } from "@/lib/ui/status"
import { DataLoadError } from "@/components/ui/data-load-error"
import Link from "next/link"
import { Button } from "@/components/ui/button"

export function PortalProjects() {
  const { projects, isLoading, isError, mutate } = usePortalProjects()
  const [search, setSearch] = useState("")

  const filtered = projects.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()),
  )

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <PageHeading title="Projects" />
          <Input
            placeholder="Search projects..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:max-w-xs"
          />
        </div>

        {isError ? (
          <DataLoadError message="Could not load your projects." onRetry={() => { void mutate() }} />
        ) : isLoading ? (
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
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base">
                      <Link href={`/portal/projects/${p.$id}`} className="rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{p.name}</Link>
                    </CardTitle>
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
                  <div className="pt-2">
                    <Button asChild size="sm" variant="outline" className="min-h-11 w-full sm:min-h-8">
                      <Link href={`/portal/projects/${p.$id}`}>View details</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
