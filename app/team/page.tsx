import { WorkspaceInvitations } from "@/components/organizations/workspace-invitations"
import { listWorkspaceInvites } from "@/lib/workspaces/invite-actions"
import { DashboardLayout } from "@/components/dashboard/dashboard-layout"
import { TeamPage } from "@/components/team/team-page"
import { WorkspaceAccess } from "@/components/team/workspace-access"
import { isWorkspaceAdmin } from "@/lib/auth/guards"
import { getRoles, getClients } from "@/lib/appwrite/data-actions"

async function AccessControls() {
  if (!(await isWorkspaceAdmin())) return null
  const [roles, clients, invitations] = await Promise.all([getRoles(), getClients(), listWorkspaceInvites()])
  const clientOptions = clients.map(client => ({ id: client.$id, name: client.name }))
  return (
    <>
      <WorkspaceInvitations
        staffRole={roles.find(role => role.name === "member")?.$id}
        clients={clientOptions}
        invitations={invitations}
      />
      <WorkspaceAccess
        roles={roles.filter(role => ["admin", "member"].includes(role.name)).map(role => ({ id: role.$id, name: role.name }))}
        clients={clientOptions}
      />
    </>
  )
}

export default function Team() {
  return <DashboardLayout><TeamPage /><AccessControls /></DashboardLayout>
}
