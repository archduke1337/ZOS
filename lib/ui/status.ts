import type { ComponentProps } from "react"
import type { Badge } from "@/components/ui/badge"
import { relationId } from "@/lib/appwrite/activity-project"
import type { Client } from "@/lib/appwrite/types"

/** Badge variant accepted by the shared Badge component. */
export type StatusVariant = NonNullable<ComponentProps<typeof Badge>["variant"]>

export type StatusMeta = { label: string; variant: StatusVariant }

export const invoiceStatusConfig: Record<string, StatusMeta> = {
  draft: { label: "Draft", variant: "secondary" },
  sent: { label: "Sent", variant: "default" },
  paid: { label: "Paid", variant: "default" },
  partially_paid: { label: "Partially Paid", variant: "outline" },
  overdue: { label: "Overdue", variant: "destructive" },
  cancelled: { label: "Cancelled", variant: "secondary" },
}

export const quotationStatusConfig: Record<string, StatusMeta> = {
  draft: { label: "Draft", variant: "outline" },
  sent: { label: "Sent", variant: "secondary" },
  accepted: { label: "Accepted", variant: "default" },
  rejected: { label: "Rejected", variant: "destructive" },
  expired: { label: "Expired", variant: "destructive" },
}

export const projectStatusConfig: Record<string, StatusMeta> = {
  draft: { label: "Draft", variant: "outline" },
  active: { label: "Active", variant: "default" },
  on_hold: { label: "On Hold", variant: "outline" },
  completed: { label: "Completed", variant: "secondary" },
  cancelled: { label: "Cancelled", variant: "destructive" },
}

export const milestoneStatusConfig: Record<string, StatusMeta> = {
  pending: { label: "Pending", variant: "outline" },
  in_progress: { label: "In Progress", variant: "default" },
  completed: { label: "Completed", variant: "secondary" },
}

export const caseStudyStatusConfig: Record<string, StatusMeta> = {
  draft: { label: "Draft", variant: "outline" },
  published: { label: "Published", variant: "default" },
}

export const taskStatusConfig: Record<string, StatusMeta> = {
  backlog: { label: "Backlog", variant: "outline" },
  todo: { label: "To do", variant: "outline" },
  in_progress: { label: "In progress", variant: "default" },
  in_review: { label: "In review", variant: "secondary" },
  done: { label: "Done", variant: "secondary" },
  cancelled: { label: "Cancelled", variant: "destructive" },
}

export const installmentStatusConfig: Record<string, StatusMeta> = {
  pending: { label: "Pending", variant: "outline" },
  paid: { label: "Paid", variant: "secondary" },
  overdue: { label: "Overdue", variant: "destructive" },
}

export function getStatusMeta(config: Record<string, StatusMeta>, status: string, fallback: string): StatusMeta {
  return config[status] ?? config[fallback]
}

/** Recorded payment methods: one label list shared by the staff picker, portal history and receipts. */
export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  bank_transfer: "Bank Transfer",
  upi: "UPI",
  cash: "Cash",
  cheque: "Cheque",
  card: "Card",
  other: "Other",
}

export const paymentMethodOptions = Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({ value, label }))

export function paymentMethodLabel(method: string | null | undefined): string {
  return (method && PAYMENT_METHOD_LABELS[method]) || "Other"
}

/** "in_progress" → "In Progress" for display when no config label exists. */
export function humanizeStatus(status: string): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

// ── Class-based status colours (outline badges with custom classes) ──────

const NEUTRAL_BADGE_CLASSES = "bg-muted-foreground/10 text-muted-foreground border-muted-foreground/20"
const MUTED_BADGE_CLASSES = "bg-muted-bg text-muted-foreground border-border"

export function projectStatusClasses(status: string): string {
  switch (status) {
    case "active":
      return "bg-primary/10 text-primary border-primary/20"
    case "completed":
    case "on_hold":
    case "cancelled":
      return NEUTRAL_BADGE_CLASSES
    default:
      return MUTED_BADGE_CLASSES
  }
}

export function clientStatusClasses(status: string): string {
  switch (status) {
    case "active":
    case "lead":
      return NEUTRAL_BADGE_CLASSES
    default:
      return MUTED_BADGE_CLASSES
  }
}

/** Resolve a client's display name from a possibly-expanded relation value. */
export function clientNameFor(clients: Pick<Client, "$id" | "name">[], value: unknown): string {
  const clientId = relationId(value)
  if (!clientId) return "No Client"
  return clients.find(client => client.$id === clientId)?.name || "Unknown Client"
}
