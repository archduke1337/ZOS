"use client"

import { formatWholeRupees } from "@/lib/finance/money"

import { useState, useMemo, useCallback, useDeferredValue } from "react"
import { useRouter } from "next/navigation"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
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

    const byCategory: SearchResult[][] = [[], [], [], [], []]

    for (const c of clients) {
      if (c.name.toLowerCase().includes(q) || (c.email && c.email.toLowerCase().includes(q))) {
        byCategory[0].push({ id: c.$id, title: c.name, subtitle: c.email || c.status, href: "/clients", icon: Users, type: "Client" })
      }
    }

    for (const p of projects) {
      if (p.name.toLowerCase().includes(q) || (p.description && p.description.toLowerCase().includes(q))) {
        byCategory[1].push({ id: p.$id, title: p.name, subtitle: p.status, href: "/projects", icon: FolderKanban, type: "Project" })
      }
    }

    for (const t of tasks) {
      if (t.name.toLowerCase().includes(q) || (t.description && t.description.toLowerCase().includes(q))) {
        byCategory[2].push({ id: t.$id, title: t.name, subtitle: t.status, href: "/tasks", icon: CheckSquare, type: "Task" })
      }
    }

    for (const inv of invoices) {
      if (inv.invoiceNumber.toLowerCase().includes(q)) {
        byCategory[3].push({ id: inv.$id, title: inv.invoiceNumber, subtitle: `${inv.status} — ${formatWholeRupees(inv.total)}`, href: "/invoices", icon: Receipt, type: "Invoice" })
      }
    }

    for (const qt of quotations) {
      if (qt.quotationNumber.toLowerCase().includes(q)) {
        byCategory[4].push({ id: qt.$id, title: qt.quotationNumber, subtitle: `${qt.status} — ${formatWholeRupees(qt.total)}`, href: "/quotes", icon: FileText, type: "Quote" })
      }
    }

    // Interleave categories round-robin so 20 client matches cannot starve
    // an exact invoice result out of the capped list.
    const items: SearchResult[] = []
    const maxPerCategory = Math.max(...byCategory.map(list => list.length))
    for (let i = 0; i < maxPerCategory && items.length < 20; i++) {
      for (const list of byCategory) {
        if (items.length >= 20) break
        const item = list[i]
        if (item) items.push(item)
      }
    }
    return items
  }, [deferredQuery, clients, projects, tasks, invoices, quotations])

  const navigate = useCallback(
    (href: string) => {
      onOpenChange(false)
      router.push(href)
    },
    [onOpenChange, router],
  )

  // Keyboard navigation (combobox pattern): arrows move the active option,
  // Enter opens it. Index is clamped at render so query changes never leave
  // it pointing past the end of the list.
  const [activeIndex, setActiveIndex] = useState(0)
  const clampedIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : 0
  const activeId = results[clampedIndex] ? `search-option-${results[clampedIndex].type}-${results[clampedIndex].id}` : undefined

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActiveIndex(index => (results.length > 0 ? Math.min(index + 1, results.length - 1) : 0))
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setActiveIndex(index => Math.max(index - 1, 0))
    } else if (event.key === "Enter") {
      const target = results[clampedIndex]
      if (target) {
        event.preventDefault()
        navigate(target.href)
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg p-0 gap-0 overflow-hidden">
        <DialogTitle className="sr-only">Search workspace</DialogTitle>
        <div className="flex items-center border-b px-3">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <Input
            placeholder="Search projects, clients, tasks, invoices..."
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActiveIndex(0) }}
            onKeyDown={onInputKeyDown}
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="search-results-list"
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            aria-label="Search workspace"
            className="border-0 focus-visible:ring-0 focus-visible:ring-offset-0 h-12"
            autoFocus
          />
          <kbd className="hidden sm:inline-flex h-5 items-center gap-1 rounded border bg-muted-bg px-1.5 font-mono text-[10px] text-muted-foreground">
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
            <div id="search-results-list" role="listbox" aria-label="Search results" className="p-2 space-y-0.5">
              {results.map((r, index) => (
                <button type="button"
                  key={`${r.type}-${r.id}`}
                  id={`search-option-${r.type}-${r.id}`}
                  role="option"
                  aria-selected={index === clampedIndex}
                  onClick={() => navigate(r.href)}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={`flex h-auto min-h-11 w-full items-center justify-start gap-3 rounded-md px-3 py-2 text-left hover:bg-secondary ${index === clampedIndex ? "bg-secondary text-secondary-foreground" : ""}`}
                >
                  <r.icon className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{r.title}</p>
                    <p className="text-xs text-muted-foreground truncate">{r.subtitle}</p>
                  </div>
                  <span className="text-xs text-muted-foreground shrink-0">{r.type}</span>
                </button>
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
