// Central export for all validation schemas
// Import from '@/lib/validations' for easy access

// Auth validations
export { signupSchema, loginSchema, type SignupInput, type LoginInput } from "./auth"

// Client validations
export {
    clientSchema,
    updateClientSchema,
    type ClientInput,
    type UpdateClientInput,
} from "./client"

// Project validations
export {
    createProjectSchema,
    createTaskSchema as projectTaskSchema,
    createExpenseSchema,
    createQuoteSchema as projectQuoteSchema,
    type CreateProjectInput,
    type CreateTaskInput as ProjectTaskInput,
    type CreateExpenseInput,
    type CreateQuoteInput,
} from "./project"

// Task validations
export {
    taskSchema,
    taskChecklistSchema,
    type TaskFormData,
    type TaskChecklistItem,
} from "./task"

// Expense validations
export { expenseSchema, type ExpenseFormData } from "./expense"

// Quote validations
export {
    quoteSchema,
    quoteServiceSchema,
    type QuoteFormData,
    type QuoteServiceData,
} from "./quote"

// Team validations
export { teamMemberSchema, type TeamMemberFormData } from "./team"

// Invoice validations
export {
    invoiceItemSchema,
    createInvoiceSchema,
    updateInvoiceSchema,
    type InvoiceItemFormData,
    type CreateInvoiceFormData,
    type UpdateInvoiceFormData,
} from "./invoice"

// Utility function to safely parse and validate form data
import { z } from "zod"

export function validateFormData<T extends z.ZodSchema>(
    schema: T,
    formData: FormData
): { success: true; data: z.infer<T> } | { success: false; errors: Record<string, string> } {
    const data: Record<string, unknown> = {}

    formData.forEach((value, key) => {
        if (data[key]) {
            // Handle multiple values (like arrays)
            if (Array.isArray(data[key])) {
                (data[key] as unknown[]).push(value)
            } else {
                data[key] = [data[key], value]
            }
        } else {
            data[key] = value
        }
    })

    const result = schema.safeParse(data)

    if (result.success) {
        return { success: true, data: result.data }
    }

    const errors: Record<string, string> = {}
    result.error.issues.forEach((issue) => {
        const path = issue.path.join(".")
        errors[path] = issue.message
    })

    return { success: false, errors }
}

// Utility function to validate object data
export function validateData<T extends z.ZodSchema>(
    schema: T,
    data: unknown
): { success: true; data: z.infer<T> } | { success: false; errors: Record<string, string> } {
    const result = schema.safeParse(data)

    if (result.success) {
        return { success: true, data: result.data }
    }

    const errors: Record<string, string> = {}
    result.error.issues.forEach((issue) => {
        const path = issue.path.join(".")
        errors[path] = issue.message
    })

    return { success: false, errors }
}
