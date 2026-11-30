import { z } from "zod"

// ── Team ────────────────────────────────────────────────────────────────

export const teamSchema = z.object({
  projectId: z.string().min(1, "Project is required"),
  name: z.string().min(2, "Team name must be at least 2 characters"),
  description: z.string().optional(),
})

export type TeamInput = z.infer<typeof teamSchema>

// ── Team Member ─────────────────────────────────────────────────────────

export const teamMemberSchema = z.object({
  teamId: z.string().min(1, "Team is required"),
  userId: z.string().min(1, "User is required"),
  userName: z.string().min(1, "Name is required"),
  userEmail: z.string().email("Invalid email"),
  role: z.enum(["lead", "member", "observer"]).default("member"),
})

export type TeamMemberInput = z.infer<typeof teamMemberSchema>
