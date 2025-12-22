import { z } from "zod"

export const clientSchema = z.object({
  name: z.string().min(2, "Client name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  phone: z.string().optional(),
  industry: z.string().min(1, "Industry is required"),
})

export const updateClientSchema = z.object({
  name: z.string().min(2, "Client name must be at least 2 characters").optional(),
  email: z.string().email("Invalid email address").optional(),
  phone: z.string().optional(),
  industry: z.string().min(1, "Industry is required").optional(),
})

export const projectSchema = z.object({
  name: z.string().min(2, "Project name must be at least 2 characters"),
  clientId: z.string().min(1, "Client is required"),
  status: z.enum(["todo", "in-progress", "review", "done"]),
  budget: z.number().min(0, "Budget must be positive"),
  deadline: z.string().min(1, "Deadline is required"),
  services: z.array(z.string()).optional(),
})

export const taskSchema = z.object({
  name: z.string().min(2, "Task name must be at least 2 characters"),
  projectId: z.string().min(1, "Project is required"),
  assigneeId: z.string().optional(),
  status: z.enum(["todo", "in-progress", "review", "done"]),
  priority: z.enum(["low", "medium", "high"]),
  dueDate: z.string().optional(),
})

export type ClientInput = z.infer<typeof clientSchema>
export type UpdateClientInput = z.infer<typeof updateClientSchema>
export type ProjectInput = z.infer<typeof projectSchema>
export type TaskInput = z.infer<typeof taskSchema>
