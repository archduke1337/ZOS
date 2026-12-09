import { z } from "zod"
import { refId, optionalRefId } from "./id"
import { optionalDateTimeSchema } from "./dates"
import { prioritySchema } from "./fields"

// ── Project ─────────────────────────────────────────────────────────────

export const projectSchema = z.object({
  name: z.string().trim().min(2, "Project name must be at least 2 characters").max(200),
  description: z.string().trim().max(10000).optional(),
  internalNotes: z.string().trim().max(10000).optional(),
  clientId: optionalRefId(),
  status: z.enum(["draft", "active", "on_hold", "completed", "cancelled"]).default("draft"),
  priority: prioritySchema.default("medium"),
  startDate: optionalDateTimeSchema,
  expectedEndDate: optionalDateTimeSchema,
})

export type ProjectInput = z.infer<typeof projectSchema>

// ── Milestone ───────────────────────────────────────────────────────────

export const milestoneStatusSchema = z.enum(["pending", "in_progress", "completed"])

export const milestoneSchema = z.object({
  projectId: refId("Project is required"),
  name: z.string().trim().min(2, "Milestone name must be at least 2 characters").max(200),
  description: z.string().trim().max(1000).optional(),
  dueDate: optionalDateTimeSchema,
  sortOrder: z.coerce.number().int().min(0).default(0),
})

export type MilestoneInput = z.infer<typeof milestoneSchema>
