import { z } from "zod"
import { refId } from "./id"

// ── Client ──────────────────────────────────────────────────────────────

export const clientSchema = z.object({
  name: z.string().trim().min(2, "Client name must be at least 2 characters").max(200),
  industry: z.string().trim().max(100).optional(),
  description: z.string().trim().max(10000).optional(),
  email: z.string().trim().email("Invalid email address").max(254).optional().or(z.literal("")),
  phone: z.string().trim().max(20).optional(),
  website: z.httpUrl("Invalid URL").optional().or(z.literal("")),
  address: z.string().trim().max(500).optional(),
  state: z.string().trim().max(50).optional(),
  gstin: z.string().trim().transform(value => value.toUpperCase()).pipe(
    z.string().max(15).regex(/^[0-9A-Z]{0,15}$/, "GSTIN must be up to 15 letters or digits"),
  ).optional(),
  status: z.enum(["active", "inactive", "lead"]).default("active"),
  leadStage: z.enum(["new", "contacted", "proposal", "negotiation", "won", "lost"]).optional(),
})


// ── Client User ─────────────────────────────────────────────────────────

export const clientUserSchema = z.object({
  clientId: refId("Client is required"),
  userId: refId("User is required"),
  role: z.enum(["owner", "contact", "viewer"]).default("contact"),
})

