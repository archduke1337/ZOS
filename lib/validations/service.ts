import { z } from "zod"

// ── Service ─────────────────────────────────────────────────────────────

export const serviceSchema = z.object({
  name: z.string().trim().min(2, "Service name must be at least 2 characters").max(200),
  description: z.string().trim().max(10000).optional(),
  category: z.string().trim().max(100).optional(),
  defaultPrice: z.coerce.number().min(0, "Price must be positive").optional(),
})

export type ServiceInput = z.infer<typeof serviceSchema>

// ── Deliverable ─────────────────────────────────────────────────────────

export const deliverableSchema = z.object({
  serviceId: z.string().trim().min(1, "Service is required").max(36),
  name: z.string().trim().min(2, "Deliverable name must be at least 2 characters").max(200),
  description: z.string().trim().max(1000).optional(),
  estimatedHours: z.coerce.number().min(0).optional(),
})

export type DeliverableInput = z.infer<typeof deliverableSchema>

// ── Case Study ──────────────────────────────────────────────────────────

export const caseStudySchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(200),
  description: z.string().trim().max(10000).optional(),
  projectId: z.string().trim().max(36).optional(),
  industry: z.string().trim().max(100).optional(),
  liveUrl: z.httpUrl("Must be a valid URL").optional().or(z.literal("")),
  featuredImageId: z.string().trim().max(36).optional(),
  status: z.enum(["draft", "published"]).default("draft"),
})

export type CaseStudyInput = z.infer<typeof caseStudySchema>
