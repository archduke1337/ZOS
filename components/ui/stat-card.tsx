import type { ComponentType, ReactNode } from "react"
import { Card, CardContent } from "@/components/ui/card"

/** KPI card used across the staff list pages (icon + value + label). */
export function StatCard({ icon: Icon, label, value, sublabel, iconClassName = "h-5 w-5 text-muted-foreground" }: {
  icon: ComponentType<{ className?: string }>
  label: string
  value: ReactNode
  sublabel?: ReactNode
  iconClassName?: string
}) {
  return (
    <Card className="shadow-sm"><CardContent className="pt-6"><div className="flex items-center gap-3"><Icon className={iconClassName} /><div><p className="text-2xl font-bold tabular-nums">{value}</p><p className="text-sm text-muted-foreground">{label}</p>{sublabel && <p className="text-xs text-muted-foreground">{sublabel}</p>}</div></div></CardContent></Card>
  )
}
