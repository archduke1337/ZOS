import { z } from "zod"

export const teamMemberSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  role: z.string().min(1, "Role is required"),
  email: z.string().email("Invalid email address"),
  hourlyRate: z.coerce.number().min(0, "Hourly rate must be greater than or equal to 0"),
})

export type TeamMemberFormData = z.infer<typeof teamMemberSchema>
