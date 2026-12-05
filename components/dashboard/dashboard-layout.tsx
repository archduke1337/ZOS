import { workspaceResources } from "@/lib/workspaces/current"
import { redirect } from "next/navigation"
import { workspaceDestination } from "@/lib/auth/guards"
import { DashboardShell } from "./dashboard-shell"

export async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const destination = await workspaceDestination()
  if (destination !== "/dashboard") redirect(destination)
  const { name } = await workspaceResources()
  return <DashboardShell workspaceName={name}>{children}</DashboardShell>
}
