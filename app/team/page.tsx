import { DashboardLayout } from "@/components/dashboard/dashboard-layout"
import { TeamPage } from "@/components/team/team-page"
import { WorkspaceAccess } from "@/components/team/workspace-access"
import { isWorkspaceAdmin } from "@/lib/auth/guards"
import { getRoles, getClients } from "@/lib/appwrite/data-actions"

async function AccessControls() {
  if (!(await isWorkspaceAdmin())) return null
  const [roles, clients] = await Promise.all([getRoles(), getClients()])
  return <WorkspaceAccess
    roles={roles.filter(role => ["admin", "member"].includes(role.name)).map(role => ({ id: role.$id, name: role.name }))}
    clients={clients.map(client => ({ id: client.$id, name: client.name }))}
  />
}

export default function Team() {
  return <DashboardLayout><TeamPage /><AccessControls /></DashboardLayout>
}
