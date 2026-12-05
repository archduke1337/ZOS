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
  getWorkspacePayments,
  getActivities,
  getMilestones,
  getServices,
  getCaseStudies,
  getDashboardStats,
  getTimeLogs,
  getTimeLogsForRange,
  getBudgets,
  getAllBudgets,
  getMyClient,
  getPortalProjects,
  getPortalInvoices,
  getPortalQuotations,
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

export function useAllBudgets() {
  const { data, error, isLoading, mutate } = useSWR<Budget[]>(
    ["budgets", "all"],
    () => getAllBudgets(),
    realtimeOptions,
  )
  return { budgets: data || [], isLoading, isError: error, mutate, refresh: () => mutate() }
}

// ── Clients ─────────────────────────────────────────────────────────────

export function useClients() {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Client[]>(
    ["clients"],
    () => getClients(),
    realtimeOptions,
  )
  return { clients: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

// ── Projects ────────────────────────────────────────────────────────────

export function useProjects() {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Project[]>(
    ["projects"],
    () => getProjects(),
    realtimeOptions,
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

export function useTasks(projectId?: string) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Task[]>(
    ["tasks", projectId || "all"],
    () => projectId ? getTasksByProject(projectId) : getTasks(),
    realtimeOptions,
  )
  return { tasks: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

// ── Team Members ────────────────────────────────────────────────────────

export function useTeamMembers() {
  const { data, error, isLoading, mutate, isValidating } = useSWR<TeamMember[]>(
    ["teamMembers"],
    () => getAllTeamMembers(),
    realtimeOptions,
  )
  return { teamMembers: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

// Alias
export function useTeam() {
  const { teamMembers, isLoading, isValidating, isError, mutate, refresh } = useTeamMembers()
  return { team: teamMembers, isLoading, isValidating, isError, mutate, refresh }
}

// ── Quotations ──────────────────────────────────────────────────────────

export function useQuotations() {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Quotation[]>(
    ["quotations"],
    () => getQuotations(),
    realtimeOptions,
  )
  return { quotations: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

// Legacy alias
export function useQuotes() {
  const { quotations, ...rest } = useQuotations()
  return { quotes: quotations, ...rest }
}

// ── Expenses ────────────────────────────────────────────────────────────

export function useExpenses(projectId?: string) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Expense[]>(
    ["expenses", projectId || "all"],
    () => projectId ? getExpensesByProject(projectId) : getExpenses(),
    realtimeOptions,
  )
  return { expenses: data || [], isLoading, isValidating, isError: error, mutate, refresh: () => mutate() }
}

// ── Invoices ────────────────────────────────────────────────────────────

export function useInvoices() {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Invoice[]>(
    ["invoices"],
    () => getInvoices(),
    realtimeOptions,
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

// ── Dashboard Stats ─────────────────────────────────────────────────────

export function useDashboardStats() {
  const { data, error, isLoading, isValidating } = useSWR(
    ["dashboardStats"],
    () => getDashboardStats(),
    realtimeOptions,
  )

  return {
    stats: data || {
      totalClients: 0,
      activeProjects: 0,
      totalExpenses: 0,
      totalInvoiced: 0,
      totalPaid: 0,
      totalOverdue: 0,
      projectsByStatus: { draft: 0, active: 0, on_hold: 0, completed: 0, cancelled: 0 },
      totalQuotations: 0,
      pendingQuotations: 0,
    },
    isLoading,
    isValidating,
    isError: error,
  }
}

// ── Portal (Client-facing) ──────────────────────────────────────────────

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

export function usePortalQuotations() {
  const { data, error, isLoading, mutate } = useSWR(
    ["portalQuotations"],
    () => getPortalQuotations(),
    realtimeOptions,
  )
  return { quotations: data || [], isLoading, isError: error, mutate }
}


export const workspacePaymentsKey = ["workspacePayments"] as const

export function useWorkspacePayments() {
  const { data, isLoading, isValidating, error, mutate } = useSWR(
    workspacePaymentsKey,
    getWorkspacePayments,
    realtimeOptions,
  )
  return { payments: data ?? [], isLoading, isValidating, isError: error, refresh: () => mutate() }
}
