import { formatDate } from "@/lib/dates"

/** Created / Last Updated footer grid shared by the view dialogs. */
export function AuditTimestamps({ createdAt, updatedAt }: { createdAt?: string | null; updatedAt?: string | null }) {
  return (
    <div className="grid grid-cols-2 gap-4 text-sm text-muted-foreground border-t pt-4">
      <div>
        <span>Created:</span>
        <p className="font-medium text-foreground">{formatDate(createdAt)}</p>
      </div>
      <div>
        <span>Last Updated:</span>
        <p className="font-medium text-foreground">{formatDate(updatedAt)}</p>
      </div>
    </div>
  )
}
