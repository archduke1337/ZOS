"use client"

import { formatWholeRupees } from "@/lib/finance/money"

import { Button } from "@/components/ui/button"

import { useState, useMemo, useCallback, useDeferredValue } from "react"
import { useRouter } from "next/navigation"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { useClients, useProjects, useTasks, useInvoices, useQuotations, searchOnlyOptions } from "@/hooks/use-data"
import {
  FolderKanban, Users, CheckSquare, Receipt, FileText, Search,
} from "lucide-react"

interface SearchResult {
  id: string
  title: string
  subtitle: string
  href: string
  icon: React.ElementType
  type: string
}

export function SearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  // Filtering five collections on every keystroke blocks the input on large
  // workspaces; defer the filter so typing stays responsive.
  const deferredQuery = useDeferredValue(query)

  const { clients, isLoading: clientsLoading } = useClients(searchOnlyOptions)
  const { projects, isLoading: projectsLoading } = useProjects(searchOnlyOptions)
  const { tasks, isLoading: tasksLoading } = useTasks(undefined, searchOnlyOptions)
  const { invoices, isLoading: invoicesLoading } = useInvoices(searchOnlyOptions)
  const { quotations, isLoading: quotationsLoading } = useQuotations(searchOnlyOptions)
  const isLoading = clientsLoading || projectsLoading || tasksLoading || invoicesLoading || quotationsLoading

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (next) setQuery("")
      onOpenChange(next)
    },
    [onOpenChange],
  )

  const results: SearchResult[] = useMemo(() => {
    const q = deferredQuery.toLowerCase().trim()
    if (!q) return []

    const items: SearchResult[] = []

    for (const c of clients) {
      if (c.name.toLowerCase().includes(q) || (c.email && c.email.toLowerCase().includes(q))) {
        items.push({ id: c.$id, title: c.name, subtitle: c.email || c.status, href: "/clients", icon: Users, type: "Client" })
      }
    }

    for (const p of projects) {
      if (p.name.toLowerCase().includes(q) || (p.description && p.description.toLowerCase().includes(q))) {
        items.push({ id: p.$id, title: p.name, subtitle: p.status, href: "/projects", icon: FolderKanban, type: "Project" })
      }
    }

    for (const t of tasks) {
      if (t.name.toLowerCase().includes(q) || (t.description && t.description.toLowerCase().includes(q))) {
        items.push({ id: t.$id, title: t.name, subtitle: t.status, href: "/tasks", icon: CheckSquare, type: "Task" })
      }
    }

    for (const inv of invoices) {
      if (inv.invoiceNumber.toLowerCase().includes(q)) {
        items.push({ id: inv.$id, title: inv.invoiceNumber, subtitle: `${inv.status} — ${formatWholeRupees(inv.total)}`, href: "/invoices", icon: Receipt, type: "Invoice" })
      }
    }

    for (const qt of quotations) {
      if (qt.quotationNumber.toLowerCase().includes(q)) {
        items.push({ id: qt.$id, title: qt.quotationNumber, subtitle: `${qt.status} — ${formatWholeRupees(qt.total)}`, href: "/quotes", icon: FileText, type: "Quote" })
      }
    }

    return items.slice(0, 20)
  }, [deferredQuery, clients, projects, tasks, invoices, quotations])

  const navigate = useCallback(
    (href: string) => {
      onOpenChange(false)
      router.push(href)
    },
    [onOpenChange, router],
  )

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg p-0 gap-0 overflow-hidden">
        <div className="flex items-center border-b px-3">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <Input
            placeholder="Search projects, clients, tasks, invoices..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="border-0 focus-visible:ring-0 focus-visible:ring-offset-0 h-12"
            autoFocus
          />
          <kbd className="hidden sm:inline-flex h-5 items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto">
          {query && isLoading && results.length === 0 && (
            <div className="space-y-2 p-2" aria-busy="true" aria-label="Searching">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          )}
          {query && !isLoading && results.length === 0 && (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No results for &quot;{query}&quot;
            </div>
          )}
          {results.length > 0 && (
            <div className="p-2 space-y-0.5">
              {results.map((r) => (
                <Button variant="ghost"
                  key={`${r.type}-${r.id}`}
                  onClick={() => navigate(r.href)}
                  className="h-auto min-h-11 w-full justify-start gap-3 px-3 py-2 text-left"
                >
                  <r.icon className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{r.title}</p>
                    <p className="text-xs text-muted-foreground truncate">{r.subtitle}</p>
                  </div>
                  <span className="text-xs text-muted-foreground shrink-0">{r.type}</span>
                </Button>
              ))}
            </div>
          )}
          {!query && (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Search by project, task, or client name.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
