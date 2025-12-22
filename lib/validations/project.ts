import { z } from "zod"

export const createProjectSchema = z.object({
  name: z.string().min(2, "Project name must be at least 2 characters"),
  clientId: z.string().min(1, "Client is required"),
  budget: z.number().min(0, "Budget must be positive").or(z.string().transform(Number)),
  deadline: z.string().min(1, "Deadline is required"),
  services: z.array(z.string()).min(1, "At least one service is required"),
})

export const createTaskSchema = z.object({
  projectId: z.string().min(1, "Project is required"),
  name: z.string().min(2, "Task name must be at least 2 characters"),
  assigneeId: z.string().optional(),
  dueDate: z.string().optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  checklistItem: z.array(z.string()).optional(),
})

export const createExpenseSchema = z.object({
  projectId: z.string().min(1, "Project is required"),
  category: z.string().min(1, "Category is required"),
  amount: z.number().min(0, "Amount must be positive").or(z.string().transform(Number)),
  description: z.string().optional(),
})

export const createQuoteSchema = z.object({
  clientId: z.string().min(1, "Client is required"),
  services: z.array(
    z.object({
      name: z.string(),
      price: z.number(),
    }),
  ),
  total: z.number().min(0, "Total must be positive"),
})

export type CreateProjectInput = z.infer<typeof createProjectSchema>
export type CreateTaskInput = z.infer<typeof createTaskSchema>
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>
export type CreateQuoteInput = z.infer<typeof createQuoteSchema>
