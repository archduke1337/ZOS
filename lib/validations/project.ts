import { z } from "zod"

// ── Project ─────────────────────────────────────────────────────────────

export const projectSchema = z.object({
  name: z.string().min(2, "Project name must be at least 2 characters"),
  description: z.string().optional(),
  clientId: z.string().optional(),
  status: z.enum(["draft", "active", "on_hold", "completed", "cancelled"]).default("draft"),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  startDate: z.string().optional(),
  expectedEndDate: z.string().optional(),
})

export type ProjectInput = z.infer<typeof projectSchema>

// ── Milestone ───────────────────────────────────────────────────────────

export const milestoneStatusSchema = z.enum(["pending", "in_progress", "completed"])

export const milestoneSchema = z.object({
  projectId: z.string().min(1, "Project is required"),
  name: z.string().min(2, "Milestone name must be at least 2 characters"),
  description: z.string().optional(),
  dueDate: z.string().optional(),
  sortOrder: z.coerce.number().int().min(0).default(0),
})

export type MilestoneInput = z.infer<typeof milestoneSchema>
