"use client"

import useSWR from "swr"
import {
  getClients,
  getProjects,
  getTasks,
  getTeam,
  getQuotes,
  getExpenses,
  getInvoices,
  getActivities,
} from "@/lib/appwrite/data-actions"
import type { Client, Project, Task, TeamMember, Quote, Expense, Invoice, Activity } from "@/lib/appwrite/types"

// Refresh interval for real-time updates (30 seconds)
const REFRESH_INTERVAL = 30000

// Common SWR options for real-time syncing
const realtimeOptions = {
  revalidateOnFocus: true,
  revalidateOnReconnect: true,
  refreshInterval: REFRESH_INTERVAL,
  dedupingInterval: 5000,
}

// Clients hook
export function useClients() {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Client[]>(
    ["clients"],
    () => getClients(),
    realtimeOptions,
  )

  return {
    clients: data || [],
    isLoading,
    isValidating,
    isError: error,
    mutate,
    refresh: () => mutate(),
  }
}

// Projects hook
export function useProjects() {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Project[]>(
    ["projects"],
    async () => {
      const projects = await getProjects()
      // Parse JSON fields
      return projects.map((project) => ({
        ...project,
        services: typeof project.services === "string" ? JSON.parse(project.services) : (project.services || []),
      }))
    },
    realtimeOptions,
  )

  return {
    projects: data || [],
    isLoading,
    isValidating,
    isError: error,
    mutate,
    refresh: () => mutate(),
  }
}

// Tasks hook
export function useTasks(projectId?: string) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Task[]>(
    ["tasks", projectId],
    async () => {
      const tasks = await getTasks()
      // Filter by projectId if provided
      const filtered = projectId ? tasks.filter((t) => t.projectId === projectId) : tasks
      // Parse JSON fields
      return filtered.map((task) => ({
        ...task,
        checklist: typeof task.checklist === "string" ? JSON.parse(task.checklist) : (task.checklist || []),
      }))
    },
    realtimeOptions,
  )

  return {
    tasks: data || [],
    isLoading,
    isValidating,
    isError: error,
    mutate,
    refresh: () => mutate(),
  }
}

// Team hook
export function useTeam() {
  const { data, error, isLoading, mutate, isValidating } = useSWR<TeamMember[]>(
    ["team"],
    () => getTeam(),
    realtimeOptions,
  )

  return {
    team: data || [],
    isLoading,
    isValidating,
    isError: error,
    mutate,
    refresh: () => mutate(),
  }
}

// Quotes hook
export function useQuotes() {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Quote[]>(
    ["quotes"],
    async () => {
      const quotes = await getQuotes()
      // Parse JSON fields
      return quotes.map((quote) => {
        try {
          return {
            ...quote,
            services: typeof quote.services === "string" ? JSON.parse(quote.services) : (quote.services || []),
          }
        } catch {
          // Return empty services array on parse error
          return {
            ...quote,
            services: [],
          }
        }
      })
    },
    realtimeOptions,
  )

  return {
    quotes: data || [],
    isLoading,
    isValidating,
    isError: error,
    mutate,
    refresh: () => mutate(),
  }
}

// Expenses hook
export function useExpenses(projectId?: string) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Expense[]>(
    ["expenses", projectId],
    async () => {
      const expenses = await getExpenses()
      // Filter by projectId if provided
      return projectId ? expenses.filter((e) => e.projectId === projectId) : expenses
    },
    realtimeOptions,
  )

  return {
    expenses: data || [],
    isLoading,
    isValidating,
    isError: error,
    mutate,
    refresh: () => mutate(),
  }
}

// Activities hook
export function useActivities(limit = 50) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Activity[]>(
    ["activities", limit],
    () => getActivities(limit),
    realtimeOptions,
  )

  return {
    activities: data || [],
    isLoading,
    isValidating,
    isError: error,
    mutate,
    refresh: () => mutate(),
  }
}

// Alias for useTeamMembers to match imports in other components
export function useTeamMembers() {
  const { team, isLoading, isError, mutate, isValidating, refresh } = useTeam()
  return {
    teamMembers: team,
    isLoading,
    isValidating,
    isError,
    mutate,
    refresh,
  }
}

// Invoices hook
export function useInvoices() {
  const { data, error, isLoading, mutate, isValidating } = useSWR<Invoice[]>(
    ["invoices"],
    () => getInvoices(),
    realtimeOptions,
  )

  return {
    invoices: data || [],
    isLoading,
    isValidating,
    isError: error,
    mutate,
    refresh: () => mutate(),
  }
}

// Combined dashboard stats hook for efficient loading
export function useDashboardStats() {
  const { projects, isLoading: projectsLoading, isValidating: projectsValidating } = useProjects()
  const { tasks, isLoading: tasksLoading, isValidating: tasksValidating } = useTasks()
  const { clients, isLoading: clientsLoading, isValidating: clientsValidating } = useClients()
  const { expenses, isLoading: expensesLoading, isValidating: expensesValidating } = useExpenses()
  const { invoices, isLoading: invoicesLoading, isValidating: invoicesValidating } = useInvoices()
  const { quotes, isLoading: quotesLoading, isValidating: quotesValidating } = useQuotes()
  const { team, isLoading: teamLoading, isValidating: teamValidating } = useTeam()

  const isLoading = projectsLoading || tasksLoading || clientsLoading || expensesLoading || invoicesLoading || quotesLoading || teamLoading
  const isValidating = projectsValidating || tasksValidating || clientsValidating || expensesValidating || invoicesValidating || quotesValidating || teamValidating

  return {
    projects,
    tasks,
    clients,
    expenses,
    invoices,
    quotes,
    team,
    isLoading,
    isValidating,
  }
}
