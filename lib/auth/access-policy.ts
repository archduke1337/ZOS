export function canChangeStaffAccess({
  actorId,
  actorRole,
  targetId,
  currentRole,
  nextRole,
}: {
  actorId: string
  actorRole: string
  targetId: string
  currentRole?: string
  nextRole?: string
}) {
  if (actorId === targetId || currentRole === "super_admin") return false
  if (nextRole && nextRole !== "admin" && nextRole !== "member") return false
  if (actorRole === "super_admin") return true
  return actorRole === "admin" && currentRole !== "admin" && nextRole !== "admin"
}
