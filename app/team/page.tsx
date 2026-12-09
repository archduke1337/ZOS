import { AccessDirectory } from "@/components/team/access-directory"
import { WorkspaceInvitations } from "@/components/organizations/workspace-invitations"
import { listWorkspaceInvites } from "@/lib/workspaces/invite-actions"
import { DashboardLayout } from "@/components/dashboard/dashboard-layout"
import { TeamPage } from "@/components/team/team-page"
import { WorkspaceAccess } from "@/components/team/workspace-access"
import { isWorkspaceAdmin } from "@/lib/auth/guards"
import { getRoles, getClients, getWorkspaceAccessDirectory } from "@/lib/appwrite/data-actions"

async function AccessControls() {
  let admin = false
  try {
    admin = await isWorkspaceAdmin()
  } catch {
    admin = false
  }
  if (!admin) {
    return <p className="mt-6 border-t pt-6 text-sm text-muted-foreground">
      Access management — invitations, roles and client portal links — is administrator-only. Ask a workspace administrator if you need to invite someone.
    </p>
  }
  const [roles, clients, invitations, directory] = await Promise.all([getRoles(), getClients(), listWorkspaceInvites(), getWorkspaceAccessDirectory()])
  const clientOptions = clients.map(client => ({ id: client.$id, name: client.name }))
  return (
    <>
      <AccessDirectory staff={directory.staff} clients={directory.clients} />
      <WorkspaceInvitations
        staffRole={roles.find(role => role.name === "member")?.$id}
        clients={clientOptions}
        invitations={invitations}
      />
      <WorkspaceAccess
        roles={roles.filter(role => role.name === "member" || (directory.canGrantAdmin && role.name === "admin")).map(role => ({ id: role.$id, name: role.name }))}
        clients={clientOptions}
      />
    </>
  )
}

export default function Team() {
  return <DashboardLayout><TeamPage /><AccessControls /></DashboardLayout>
}
