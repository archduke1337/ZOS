import { Suspense } from "react"
import { AccessDirectory } from "@/components/team/access-directory"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { WorkspaceInvitations } from "@/components/organizations/workspace-invitations"
import { listWorkspaceInvites } from "@/lib/workspaces/invite-actions"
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
  let roles: Awaited<ReturnType<typeof getRoles>>
  let clients: Awaited<ReturnType<typeof getClients>>
  let invitations: Awaited<ReturnType<typeof listWorkspaceInvites>>
  let directory: Awaited<ReturnType<typeof getWorkspaceAccessDirectory>>
  try {
    ;[roles, clients, invitations, directory] = await Promise.all([getRoles(), getClients(), listWorkspaceInvites(), getWorkspaceAccessDirectory()])
  } catch (error) {
    // A DB/config failure here must not become a server-render error (#441)
    // for the whole Team page; the rest of the page still renders.
    console.error("[team] unable to load access controls", error)
    return <p className="mt-6 border-t pt-6 text-sm text-muted-foreground">
      Access controls couldn&rsquo;t be loaded right now. Refresh the page to try again.
    </p>
  }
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
  return (
    <>
      <TeamPage />
      <Suspense fallback={<div className="mt-6 border-t pt-6"><TableSkeleton rows={3} /></div>}>
        <AccessControls />
      </Suspense>
    </>
  )
}
