import type { TablesDB } from "node-appwrite"
import type { ActivityTargetType } from "./types"

/**
 * Resolve the project an activity belongs to from its target document.
 *
 * Shared by runtime activity logging and the backfill script so both agree on
 * how legacy target types are interpreted.
 */

export interface ActivityProjectContext {
  databaseId: string
  collections: {
    tasks: string
    invoices: string
    quotations: string
    expenses: string
    milestones: string
    budgets: string
    timeLogs: string
    teams: string
  }
}

export function relationId(value: unknown): string | null {
  if (typeof value === "string") return value || null
  if (typeof value === "object" && value !== null) {
    const id = (value as { $id?: unknown }).$id
    return typeof id === "string" ? id : null
  }
  return null
}

function projectIdOf(document: unknown): string | null {
  if (typeof document !== "object" || document === null) return null
  const projectId = (document as { projectId?: unknown }).projectId
  return typeof projectId === "string" && projectId ? projectId : null
}

export async function resolveActivityProjectId(
  databases: TablesDB,
  context: ActivityProjectContext,
  targetType: ActivityTargetType,
  targetId?: string | null,
): Promise<string | null> {
  if (!targetId) return null

  const { databaseId, collections } = context

  try {
    switch (targetType) {
      case "project":
        return targetId
      case "task": {
        const task = await databases.getRow(databaseId, collections.tasks, targetId)
        return projectIdOf(task)
      }
      case "invoice": {
        const invoice = await databases.getRow(databaseId, collections.invoices, targetId)
        return projectIdOf(invoice)
      }
      case "quotation": {
        const quotation = await databases.getRow(databaseId, collections.quotations, targetId)
        return projectIdOf(quotation)
      }
      case "expense": {
        const expense = await databases.getRow(databaseId, collections.expenses, targetId)
        return projectIdOf(expense)
      }
      case "milestone": {
        const milestone = await databases.getRow(databaseId, collections.milestones, targetId)
        return relationId(milestone.project)
      }
      case "budget": {
        const budget = await databases.getRow(databaseId, collections.budgets, targetId)
        return relationId(budget.project)
      }
      case "team": {
        const team = await databases.getRow(databaseId, collections.teams, targetId)
        return relationId(team.project)
      }
      case "time_log": {
        try {
          const log = await databases.getRow(databaseId, collections.timeLogs, targetId)
          const taskId = typeof log.taskId === "string" ? log.taskId : null
          if (!taskId) return null
          const task = await databases.getRow(databaseId, collections.tasks, taskId)
          return projectIdOf(task)
        } catch {
          // Older time-log activities stored the task id as the target.
          const task = await databases.getRow(databaseId, collections.tasks, targetId)
          return projectIdOf(task)
        }
      }
      default:
        return null
    }
  } catch {
    return null
  }
}
