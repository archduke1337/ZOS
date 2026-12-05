import { z } from "zod"

// ── Client ──────────────────────────────────────────────────────────────

export const clientSchema = z.object({
  name: z.string().min(2, "Client name must be at least 2 characters"),
  industry: z.string().optional(),
  description: z.string().optional(),
  email: z.string().email("Invalid email address").optional().or(z.literal("")),
  phone: z.string().optional(),
  website: z.string().url("Invalid URL").optional().or(z.literal("")),
  address: z.string().optional(),
  status: z.enum(["active", "inactive", "lead"]).default("active"),
})

export type ClientInput = z.infer<typeof clientSchema>

// ── Client User ─────────────────────────────────────────────────────────

export const clientUserSchema = z.object({
  clientId: z.string().min(1, "Client is required"),
  userId: z.string().min(1, "User is required"),
  role: z.enum(["owner", "contact", "viewer"]).default("contact"),
})

export type ClientUserInput = z.infer<typeof clientUserSchema>
