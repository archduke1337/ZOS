import { z } from "zod"

// ── Client ──────────────────────────────────────────────────────────────

export const clientSchema = z.object({
  name: z.string().trim().min(2, "Client name must be at least 2 characters").max(200),
  industry: z.string().trim().max(100).optional(),
  description: z.string().trim().max(10000).optional(),
  email: z.string().trim().email("Invalid email address").max(254).optional().or(z.literal("")),
  phone: z.string().trim().max(20).optional(),
  website: z.httpUrl("Invalid URL").optional().or(z.literal("")),
  address: z.string().trim().max(500).optional(),
  status: z.enum(["active", "inactive", "lead"]).default("active"),
})

export type ClientInput = z.infer<typeof clientSchema>

// ── Client User ─────────────────────────────────────────────────────────

export const clientUserSchema = z.object({
  clientId: z.string().trim().min(1, "Client is required").max(36),
  userId: z.string().trim().min(1, "User is required").max(36),
  role: z.enum(["owner", "contact", "viewer"]).default("contact"),
})

export type ClientUserInput = z.infer<typeof clientUserSchema>
