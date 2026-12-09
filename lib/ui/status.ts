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

export const installmentStatusConfig: Record<string, StatusMeta> = {
  pending: { label: "Pending", variant: "outline" },
  paid: { label: "Paid", variant: "secondary" },
  overdue: { label: "Overdue", variant: "destructive" },
}

export function getStatusMeta(config: Record<string, StatusMeta>, status: string, fallback: string): StatusMeta {
  return config[status] ?? config[fallback]
}

/** "in_progress" → "In Progress" for display when no config label exists. */
export function humanizeStatus(status: string): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

// ── Class-based status colours (outline badges with custom classes) ──────

const NEUTRAL_BADGE_CLASSES = "bg-neutral-500/10 text-neutral-500 border-neutral-500/20"
const MUTED_BADGE_CLASSES = "bg-muted text-muted-foreground border-border"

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
