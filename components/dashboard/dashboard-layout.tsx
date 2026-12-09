import { workspaceResources } from "@/lib/workspaces/current"
import { redirect, notFound } from "next/navigation"
import { workspaceDestination } from "@/lib/auth/guards"
import { AppError } from "@/lib/errors"
import { DashboardShell } from "./dashboard-shell"

export async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const destination = await workspaceDestination()
  if (destination !== "/dashboard") redirect(destination)
  let name = "ZOS"
  try {
    name = (await workspaceResources()).name
  } catch (error) {
    if (error instanceof AppError && error.code === "not_found") notFound()
    // DB/config failure: render the shell with the default name instead of
    // throwing during layout render (#441); data actions surface the rest.
    console.error("[dashboard] unable to resolve workspace name", error)
  }
  return <DashboardShell workspaceName={name}>{children}</DashboardShell>
}
