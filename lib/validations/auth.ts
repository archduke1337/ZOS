import { z } from "zod"

export const nameSchema = z.string().trim().min(2, "Name must be at least 2 characters").max(100, "Name must be at most 100 characters")

export const emailSchema = z.string().trim().toLowerCase().email("Invalid email address").max(254)
export const passwordSchema = z.string().min(10, "Password must be at least 10 characters").max(256)

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(256),
})

export const passwordPairSchema = z.object({
  password: passwordSchema,
  confirmPassword: z.string(),
}).refine(data => data.password === data.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] })

export const signupSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  inviteCode: z.string().trim().max(128).optional(),
})

export type LoginInput = z.infer<typeof loginSchema>
export type SignupInput = z.infer<typeof signupSchema>
