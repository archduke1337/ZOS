"use client"

import useSWR from "swr"
import useSWRInfinite from "swr/infinite"
import { useEffect, useRef } from "react"
import { Channel, Client as AppwriteClient, Realtime } from "appwrite"
import { appwriteConfig } from "@/lib/appwrite/config"
import {
  getClients,
  getProjects,
  getTasks,
  getTasksByProject,
  getQuotations,
  getExpenses,
  getExpensesByProject,
  getInvoices,
  getWorkspaceStaff,
  getWorkspacePayments,
  getActivities,
  getMilestones,
  getServices,
  getCaseStudies,
  getTimeLogs,
  getTimeLogsForRange,
  getBudgets,
  getMyClient,
  getPortalProjects,
  getPortalInvoices,
  getPortalQuotations,
  getPortalOverview,
  getDashboardOverview,
  getReportsOverview,
  getInvoiceStats,
  getClientStats,
  getPaymentProviders,
  getRealtimeDatabaseId,
  getDocuments,
  getInstallments,
  getDeliverables,
  getTaskComments,
  getTaskDependencies,
  getDocumentLinks,
  getInvoiceItems,
  getQuotationItems,
  getPortalInvoiceDetail,
} from "@/lib/appwrite/data-actions"
import type { PublicPaymentProvider } from "@/lib/payments/types"
import type { DashboardOverviewData } from "@/lib/dashboard/overview"
import type { ReportsOverviewData, ReportsRange } from "@/lib/reports/overview"
import type {
  Client,
  Project,
  Task,
  Quotation,
  Expense,
  Invoice,
  Activity,
  Milestone,
  Service,
  CaseStudy,
  TimeLog,
  Budget,
  BudgetInstallment,
  Deliverable,
  TaskComment,
  TaskDependency,
  DocumentLink,
  InvoiceItem,
  QuotationItem,
  Document as AMSDocument,
} from "@/lib/appwrite/types"

/**
 * Polling cadence in ms. Set NEXT_PUBLIC_SWR_REFRESH_INTERVAL=0 to disable
 * polling (e.g. once Appwrite Realtime subscriptions are wired up).
 */
const REFRESH_INTERVAL = (() => {
  const raw = Number(process.env.NEXT_PUBLIC_SWR_REFRESH_INTERVAL)
  return Number.isFinite(raw) && raw >= 0 ? raw : 30000
})()

const realtimeOptions = {
  revalidateOnFocus: true,
  revalidateOnReconnect: true,
  refreshInterval: REFRESH_INTERVAL,
  refreshWhenHidden: false,
  refreshWhenOffline: false,
  dedupingInterval: 5000,
}

/**
 * Search-only consumers must not add another polling timer: they read whatever
 * the page already has cached and refresh on focus instead. The command palette
 * uses this so it does not fetch five collections every 30 s on every page.
 */
export const searchOnlyOptions = { ...realtimeOptions, refreshInterval: 0 }

/**
 * The overview aggregates every collection, so it polls far less often than a
 * single-entity page. `NEXT_PUBLIC_SWR_REFRESH_INTERVAL=0` still disables it.
 */
const OVERVIEW_INTERVAL = REFRESH_INTERVAL === 0 ? 0 : Math.max(REFRESH_INTERVAL, 120_000)

export const overviewOptions = { ...realtimeOptions, refreshInterval: OVERVIEW_INTERVAL }

/**
 * Realtime row-event subscription for one collection. Rows are written with
 * the API key and no per-row user permissions, so Appwrite may filter some
 * events out for browser subscribers — polling stays on as the fallback and
 * realtime simply makes permitted events instant.
 */
let realtimeClient: AppwriteClient | null = null
let realtimeDatabaseIdPromise: Promise<string> | null = null

function useRealtimeRows(collectionId: string | undefined, onEvent: () => void) {
  const onEventRef = useRef(onEvent)
  useEffect(() => {
    onEventRef.current = onEvent
  })
  useEffect(() => {
    if (!collectionId || !appwriteConfig.endpoint || !appwriteConfig.projectId) return
    let unsubscribe: (() => void) | undefined
    let cancelled = false
    realtimeDatabaseIdPromise ??= getRealtimeDatabaseId().catch(() => { realtimeDatabaseIdPromise = null; return "" })
    void realtimeDatabaseIdPromise.then(databaseId => {
      if (cancelled || !databaseId) return
      realtimeClient ??= new AppwriteClient().setEndpoint(appwriteConfig.endpoint).setProject(appwriteConfig.projectId)
      try {
        const realtime = new Realtime(realtimeClient)
        const subscription = realtime.subscribe(
          Channel.tablesdb(databaseId).table(collectionId).row(),
          () => onEventRef.current(),
        )
        void Promise.resolve(subscription).then(resolved => {
          if (cancelled) {
            void resolved.unsubscribe().catch(() => undefined)
          } else {
            unsubscribe = () => { void resolved.unsubscribe().catch(() => undefined) }
          }
        }).catch(() => undefined)
      } catch {
        unsubscribe = undefined
      }
    })
    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [collectionId])
}

/** Shared shape behind every list hook: SWR state plus a `refresh` alias for `mutate`. */
function useList<T>(key: readonly (string | number)[] | null, fetcher: () => Promise<T[]>, options = realtimeOptions, collectionId?: string) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<T[]>(key, fetcher, options)
  useRealtimeRows(collectionId, () => { void mutate() })
  return { data: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

/** Shared shape behind single-value hooks (stats, overviews, providers, portal). */
function useAction<T>(key: readonly (string | number)[] | null, fetcher: () => Promise<T>, options = realtimeOptions) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<T>(key, fetcher, options)
  return { data, isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

/** Shared skeleton behind the paginated infinite lists. */
function usePagedList<T>(getKey: (index: number) => readonly (string | number)[], fetchPage: (page: number) => Promise<T[]>, pageSize: number, options = realtimeOptions) {
  const { data, error, isLoading, isValidating, mutate, size, setSize } = useSWRInfinite<T[]>(
    getKey,
    (key) => fetchPage(key[key.length - 1] as number),
    options,
  )
  const pages = data ?? []
  const lastPage = pages[pages.length - 1]
  return {
    items: pages.flat(),
    isLoading,
    isValidating,
    isError: error,
    mutate,
    loadMore: () => setSize(size + 1),
    canLoadMore: lastPage ? lastPage.length >= pageSize : false,
  }
}

const C = appwriteConfig.collections

// ── Budgets ─────────────────────────────────────────────────────────────

// ── Time Logs ───────────────────────────────────────────────────────────

export function useTimeLogsForRange(startDate: string, endDate: string) {
  const { data, isLoading, isError } = useList<TimeLog>(
    ["timeLogs", "range", startDate, endDate],
    () => getTimeLogsForRange(startDate, endDate),
    realtimeOptions, C.timeLogs,
  )
  return { timeLogs: data, isLoading, isError }
}

// ── Clients ─────────────────────────────────────────────────────────────

export function useClients(options = realtimeOptions) {
  const { data, ...rest } = useList<Client>(["clients"], () => getClients(), options, C.clients)
  return { clients: data, ...rest }
}

// ── Projects ────────────────────────────────────────────────────────────

export function useProjects(options = realtimeOptions) {
  const { data, ...rest } = useList<Project>(["projects"], () => getProjects(), options, C.projects)
  return { projects: data, ...rest }
}

// ── Milestones ──────────────────────────────────────────────────────────

export function useMilestones(projectId: string | undefined) {
  const { data, ...rest } = useList<Milestone>(
    projectId ? ["milestones", projectId] : null,
    () => getMilestones(projectId!),
    realtimeOptions, C.milestones,
  )
  return { milestones: data, ...rest }
}

// ── Tasks ───────────────────────────────────────────────────────────────

export function useTasks(projectId?: string, options = realtimeOptions) {
  const { data, ...rest } = useList<Task>(
    ["tasks", projectId || "all"],
    () => projectId ? getTasksByProject(projectId) : getTasks(),
    options, C.tasks,
  )
  return { tasks: data, ...rest }
}

// ── Team Members ────────────────────────────────────────────────────────

// ── Quotations ──────────────────────────────────────────────────────────

export function useQuotations(options = realtimeOptions) {
  const { data, ...rest } = useList<Quotation>(["quotations"], () => getQuotations(), options, C.quotations)
  return { quotations: data, ...rest }
}

// ── Expenses ────────────────────────────────────────────────────────────

export function useExpenses(projectId?: string, options = realtimeOptions) {
  const { data, ...rest } = useList<Expense>(
    ["expenses", projectId || "all"],
    () => projectId ? getExpensesByProject(projectId) : getExpenses(),
    options, C.expenses,
  )
  return { expenses: data, ...rest }
}

// ── Invoices ────────────────────────────────────────────────────────────

export function useInvoices(options = realtimeOptions) {
  const { data, ...rest } = useList<Invoice>(["invoices"], () => getInvoices(), options, C.invoices)
  return { invoices: data, ...rest }
}

// ── Activities ──────────────────────────────────────────────────────────

export const INVOICES_PAGE_SIZE = 25

export function useInvoicesInfinite(status: string, clientId: string) {
  const { items, ...rest } = usePagedList<Invoice>(
    (index) => ["invoicesPage", status, clientId, index],
    (page) => getInvoices({
      limit: INVOICES_PAGE_SIZE,
      offset: page * INVOICES_PAGE_SIZE,
      status: status === "all" ? undefined : status,
      clientId: clientId === "all" ? undefined : clientId,
    }),
    INVOICES_PAGE_SIZE,
  )
  return { invoices: items, ...rest }
}

export function useInvoiceStats(options = realtimeOptions) {
  const { data, isLoading, isError, refresh } = useAction(["invoiceStats"], () => getInvoiceStats(), options)
  return { stats: data, isLoading, isError, refresh }
}

export const CLIENTS_PAGE_SIZE = 25

export function useClientsInfinite(search: string, sortBy: "name" | "status", sortOrder: "asc" | "desc") {
  const { items, ...rest } = usePagedList<Client>(
    (index) => ["clientsPage", search, sortBy, sortOrder, index],
    (page) => getClients({
      limit: CLIENTS_PAGE_SIZE,
      offset: page * CLIENTS_PAGE_SIZE,
      search: search || undefined,
      sortBy,
      sortOrder,
    }),
    CLIENTS_PAGE_SIZE,
  )
  return { clients: items, ...rest }
}

export function useClientStats(options = realtimeOptions) {
  const { data, isLoading, isError, refresh } = useAction(["clientStats"], () => getClientStats(), options)
  return { stats: data, isLoading, isError, refresh }
}

export function useActivities(limit = 50) {
  const { data, ...rest } = useList<Activity>(["activities", limit], () => getActivities({ limit }), realtimeOptions, C.activities)
  return { activities: data, ...rest }
}

// ── Services ────────────────────────────────────────────────────────────

export function useServices() {
  const { data, ...rest } = useList<Service>(["services"], () => getServices(), realtimeOptions, C.services)
  return { services: data, ...rest }
}

// ── Case Studies ────────────────────────────────────────────────────────

export function useCaseStudies() {
  const { data, ...rest } = useList<CaseStudy>(["caseStudies"], () => getCaseStudies(), realtimeOptions, C.caseStudies)
  return { caseStudies: data, ...rest }
}

// ── Time Logs ───────────────────────────────────────────────────────────

export function useTimeLogs(taskId?: string) {
  const { data, ...rest } = useList<TimeLog>(
    taskId ? ["timeLogs", taskId] : null,
    () => getTimeLogs({ taskId }),
    realtimeOptions, C.timeLogs,
  )
  return { timeLogs: data, ...rest }
}

// ── Budgets ─────────────────────────────────────────────────────────────

export function useBudgets(projectId: string | undefined) {
  const { data, ...rest } = useList<Budget>(
    projectId ? ["budgets", projectId] : null,
    () => getBudgets(projectId!),
    realtimeOptions, C.budgets,
  )
  return { budgets: data, ...rest }
}

// ── Documents & sub-entity lists ────────────────────────────────────────

export function useDocuments(options = realtimeOptions) {
  const { data, ...rest } = useList<AMSDocument>(["documents"], () => getDocuments(), options, C.documents)
  return { documents: data, ...rest }
}

export function useInstallments(budgetId: string | undefined) {
  const { data, ...rest } = useList<BudgetInstallment>(
    budgetId ? ["installments", budgetId] : null,
    () => getInstallments(budgetId!),
    realtimeOptions, C.budgetInstallments,
  )
  return { installments: data, ...rest }
}

export function useDeliverables(serviceId: string | undefined) {
  const { data, ...rest } = useList<Deliverable>(
    serviceId ? ["deliverables", serviceId] : null,
    () => getDeliverables(serviceId!),
    realtimeOptions, C.deliverables,
  )
  return { deliverables: data, ...rest }
}

export function useTaskComments(taskId: string | undefined) {
  const { data, ...rest } = useList<TaskComment>(
    taskId ? ["taskComments", taskId] : null,
    () => getTaskComments(taskId!),
    realtimeOptions, C.taskComments,
  )
  return { comments: data, ...rest }
}

export function useTaskDependencies(taskId: string | undefined) {
  const { data, ...rest } = useList<TaskDependency>(
    taskId ? ["taskDependencies", taskId] : null,
    () => getTaskDependencies(taskId!),
    realtimeOptions, C.taskDependencies,
  )
  return { dependencies: data, ...rest }
}

export function useInvoiceItems(invoiceId: string | undefined) {
  const { data, ...rest } = useList<InvoiceItem>(
    invoiceId ? ["invoiceItems", invoiceId] : null,
    () => getInvoiceItems(invoiceId!),
    realtimeOptions, C.invoiceItems,
  )
  return { items: data, ...rest }
}

export function useQuotationItems(quotationId: string | undefined) {
  const { data, ...rest } = useList<QuotationItem>(
    quotationId ? ["quotationItems", quotationId] : null,
    () => getQuotationItems(quotationId!),
    realtimeOptions, C.quotationItems,
  )
  return { items: data, ...rest }
}

export function useDocumentLinks(entityType: string | undefined, entityId: string | undefined) {
  const { data, ...rest } = useList<DocumentLink>(
    entityType && entityId ? ["documentLinks", entityType, entityId] : null,
    () => getDocumentLinks(entityType!, entityId!),
    realtimeOptions, C.documentLinks,
  )
  return { links: data, ...rest }
}

// ── Workspace staff (for assignees) ─────────────────────────────────────

export function useWorkspaceStaff(options = realtimeOptions) {
  const { data, ...rest } = useList<{ userId: string; name: string; email: string; role: string }>(
    ["workspaceStaff"],
    () => getWorkspaceStaff(),
    options, C.userRoles,
  )
  return { staff: data, ...rest }
}

// ── Staff dashboard overview (single aggregated server read) ────────────

export function useDashboardOverview(options = overviewOptions) {
  const { data, isLoading, isValidating, isError, refresh } = useAction<DashboardOverviewData>(["dashboardOverview"], () => getDashboardOverview(), options)
  return { overview: data, isLoading, isValidating, isError, refresh }
}

export function useReportsOverview(range: ReportsRange, options = overviewOptions) {
  const { data, isLoading, isValidating, isError, refresh } = useAction<ReportsOverviewData>(["reportsOverview", range], () => getReportsOverview(range), options)
  return { overview: data, isLoading, isValidating, isError, refresh }
}

// ── Portal (Client-facing) ──────────────────────────────────────────────

export function usePortalOverview() {
  const { data, isLoading, isError: error, mutate } = useAction(["portalOverview"], () => getPortalOverview(), realtimeOptions)
  return {
    client: data?.client ?? null,
    projects: data?.projects ?? [],
    invoices: data?.invoices ?? [],
    quotations: data?.quotations ?? [],
    financials: data?.financials ?? { totalInvoiced: 0, totalPaid: 0, outstanding: 0, overdue: 0 },
    isLoading,
    isError: error,
    mutate,
  }
}

export function usePortalClient() {
  const { data, isLoading, isError, mutate } = useAction(["portalClient"], () => getMyClient(), realtimeOptions)
  return { client: data ?? null, isLoading, isError, mutate }
}

export function usePortalProjects() {
  const { data, isLoading, isError, mutate } = useAction(["portalProjects"], () => getPortalProjects(), realtimeOptions)
  return { projects: data || [], isLoading, isError, mutate }
}

export function usePortalInvoices() {
  const { data, isLoading, isError, mutate } = useAction(["portalInvoices"], () => getPortalInvoices(), realtimeOptions)
  return { invoices: data || [], isLoading, isError, mutate }
}

export function usePortalQuotations() {
  const { data, isLoading, isError, mutate } = useAction(["portalQuotations"], () => getPortalQuotations(), realtimeOptions)
  return { quotations: data || [], isLoading, isError, mutate }
}

export function usePortalInvoiceDetail(invoiceId: string | null) {
  const { data, isLoading, isError, mutate } = useAction(
    invoiceId ? ["portalInvoiceDetail", invoiceId] : null,
    () => getPortalInvoiceDetail(invoiceId!),
    realtimeOptions,
  )
  return { detail: data ?? null, isLoading, isError, mutate }
}


export function usePaymentProviders(options = realtimeOptions) {
  const { data, isLoading, isError, refresh } = useAction<PublicPaymentProvider[]>(["paymentProviders"], () => getPaymentProviders(), options)
  return { providers: data ?? [], isLoading, isError, refresh }
}

export const workspacePaymentsKey = ["workspacePayments"] as const

export function useWorkspacePayments(options = realtimeOptions) {
  const { data, isLoading, isValidating, isError, refresh } = useAction(workspacePaymentsKey, () => getWorkspacePayments(), options)
  return { payments: data ?? [], isLoading, isValidating, isError, refresh }
}
