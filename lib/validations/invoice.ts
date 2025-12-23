import { z } from "zod"

export const invoiceItemSchema = z.object({
    description: z.string().min(1, "Description is required"),
    quantity: z.coerce.number().min(1, "Quantity must be at least 1"),
    rate: z.coerce.number().min(0, "Rate must be positive"),
    amount: z.coerce.number().min(0, "Amount must be positive"),
})

export const createInvoiceSchema = z.object({
    clientId: z.string().min(1, "Client is required"),
    projectId: z.string().min(1, "Project is required"),
    invoiceNumber: z.string().min(1, "Invoice number is required"),
    items: z.array(invoiceItemSchema).min(1, "At least one item is required"),
    subtotal: z.coerce.number().min(0, "Subtotal must be positive"),
    tax: z.coerce.number().min(0, "Tax must be non-negative").default(0),
    total: z.coerce.number().min(0, "Total must be positive"),
    issueDate: z.string().min(1, "Issue date is required"),
    dueDate: z.string().min(1, "Due date is required"),
    notes: z.string().optional(),
    upi: z.string().optional(),
})

export const updateInvoiceSchema = z.object({
    clientId: z.string().min(1, "Client is required").optional(),
    projectId: z.string().min(1, "Project is required").optional(),
    invoiceNumber: z.string().min(1, "Invoice number is required").optional(),
    items: z.array(invoiceItemSchema).optional(),
    subtotal: z.coerce.number().min(0, "Subtotal must be positive").optional(),
    tax: z.coerce.number().min(0, "Tax must be non-negative").optional(),
    total: z.coerce.number().min(0, "Total must be positive").optional(),
    status: z.enum(["draft", "sent", "paid", "overdue"]).optional(),
    issueDate: z.string().optional(),
    dueDate: z.string().optional(),
    paidDate: z.string().optional(),
    paymentMethod: z.string().optional(),
    notes: z.string().optional(),
    upi: z.string().optional(),
    relatedExpenses: z.array(z.string()).optional(),
    relatedQuotes: z.array(z.string()).optional(),
})

export type InvoiceItemFormData = z.infer<typeof invoiceItemSchema>
export type CreateInvoiceFormData = z.infer<typeof createInvoiceSchema>
export type UpdateInvoiceFormData = z.infer<typeof updateInvoiceSchema>
