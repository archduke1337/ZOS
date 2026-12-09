import { z } from "zod"
import { refId, optionalRefId } from "./id"
import { optionalDateTimeSchema } from "./dates"
import { prioritySchema } from "./fields"

// ── Task ────────────────────────────────────────────────────────────────

export const taskStatusSchema = z.enum(["backlog", "todo", "in_progress", "in_review", "done", "cancelled"])

export const taskSchema = z.object({
  projectId: refId("Project is required"),
  milestoneId: optionalRefId(),
  name: z.string().trim().min(1, "Task name is required").max(200),
  description: z.string().trim().max(10000).optional(),
  assigneeId: optionalRefId(),
  priority: prioritySchema.default("medium"),
  dueDate: optionalDateTimeSchema,
  startDate: optionalDateTimeSchema,
  estimatedHours: z.coerce.number().min(0).optional(),
  sortOrder: z.coerce.number().int().min(0).default(0),
})

export type TaskInput = z.infer<typeof taskSchema>

// ── Task Comment ────────────────────────────────────────────────────────

export const taskCommentSchema = z.object({
  taskId: refId("Task is required"),
  content: z.string().trim().min(1, "Comment cannot be empty").max(10000),
})

export type TaskCommentInput = z.infer<typeof taskCommentSchema>

// ── Task Dependency ──────────────────────────────────────────────────────

export const taskDependencySchema = z.object({
  taskId: refId("Task is required"),
  dependsOnTaskId: refId("Dependency is required"),
  type: z.enum(["blocks", "blocked_by", "related"]).default("blocks"),
}).refine(dependency => dependency.taskId !== dependency.dependsOnTaskId, { message: "A task cannot depend on itself.", path: ["dependsOnTaskId"] })

export type TaskDependencyInput = z.infer<typeof taskDependencySchema>

// ── Time Log ────────────────────────────────────────────────────────────

export const timeLogSchema = z.object({
  taskId: refId("Task is required"),
  hours: z.coerce.number().min(0.01, "Hours must be greater than 0"),
  description: z.string().trim().max(500).optional(),
  logDate: optionalDateTimeSchema,
})

export type TimeLogInput = z.infer<typeof timeLogSchema>
