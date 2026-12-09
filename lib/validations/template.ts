import { z } from "zod"

export const templateKindSchema = z.enum(["invoice", "quotation", "contract"])

export const templateSchema = z.object({
  kind: templateKindSchema,
  name: z.string().trim().min(1, "Name is required").max(200),
  description: z.string().trim().max(500).optional(),
  body: z.string().trim().min(1, "Body is required").max(10000),
})

export const templateUpdateSchema = templateSchema.partial()

export type TemplateKindInput = z.infer<typeof templateKindSchema>
export type TemplateInput = z.infer<typeof templateSchema>
export type TemplateUpdateInput = z.infer<typeof templateUpdateSchema>
