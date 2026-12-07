/**
 * Authorization policy, expressed as pure functions.
 *
 * `lib/auth/guards.ts` used to inline these decisions, which left the two that
 * matter — who may act as staff, and who may touch money — impossible to test
 * without an Appwrite project. Keeping them here means the matrix can be
 * asserted directly.
 *
 * Roles are names, not capability sets: `roles.permissions` in the database is
 * descriptive metadata and nothing enforces it.
 */

export const ADMIN_ROLES: ReadonlySet<string> = new Set(["super_admin", "admin"])
export const STAFF_ROLES: ReadonlySet<string> = new Set([...ADMIN_ROLES, "member"])

export function isAdminRole(roleName: string | null | undefined): boolean {
  return typeof roleName === "string" && ADMIN_ROLES.has(roleName)
}

export function isStaffRole(roleName: string | null | undefined): boolean {
  return typeof roleName === "string" && STAFF_ROLES.has(roleName)
}

/**
 * Whether a signed-in account may use the staff application.
 *
 * A portal link normally means "client contact, not staff", so accounts holding
 * both are refused unless they are administrators — that keeps a client contact
 * from reaching agency data through a staff role they were granted earlier.
 */
export function canActAsStaff({ roleName, portalLinked }: { roleName: string | null | undefined; portalLinked: boolean }): boolean {
  if (!isStaffRole(roleName)) return false
  if (portalLinked && !isAdminRole(roleName)) return false
  return true
}

/**
 * Who may create or change invoices, quotations, payments, budgets and
 * installments.
 *
 * Members handle delivery, time logs and expenses, but money documents affect
 * what the agency bills and what the client portal shows, so they are
 * administrator work.
 */
export function canManageFinance(roleName: string | null | undefined): boolean {
  return isAdminRole(roleName)
}
