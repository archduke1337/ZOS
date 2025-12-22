import { z } from "zod"

export const quoteServiceSchema = z.object({
  name: z.string().min(1, "Service name is required"),
  description: z.string().optional(),
  price: z.number().min(0, "Price must be greater than or equal to 0"),
  quantity: z.number().min(1, "Quantity must be at least 1"),
})

export const quoteSchema = z.object({
  clientId: z.string().min(1, "Client is required"),
  services: z.array(quoteServiceSchema).min(1, "At least one service is required"),
})

export type QuoteFormData = z.infer<typeof quoteSchema>
export type QuoteServiceData = z.infer<typeof quoteServiceSchema>
