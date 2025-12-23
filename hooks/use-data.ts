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
  getReceipts,
} from "@/lib/appwrite/data-actions"
import type { Client, Project, Task, TeamMember, Quote, Expense, Invoice, Activity, Receipt } from "@/lib/appwrite/types"

// Clients hook
export function useClients() {
  const { data, error, isLoading, mutate } = useSWR<Client[]>(
    ["clients"],
    () => getClients(),
    { revalidateOnFocus: true, revalidateOnReconnect: true },
  )

  return {
    clients: data || [],
    isLoading,
    isError: error,
    mutate,
  }
}

// Projects hook
export function useProjects() {
  const { data, error, isLoading, mutate } = useSWR<Project[]>(
    ["projects"],
    async () => {
      const projects = await getProjects()
      // Parse JSON fields
      return projects.map((project) => ({
        ...project,
        services: typeof project.services === "string" ? JSON.parse(project.services) : project.services,
      }))
    },
    { revalidateOnFocus: true, revalidateOnReconnect: true },
  )

  return {
    projects: data || [],
    isLoading,
    isError: error,
    mutate,
  }
}

// Tasks hook
export function useTasks(projectId?: string) {
  const { data, error, isLoading, mutate } = useSWR<Task[]>(
    ["tasks", projectId],
    async () => {
      const tasks = projectId ? await getTasks() : await getTasks()
      // Filter by projectId if provided
      const filtered = projectId ? tasks.filter((t) => t.projectId === projectId) : tasks
      // Parse JSON fields
      return filtered.map((task) => ({
        ...task,
        checklist: typeof task.checklist === "string" ? JSON.parse(task.checklist) : task.checklist,
      }))
    },
    { revalidateOnFocus: true, revalidateOnReconnect: true },
  )

  return {
    tasks: data || [],
    isLoading,
    isError: error,
    mutate,
  }
}

// Team hook
export function useTeam() {
  const { data, error, isLoading, mutate } = useSWR<TeamMember[]>(
    ["team"],
    () => getTeam(),
    { revalidateOnFocus: true, revalidateOnReconnect: true },
  )

  return {
    team: data || [],
    isLoading,
    isError: error,
    mutate,
  }
}

// Quotes hook
export function useQuotes() {
  const { data, error, isLoading, mutate } = useSWR<Quote[]>(
    ["quotes"],
    async () => {
      const quotes = await getQuotes()
      // Parse JSON fields
      return quotes.map((quote) => {
        try {
          return {
            ...quote,
            services: typeof quote.services === "string" ? JSON.parse(quote.services) : quote.services,
          }
        } catch (e) {
          console.error("Error parsing quote services:", e, "quote:", quote)
          return {
            ...quote,
            services: [],
          }
        }
      })
    },
    { revalidateOnFocus: true, revalidateOnReconnect: true },
  )

  return {
    quotes: data || [],
    isLoading,
    isError: error,
    mutate,
  }
}

// Expenses hook
export function useExpenses(projectId?: string) {
  const { data, error, isLoading, mutate } = useSWR<Expense[]>(
    ["expenses", projectId],
    async () => {
      const expenses = await getExpenses()
      // Filter by projectId if provided
      return projectId ? expenses.filter((e) => e.projectId === projectId) : expenses
    },
    { revalidateOnFocus: true, revalidateOnReconnect: true },
  )

  return {
    expenses: data || [],
    isLoading,
    isError: error,
    mutate,
  }
}

// Activities hook
export function useActivities(limit = 50) {
  const { data, error, isLoading, mutate } = useSWR<Activity[]>(
    ["activities", limit],
    () => getActivities(limit),
    { revalidateOnFocus: true, revalidateOnReconnect: true },
  )

  return {
    activities: data || [],
    isLoading,
    isError: error,
    mutate,
  }
}

// Alias for useTeamMembers to match imports in other components
export function useTeamMembers() {
  const { team, isLoading, isError, mutate } = useTeam()
  return {
    teamMembers: team,
    isLoading,
    isError,
    mutate,
  }
}

// Invoices hook
export function useInvoices() {
  const { data, error, isLoading, mutate } = useSWR<Invoice[]>(
    ["invoices"],
    () => getInvoices(),
    { revalidateOnFocus: true, revalidateOnReconnect: true },
  )

  return {
    invoices: data || [],
    isLoading,
    isError: error,
    mutate,
  }
}

// Receipts hook
export function useReceipts() {
  const { data, error, isLoading, mutate } = useSWR<any[]>(
    ["receipts"],
    () => getReceipts(),
    { revalidateOnFocus: true, revalidateOnReconnect: true },
  )

  return {
    receipts: data || [],
    isLoading,
    isError: error,
    mutate,
  }
}
