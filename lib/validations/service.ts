import { z } from "zod"
import { refId, optionalRefId } from "./id"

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
  serviceId: refId("Service is required"),
  name: z.string().trim().min(2, "Deliverable name must be at least 2 characters").max(200),
  description: z.string().trim().max(1000).optional(),
  estimatedHours: z.coerce.number().min(0).optional(),
})

export type DeliverableInput = z.infer<typeof deliverableSchema>

// ── Case Study ──────────────────────────────────────────────────────────

export const caseStudySchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(200),
  description: z.string().trim().max(10000).optional(),
  projectId: optionalRefId(),
  industry: z.string().trim().max(100).optional(),
  liveUrl: z.httpUrl("Must be a valid URL").optional().or(z.literal("")),
  featuredImageId: optionalRefId(),
  status: z.enum(["draft", "published"]).default("draft"),
})

export type CaseStudyInput = z.infer<typeof caseStudySchema>
