"use client"

import useSWR from "swr"
import {
  getClients,
  getProjects,
  getTasks,
  getTasksByProject,
  getAllTeamMembers,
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
  getAllBudgets,
  getMyClient,
  getPortalProjects,
  getPortalInvoices,
  getPortalFinancials,
  getPortalQuotations,
  getPortalOverview,
} from "@/lib/appwrite/data-actions"
import type {
  Client,
  Project,
  Task,
  TeamMember,
  Quotation,
  Expense,
  Invoice,
  Activity,
  Milestone,
  Service,
  CaseStudy,
  TimeLog,
  Budget,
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

// ── Budgets ─────────────────────────────────────────────────────────────

// ── Time Logs ───────────────────────────────────────────────────────────

export function useTimeLogsForRange(startDate: string, endDate: string) {
  const { data, error, isLoading } = useSWR<TimeLog[]>(
    ["timeLogs", "range", startDate, endDate],
    () => getTimeLogsForRange(startDate, endDate),
    realtimeOptions,
  )
  return { timeLogs: data || [], isLoading, isError: error }
}

export function useAllBudgets(options = realtimeOptions) {
  const { data, error, isLoading, mutate } = useSWR<Budget[]>(
    ["budgets", "all"],
    () => getAllBudgets(),
    options,
  )
  return { budgets: data || [], isLoading, isError: error, mutate, refresh: () => mutate() }
}

// ── Clients ─────────────────────────────────────────────────────────────

export function useClients(options = realtimeOptions) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Client[]>(
    ["clients"],
    () => getClients(),
    options,
  )
  return { clients: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

// ── Projects ────────────────────────────────────────────────────────────

export function useProjects(options = realtimeOptions) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Project[]>(
    ["projects"],
    () => getProjects(),
    options,
  )
  return { projects: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

// ── Milestones ──────────────────────────────────────────────────────────

export function useMilestones(projectId: string | undefined) {
  const { data, error, isLoading, mutate } = useSWR<Milestone[]>(
    projectId ? ["milestones", projectId] : null,
    () => getMilestones(projectId!),
    realtimeOptions,
  )
  return { milestones: data || [], isLoading, isError: error, mutate, refresh: () => mutate() }
}

// ── Tasks ───────────────────────────────────────────────────────────────

export function useTasks(projectId?: string, options = realtimeOptions) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Task[]>(
    ["tasks", projectId || "all"],
    () => projectId ? getTasksByProject(projectId) : getTasks(),
    options,
  )
  return { tasks: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

// ── Team Members ────────────────────────────────────────────────────────

export function useTeamMembers(options = realtimeOptions) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<TeamMember[]>(
    ["teamMembers"],
    () => getAllTeamMembers(),
    options,
  )
  return { teamMembers: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

// Alias
export function useTeam(options = realtimeOptions) {
  const { teamMembers, isLoading, isValidating, isError, mutate, refresh } = useTeamMembers(options)
  return { team: teamMembers, isLoading, isValidating, isError, mutate, refresh }
}

// ── Quotations ──────────────────────────────────────────────────────────

export function useQuotations(options = realtimeOptions) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Quotation[]>(
    ["quotations"],
    () => getQuotations(),
    options,
  )
  return { quotations: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

// Legacy alias
export function useQuotes() {
  const { quotations, ...rest } = useQuotations()
  return { quotes: quotations, ...rest }
}

// ── Expenses ────────────────────────────────────────────────────────────

export function useExpenses(projectId?: string, options = realtimeOptions) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Expense[]>(
    ["expenses", projectId || "all"],
    () => projectId ? getExpensesByProject(projectId) : getExpenses(),
    options,
  )
  return { expenses: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

// ── Invoices ────────────────────────────────────────────────────────────

export function useInvoices(options = realtimeOptions) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Invoice[]>(
    ["invoices"],
    () => getInvoices(),
    options,
  )
  return { invoices: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

// ── Activities ──────────────────────────────────────────────────────────

export function useActivities(limit = 50) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Activity[]>(
    ["activities", limit],
    () => getActivities({ limit }),
    realtimeOptions,
  )
  return { activities: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

// ── Services ────────────────────────────────────────────────────────────

export function useServices() {
  const { data, error, isLoading, mutate } = useSWR<Service[]>(
    ["services"],
    () => getServices(),
    realtimeOptions,
  )
  return { services: data || [], isLoading, isError: error, mutate, refresh: () => mutate() }
}

// ── Case Studies ────────────────────────────────────────────────────────

export function useCaseStudies() {
  const { data, error, isLoading, mutate } = useSWR<CaseStudy[]>(
    ["caseStudies"],
    () => getCaseStudies(),
    realtimeOptions,
  )
  return { caseStudies: data || [], isLoading, isError: error, mutate, refresh: () => mutate() }
}

// ── Time Logs ───────────────────────────────────────────────────────────

export function useTimeLogs(taskId?: string) {
  const { data, error, isLoading, mutate } = useSWR<TimeLog[]>(
    taskId ? ["timeLogs", taskId] : null,
    () => getTimeLogs({ taskId }),
    realtimeOptions,
  )
  return { timeLogs: data || [], isLoading, isError: error, mutate, refresh: () => mutate() }
}

// ── Budgets ─────────────────────────────────────────────────────────────

export function useBudgets(projectId: string | undefined) {
  const { data, error, isLoading, mutate } = useSWR<Budget[]>(
    projectId ? ["budgets", projectId] : null,
    () => getBudgets(projectId!),
    realtimeOptions,
  )
  return { budgets: data || [], isLoading, isError: error, mutate, refresh: () => mutate() }
}

// ── Workspace staff (for assignees) ─────────────────────────────────────

export function useWorkspaceStaff(options = realtimeOptions) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<{ userId: string; name: string; email: string; role: string }[]>(
    ["workspaceStaff"],
    () => getWorkspaceStaff(),
    options,
  )
  return { staff: data || [], isLoading, isValidating, isError: error, mutate }
}

// ── Portal (Client-facing) ──────────────────────────────────────────────

export function usePortalOverview() {
  const { data, error, isLoading, mutate } = useSWR(
    ["portalOverview"],
    () => getPortalOverview(),
    realtimeOptions,
  )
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
  const { data, error, isLoading, mutate } = useSWR(
    ["portalClient"],
    () => getMyClient(),
    realtimeOptions,
  )
  return { client: data ?? null, isLoading, isError: error, mutate }
}

export function usePortalProjects() {
  const { data, error, isLoading, mutate } = useSWR(
    ["portalProjects"],
    () => getPortalProjects(),
    realtimeOptions,
  )
  return { projects: data || [], isLoading, isError: error, mutate }
}

export function usePortalInvoices() {
  const { data, error, isLoading, mutate } = useSWR(
    ["portalInvoices"],
    () => getPortalInvoices(),
    realtimeOptions,
  )
  return { invoices: data || [], isLoading, isError: error, mutate }
}

export function usePortalFinancials() {
  const { data, error, isLoading } = useSWR(
    ["portalFinancials"],
    () => getPortalFinancials(),
    realtimeOptions,
  )
  return { financials: data ?? { totalInvoiced: 0, totalPaid: 0, outstanding: 0, overdue: 0 }, isLoading, isError: error }
}

export function usePortalQuotations() {
  const { data, error, isLoading, mutate } = useSWR(
    ["portalQuotations"],
    () => getPortalQuotations(),
    realtimeOptions,
  )
  return { quotations: data || [], isLoading, isError: error, mutate }
}


export const workspacePaymentsKey = ["workspacePayments"] as const

export function useWorkspacePayments(options = realtimeOptions) {
  const { data, isLoading, isValidating, error, mutate } = useSWR(
    workspacePaymentsKey,
    getWorkspacePayments,
    options,
  )
  return { payments: data ?? [], isLoading, isValidating, isError: error, refresh: () => mutate() }
}
