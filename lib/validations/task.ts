import { z } from "zod"

// ── Task ────────────────────────────────────────────────────────────────

export const taskStatusSchema = z.enum(["backlog", "todo", "in_progress", "in_review", "done", "cancelled"])

export const taskSchema = z.object({
  projectId: z.string().min(1, "Project is required"),
  milestoneId: z.string().optional(),
  name: z.string().min(1, "Task name is required"),
  description: z.string().optional(),
  assigneeId: z.string().optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  dueDate: z.string().optional(),
  startDate: z.string().optional(),
  estimatedHours: z.coerce.number().min(0).optional(),
  sortOrder: z.coerce.number().int().min(0).default(0),
})

export type TaskInput = z.infer<typeof taskSchema>

// ── Task Comment ────────────────────────────────────────────────────────

export const taskCommentSchema = z.object({
  taskId: z.string().min(1, "Task is required"),
  content: z.string().min(1, "Comment cannot be empty"),
})

export type TaskCommentInput = z.infer<typeof taskCommentSchema>

// ── Task Dependency ──────────────────────────────────────────────────────

export const taskDependencySchema = z.object({
  taskId: z.string().min(1, "Task is required").max(36),
  dependsOnTaskId: z.string().min(1, "Dependency is required").max(36),
  type: z.enum(["blocks", "blocked_by", "related"]).default("blocks"),
}).refine(dependency => dependency.taskId !== dependency.dependsOnTaskId, { message: "A task cannot depend on itself.", path: ["dependsOnTaskId"] })

export type TaskDependencyInput = z.infer<typeof taskDependencySchema>

// ── Time Log ────────────────────────────────────────────────────────────

export const timeLogSchema = z.object({
  taskId: z.string().min(1, "Task is required"),
  hours: z.coerce.number().min(0.01, "Hours must be greater than 0"),
  description: z.string().optional(),
  logDate: z.string().optional(),
})

export type TimeLogInput = z.infer<typeof timeLogSchema>
