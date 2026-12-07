import { z } from "zod"

export const nameSchema = z.string().trim().min(2, "Name must be at least 2 characters").max(100, "Name must be at most 100 characters")

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
})

export const emailSchema = z.string().trim().toLowerCase().email("Invalid email address").max(254)
export const passwordSchema = z.string().min(8, "Password must be at least 8 characters").max(256)

export const signupSchema = z.object({
  name: nameSchema,
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  inviteCode: z.string().optional(),
})

export type LoginInput = z.infer<typeof loginSchema>
export type SignupInput = z.infer<typeof signupSchema>
