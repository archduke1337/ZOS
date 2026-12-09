import type { ReactNode } from "react"
import { Card, CardContent } from "@/components/ui/card"

/** Centered "nothing here yet" card shared by list pages. */
export function EmptyState({ message, action, contentClassName = "py-12 text-center text-muted-foreground" }: {
  message: ReactNode
  action?: ReactNode
  contentClassName?: string
}) {
  return (
    <Card><CardContent className={`${contentClassName} space-y-3`}><p>{message}</p>{action}</CardContent></Card>
  )
}
