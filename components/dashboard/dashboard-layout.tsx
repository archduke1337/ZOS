import { redirect } from "next/navigation"
import { workspaceDestination } from "@/lib/auth/guards"
import { DashboardShell } from "./dashboard-shell"

export async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const destination = await workspaceDestination()
  if (destination !== "/dashboard") redirect(destination)
  return <DashboardShell>{children}</DashboardShell>
}
