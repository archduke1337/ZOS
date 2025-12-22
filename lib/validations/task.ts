import { z } from "zod"

export const taskChecklistSchema = z.object({
  text: z.string().min(1, "Checklist item cannot be empty"),
  done: z.boolean(),
})

export const taskSchema = z.object({
  projectId: z.string().min(1, "Project is required"),
  name: z.string().min(1, "Task name is required"),
  assigneeId: z.string().optional(),
  dueDate: z.string().optional(),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  checklist: z.array(taskChecklistSchema).optional(),
})

export type TaskFormData = z.infer<typeof taskSchema>
export type TaskChecklistItem = z.infer<typeof taskChecklistSchema>
