"use client"

import useSWR from "swr"
import { getDatabases } from "@/lib/appwrite/client"
import { appwriteConfig } from "@/lib/appwrite/config"
import { Query } from "appwrite"
import type { Client, Project, Task, TeamMember, Quote, Expense, Activity } from "@/lib/appwrite/types"

// Generic fetcher for Appwrite collections
async function fetcher<T>(collectionId: string, queries: string[] = []): Promise<T[]> {
  try {
    const databases = getDatabases()
    const response = await databases.listDocuments(appwriteConfig.databaseId, collectionId, queries)
    return response.documents as T[]
  } catch {
    return []
  }
}

// Clients hook
export function useClients() {
  const { data, error, isLoading, mutate } = useSWR<Client[]>(
    ["clients"],
    () => fetcher<Client>(appwriteConfig.collections.clients, [Query.orderDesc("$createdAt"), Query.limit(100)]),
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
    () => fetcher<Project>(appwriteConfig.collections.projects, [Query.orderDesc("$createdAt"), Query.limit(100)]),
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
  const queries = projectId
    ? [Query.equal("projectId", projectId), Query.orderDesc("$createdAt")]
    : [Query.orderDesc("$createdAt"), Query.limit(200)]

  const { data, error, isLoading, mutate } = useSWR<Task[]>(
    ["tasks", projectId],
    () => fetcher<Task>(appwriteConfig.collections.tasks, queries),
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
    () => fetcher<TeamMember>(appwriteConfig.collections.team, [Query.orderAsc("name"), Query.limit(50)]),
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
    () => fetcher<Quote>(appwriteConfig.collections.quotes, [Query.orderDesc("$createdAt"), Query.limit(100)]),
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
  const queries = projectId
    ? [Query.equal("projectId", projectId), Query.orderDesc("$createdAt")]
    : [Query.orderDesc("$createdAt"), Query.limit(200)]

  const { data, error, isLoading, mutate } = useSWR<Expense[]>(
    ["expenses", projectId],
    () => fetcher<Expense>(appwriteConfig.collections.expenses, queries),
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
    () => fetcher<Activity>(appwriteConfig.collections.activities, [Query.orderDesc("$createdAt"), Query.limit(limit)]),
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
