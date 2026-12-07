import { z } from "zod"

export const idSchema = z.string().min(1).max(36)
export const uuidSchema = z.string().uuid()
