export const slotsTable = "zos_workspace_slots"
export const organizationsTable = "zos_organizations"

export function validateSlot(slot: string) {
  if (!/^[a-z][a-z0-9-]{0,17}[a-z0-9]$/.test(slot)) throw new Error("Workspace IDs must be 2–19 lowercase letters, numbers or hyphens.")
  return slot
}

export function workspaceDomain(value: string | undefined) {
  if (!value) return undefined
  const domain = value.toLowerCase()
  if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(domain)) {
    throw new Error("ZOS_WORKSPACE_DOMAIN must be a DNS hostname.")
  }
  return domain
}

export function workspaceSlot(host: string, domain: string | undefined) {
  if (!domain) return null
  const base = workspaceDomain(domain)!
  const name = host.toLowerCase()
  if (name === base) return null
  if (!name.endsWith("." + base)) throw new Error("Unknown workspace host")
  return validateSlot(name.slice(0, -(base.length + 1)))
}

export function slotResources(slot: string) {
  const prefix = "zos_" + validateSlot(slot)
  return {
    databaseId: prefix,
    buckets: { avatars: prefix + "_avatars", documents: prefix + "_documents", receipts: prefix + "_receipts" },
  }
}
