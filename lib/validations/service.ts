import { z } from "zod"

// ── Service ─────────────────────────────────────────────────────────────

export const serviceSchema = z.object({
  name: z.string().min(2, "Service name must be at least 2 characters"),
  description: z.string().optional(),
  category: z.string().optional(),
  defaultPrice: z.coerce.number().min(0, "Price must be positive").optional(),
})

export type ServiceInput = z.infer<typeof serviceSchema>

// ── Deliverable ─────────────────────────────────────────────────────────

export const deliverableSchema = z.object({
  serviceId: z.string().min(1, "Service is required"),
  name: z.string().min(2, "Deliverable name must be at least 2 characters"),
  description: z.string().optional(),
  estimatedHours: z.coerce.number().min(0).optional(),
})

export type DeliverableInput = z.infer<typeof deliverableSchema>

// ── Case Study ──────────────────────────────────────────────────────────

export const caseStudySchema = z.object({
  title: z.string().min(2, "Title must be at least 2 characters"),
  description: z.string().optional(),
  projectId: z.string().optional(),
  industry: z.string().optional(),
  liveUrl: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  featuredImageId: z.string().optional(),
  status: z.enum(["draft", "published"]).default("draft"),
})

export type CaseStudyInput = z.infer<typeof caseStudySchema>
