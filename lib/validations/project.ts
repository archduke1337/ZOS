import { z } from "zod"
import { optionalDateTimeSchema } from "./dates"

// ── Project ─────────────────────────────────────────────────────────────

export const projectSchema = z.object({
  name: z.string().trim().min(2, "Project name must be at least 2 characters").max(200),
  description: z.string().trim().max(10000).optional(),
  clientId: z.string().trim().max(36).optional(),
  status: z.enum(["draft", "active", "on_hold", "completed", "cancelled"]).default("draft"),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  startDate: optionalDateTimeSchema,
  expectedEndDate: optionalDateTimeSchema,
})

export type ProjectInput = z.infer<typeof projectSchema>

// ── Milestone ───────────────────────────────────────────────────────────

export const milestoneStatusSchema = z.enum(["pending", "in_progress", "completed"])

export const milestoneSchema = z.object({
  projectId: z.string().trim().min(1, "Project is required").max(36),
  name: z.string().trim().min(2, "Milestone name must be at least 2 characters").max(200),
  description: z.string().trim().max(1000).optional(),
  dueDate: optionalDateTimeSchema,
  sortOrder: z.coerce.number().int().min(0).default(0),
})

export type MilestoneInput = z.infer<typeof milestoneSchema>
