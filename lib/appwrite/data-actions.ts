"use server"

import { z } from "zod"
import { canChangeStaffAccess } from "@/lib/auth/access-policy"
import { plainAppwriteData } from "./plain-data"
import { ID, Query } from "node-appwrite"
import { createAdminClient, getLoggedInUser, siteOrigin } from "./server"
import { publicPaymentProviders, readPaymentsConfig } from "@/lib/payments/config"
import { createPaymentLink } from "@/lib/payments/create"
import type { GatewayProviderId } from "@/lib/payments/types"
import { summarizeCollections } from "@/lib/finance/collections"
import { rupeeLabel } from "@/lib/finance/money"
import { buildDashboardOverview } from "@/lib/dashboard/overview"
import { buildReportsOverview, type ReportsRange } from "@/lib/reports/overview"
import { calculateDocumentTotals, lineAmount } from "@/lib/finance/documents"
import { assertQuotationEditable } from "@/lib/finance/quotation-state"
import {
  assertInvoiceTotalsEditable,
  assertPaymentWithinBalance,
  assertStatusTransition,
  assertTotalCoversPayments,
  paidCents as sumPaidCents,
  remainingCents,
  statusAfterPaymentChange,
  toCents,
} from "@/lib/finance/invoice-state"
import { recordAction } from "@/lib/action-events"
import { documentUploadError } from "@/lib/documents/upload"
import { workspaceBucket, workspaceDatabaseId } from "@/lib/workspaces/current"
import { appwriteConfig } from "./config"
import { revalidatePath } from "next/cache"
import type {
  Client,
  ClientUser,
  ClientUserRole,
  Project,
  Role,
  UserRole,
  Milestone,
  Task,
  TaskDependency,
  TaskComment,
  TimeLog,
  Budget,
  BudgetInstallment,
  Expense,
  Quotation,
  QuotationItem,
  Invoice,
  InvoiceItem,
  InvoicePayment,
  Activity,
  Service,
  Deliverable,
  CaseStudy,
  DocumentLink,
  ActivityAction,
  ActivityTargetType,
} from "./types"
import type { Document as AMSDocument } from "./types"
import { createStaffClient, requireAdmin, requireFinanceWrite, requireStaff, requireUser } from "@/lib/auth/guards"
import { AppError, isNotFoundError, toActionError } from "@/lib/errors"
import {
  assertInput,
  assertUpdate,
  budgetSchema,
  caseStudySchema,
  clientSchema,
  clientUserSchema,
  createInvoiceSchema,
  dateTimeSchema,
  deliverableSchema,
  documentLinkSchema,
  expenseSchema,
  installmentSchema,
  installmentUpdateSchema,
  invoiceItemSchema,
  milestoneSchema,
  milestoneStatusSchema,
  optionalDateTimeSchema,
  parseInput,
  paymentSchema,
  projectSchema,
  quotationItemSchema,
  quotationSchema,
  quotationStatusSchema,
  serviceSchema,
  taskCommentSchema,
  taskDependencySchema,
  taskSchema,
  taskStatusSchema,
  idSchema,
  uuidSchema,
  timeLogSchema,
  updateInvoiceSchema,
} from "@/lib/validations"
import { relationId, resolveActivityProjectId } from "./activity-project"

// ============================================================================
// HELPERS
// ============================================================================


const C = appwriteConfig.collections

/** Standard pagination params */
interface ListParams {
  limit?: number
  offset?: number
  queries?: string[]
}

function buildQueries(params?: ListParams): string[] {
  const q: string[] = params?.queries ? [...params.queries] : []
  // Appwrite rejects two clauses of the same type, so never add a second limit.
  if (!q.some((query) => query.includes("limit"))) q.push(Query.limit(params?.limit ?? 100))
  if (params?.offset) q.push(Query.offset(params.offset))
  return q
}

const COLLECTION_PAGE_SIZE = 100

type StaffDatabases = Awaited<ReturnType<typeof createStaffClient>>["databases"]

async function listAllDocuments<T>(
  databases: StaffDatabases,
  collectionId: string,
  queries: string[] = [],
  transactionId?: string,
): Promise<T[]> {
  const documents: T[] = []
  let cursor: string | undefined
  const databaseId = await workspaceDatabaseId()
  do {
    const page = await databases.listRows({
      databaseId,
      tableId: collectionId,
      queries: [...queries, Query.limit(COLLECTION_PAGE_SIZE), ...(cursor ? [Query.cursorAfter(cursor)] : [])],
      transactionId,
      total: false,
    })
    documents.push(...(page.rows as unknown as T[]))
    cursor = page.rows.length === COLLECTION_PAGE_SIZE ? page.rows.at(-1)?.$id : undefined
  } while (cursor)
  return plainAppwriteData(documents)
}

/**
 * The shared shape behind every params-aware list getter: no params reads all
 * pages newest-first; params (or `paginated`) reads one page, defaulting to
 * newest-first when the caller supplied no ordering.
 */
async function listCollection<T>(
  databases: StaffDatabases,
  tableId: string,
  params?: ListParams,
  options: { paginated?: boolean; fallbackOrder?: string; extraQueries?: string[] } = {},
): Promise<T[]> {
  if (!params && !options.paginated) {
    return listAllDocuments<T>(databases, tableId, [Query.orderDesc("$createdAt"), Query.orderDesc("$id")])
  }
  const q = buildQueries({
    ...params,
    queries: [...(params?.queries ?? []), ...(options.extraQueries ?? [])],
  })
  if (!q.some((x) => x.includes("orderDesc") || x.includes("orderAsc"))) {
    q.push(options.fallbackOrder ?? Query.orderDesc("$createdAt"))
  }
  const res = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId, queries: q })
  return plainAppwriteData(res.rows as unknown as T[])
}

/**
 * Normalize failures for an action that has no other error handling, so every
 * mutation honours the `AppError` contract instead of surfacing a masked
 * framework error. Inner `.code` branching is untouched: this wraps the whole
 * action body.
 */
async function mutate<T>(context: string, operation: () => Promise<T>): Promise<T> {
  try {
    return await operation()
  } catch (error) {
    throw toActionError(error, context)
  }
}

async function withTransaction<T>(databases: StaffDatabases, operation: (id: string) => Promise<T>): Promise<T> {
  let transactionId: string | undefined
  try {
    transactionId = (await databases.createTransaction()).$id
    const result = await operation(transactionId)
    await databases.updateTransaction({ transactionId, commit: true })
    return result
  } catch (error) {
    if (transactionId) {
      await databases.updateTransaction({ transactionId, rollback: true }).catch(() => undefined)
    }
    throw toActionError(error)
  }
}

/** Fetch a row that another record is about to reference, or fail as invalid input. */
async function requireExistingRow(
  databases: StaffDatabases,
  tableId: string,
  rowId: string,
  label: string,
  transactionId?: string,
) {
  try {
    return await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId, rowId, transactionId })
  } catch (error) {
    if (isNotFoundError(error)) throw new AppError("invalid", `${label} does not exist.`)
    throw error
  }
}

/**
 * Document numbers are client-suggested and unique-indexed, so a collision
 * (likely with the builders' short random suffixes) must not fail the whole
 * create: keep the suggested number when free, otherwise derive a fresh one.
 */
async function uniqueDocumentNumber(databases: StaffDatabases, tableId: string, field: string, base: string): Promise<string> {
  const databaseId = await workspaceDatabaseId()
  let candidate = base
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await databases.listRows({
      databaseId, tableId, queries: [Query.equal(field, candidate), Query.limit(1)],
    })
    if (existing.rows.length === 0) return candidate
    const suffix = Date.now().toString(36).slice(-4).toUpperCase()
    candidate = `${base.slice(0, 44)}-${suffix}`
  }
  throw new AppError("conflict", "That document number is already in use. Change it and try again.")
}

async function budgetInstallmentCents(databases: StaffDatabases, budgetId: string, transactionId?: string, excludeId?: string) {
  const installments = await listAllDocuments<BudgetInstallment>(databases, C.budgetInstallments, [
    Query.equal("budget", budgetId), Query.orderAsc("$id"),
  ], transactionId)
  return installments
    .filter(installment => installment.$id !== excludeId)
    .reduce((sum, installment) => sum + toCents(installment.amount), 0)
}

async function assertWithinBudget(databases: StaffDatabases, budgetId: string, cents: number, transactionId?: string) {
  const budget = await requireExistingRow(databases, C.budgets, budgetId, "Budget", transactionId)
  if (cents > toCents(Number(budget.totalAmount))) {
    throw new AppError("invalid", "Installments cannot exceed the budget total.")
  }
  return budget
}

/** Stage a write to the budget row so competing installment changes conflict. */
async function stageBudget(databases: StaffDatabases, budget: { $id: string; totalAmount?: unknown }, transactionId: string) {
  await databases.updateRow({
    databaseId: await workspaceDatabaseId(), tableId: C.budgets, rowId: budget.$id,
    data: { totalAmount: Number(budget.totalAmount) }, permissions: undefined, transactionId,
  })
}

// ============================================================================
// ACTIVITY LOGGING
// ============================================================================

async function logActivity(
  action: ActivityAction,
  target: string,
  targetType: ActivityTargetType,
  details: string,
  targetId?: string,
  projectId?: string | null,
) {
  try {
    const user = await getLoggedInUser()
    if (!user) return

    const { databases } = await createAdminClient()
    const resolvedProjectId =
      projectId ??
      (await resolveActivityProjectId(
        databases,
        { databaseId: await workspaceDatabaseId(), collections: C },
        targetType,
        targetId,
      ))

    const basePayload = {
      userId: user.$id,
      userName: user.name,
      action,
      target,
      targetType,
      targetId: targetId ?? null,
      details,
    }

    if (!resolvedProjectId) {
      await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.activities, rowId: ID.unique(), data: basePayload })
      revalidatePath("/activity")
      return
    }

    try {
      await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.activities, rowId: ID.unique(), data: {
        ...basePayload,
        projectId: resolvedProjectId,
      } })
    } catch (error) {
      // Tolerate databases created before the `projectId` attribute existed so
      // activity logging does not go dark until the schema migration is run.
      const message = error instanceof Error ? error.message : ""
      if (!/unknown attribute/i.test(message)) throw error
      await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.activities, rowId: ID.unique(), data: basePayload })
    }
    revalidatePath("/activity")
  } catch {
    // Never fail the parent operation
  }
}

export async function getActivities(params?: ListParams): Promise<Activity[]> {
  try {
    const { databases } = await createStaffClient()
    return await listCollection<Activity>(databases, C.activities, params, { paginated: true })
  } catch (error) {
    throw toActionError(error)
  }
}

// ============================================================================
// ROLES & USER ROLES
// ============================================================================

export async function getRoles(): Promise<Role[]> {
  try {
    const { databases } = await createStaffClient()
    const res = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId: C.roles, queries: [Query.orderAsc("name")] })
    return plainAppwriteData(res.rows as unknown as Role[])
  } catch (error) {
    throw toActionError(error)
  }
}

const accessIdSchema = idSchema
const accountIdentifierSchema = z.string().trim().min(1).max(254)

/** Accept an account ID or an email address wherever access is granted by hand. */
async function resolveAccountUserId(users: Awaited<ReturnType<typeof createStaffClient>>["users"], identifier: string): Promise<string> {
  const value = identifier.trim()
  if (!value.includes("@")) return value
  const result = await users.list({ queries: [Query.equal("email", value.toLowerCase()), Query.limit(1)] })
  const found = result.users[0]
  if (!found) throw new AppError("not_found", "No account with that email exists yet. Ask them to create an account first, then grant access.")
  return found.$id
}

async function accessRoleName(databases: StaffDatabases, databaseId: string, relation: unknown, transactionId?: string) {
  if (typeof relation === "object" && relation !== null && "name" in relation && typeof relation.name === "string") {
    return relation.name
  }
  const roleId = relationId(relation)
  if (!roleId) return undefined
  const role = await databases.getRow({ databaseId, tableId: C.roles, rowId: roleId, transactionId })
  return typeof role.name === "string" ? role.name : undefined
}

/**
 * Whether this workspace has anyone who can administer it.
 *
 * Used by the access screen to explain a fresh deployment instead of telling
 * the user to contact an administrator who does not exist. Returns `true` on
 * failure so an unclaimed workspace is never advertised by accident.
 */
export async function workspaceHasAdministrator(): Promise<boolean> {
  try {
    await requireUser()
    const { databases } = await createAdminClient()
    const databaseId = await workspaceDatabaseId()
    const roles = await databases.listRows({ databaseId, tableId: C.roles, queries: [
      Query.equal("name", ["super_admin", "admin"]),
    ] })
    if (roles.rows.length === 0) return false
    const links = await databases.listRows({ databaseId, tableId: C.userRoles, queries: [
      Query.equal("role", roles.rows.map(role => role.$id)),
      Query.limit(1),
    ] })
    return links.rows.length > 0
  } catch {
    return true
  }
}

export async function assignUserRole(userId: string, roleId: string) {
  const { user, roleName } = await requireAdmin()
  assertInput(accountIdentifierSchema, userId)
  assertInput(accessIdSchema, roleId)
  return mutate("assign user role", async () => {
  const { databases, users } = await createStaffClient()
  const targetUserId = await resolveAccountUserId(users, userId)
  const databaseId = await workspaceDatabaseId()
  await users.get({ userId: targetUserId })
  const nextRole = await accessRoleName(databases, databaseId, roleId)
  if (!nextRole) throw new AppError("invalid", "Choose a valid staff role.")

  await withTransaction(databases, async transactionId => {
    const existing = await databases.listRows({ databaseId, tableId: C.userRoles, transactionId, queries: [
      Query.equal("userId", targetUserId), Query.limit(1),
    ] })
    const link = existing.rows[0]
    const currentRole = link ? await accessRoleName(databases, databaseId, link.role, transactionId) : undefined
    if ((link && !currentRole) || !canChangeStaffAccess({ actorId: user.$id, actorRole: roleName, targetId: targetUserId, currentRole, nextRole })) {
      throw new AppError("forbidden")
    }
    if (link) {
      await databases.updateRow({ databaseId, tableId: C.userRoles, rowId: link.$id, data: { role: roleId }, transactionId })
    } else {
      await databases.createRow({ databaseId, tableId: C.userRoles, rowId: targetUserId, data: { userId: targetUserId, role: roleId }, transactionId })
    }
  })

  await logActivity("updated", targetUserId, "role", "Role assigned")
  revalidatePath("/team")
  })
}

export async function revokeWorkspaceStaff(id: string) {
  return mutate("revoke staff access", () => revokeWorkspaceStaffImpl(id))
}

async function revokeWorkspaceStaffImpl(id: string) {
  const { user, roleName } = await requireAdmin()
  assertInput(accessIdSchema, id)
  const { databases, users } = await createStaffClient()
  const databaseId = await workspaceDatabaseId()

  const targetId = await withTransaction(databases, async transactionId => {
    const link = await databases.getRow({ databaseId, tableId: C.userRoles, rowId: id, transactionId })
    const currentRole = await accessRoleName(databases, databaseId, link.role, transactionId)
    if (!currentRole || !canChangeStaffAccess({ actorId: user.$id, actorRole: roleName, targetId: link.userId, currentRole })) {
      throw new AppError("forbidden")
    }
    await databases.deleteRow({ databaseId, tableId: C.userRoles, rowId: id, transactionId })
    return String(link.userId)
  })

  await logActivity("deleted", targetId, "role", "Staff access removed")
  await users.deleteSessions(targetId).catch(() => undefined)
  revalidatePath("/team")
}

/**
 * Everyone who can sign in to this workspace, with their role.
 *
 * Task assignment used to read `team_members`, which nothing in the UI creates,
 * so a newly invited staff member never appeared in the assignee picker. Staff
 * access is what actually exists, so that is what the pickers read.
 */
type StaffUsers = Awaited<ReturnType<typeof createStaffClient>>["users"]

/** Batch-fetch Appwrite accounts by id (8 at a time); deleted accounts are skipped. */
async function fetchAccountsById(users: StaffUsers, ids: string[], context: string) {
  const byId = new Map<string, { name: string; email: string }>()
  const uniqueIds = [...new Set(ids)]
  for (let offset = 0; offset < uniqueIds.length; offset += 8) {
    await Promise.all(uniqueIds.slice(offset, offset + 8).map(async userId => {
      try {
        const account = await users.get({ userId })
        byId.set(userId, { name: account.name, email: account.email })
      } catch (error) {
        if (!isNotFoundError(error)) throw toActionError(error, context)
      }
    }))
  }
  return byId
}

/** Payments read that degrades instead of failing aggregate screens. */
async function fetchPaymentsAttempt(databases: StaffDatabases) {
  try {
    const payments = await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [Query.orderAsc("$id")])
    return { available: true as const, payments }
  } catch {
    return { available: false as const, payments: [] as InvoicePayment[] }
  }
}

export async function getWorkspaceStaff(): Promise<{ userId: string; name: string; email: string; role: string }[]> {
  try {
    const { databases, users } = await createStaffClient()
    const [links, roles] = await Promise.all([
      listAllDocuments<UserRole>(databases, C.userRoles, [Query.orderAsc("$id")]),
      getRoles(),
    ])
    const roleNames = new Map(roles.map(role => [role.$id, role.name]))
    const accounts = await fetchAccountsById(users, links.map(link => link.userId), "workspace staff")
    const rows = links.flatMap(link => {
      const account = accounts.get(link.userId)
      if (!account) return []
      return [{
        userId: link.userId,
        name: account.name || account.email,
        email: account.email,
        role: roleNames.get(relationId(link.role) ?? "") ?? "member",
      }]
    })
    return rows.sort((a, b) => a.name.localeCompare(b.name))
  } catch (error) {
    throw toActionError(error, "workspace staff")
  }
}

export async function getWorkspaceAccessDirectory() {
  const { user, roleName } = await requireAdmin()
  const { databases, users } = await createStaffClient()
  const [staff, links, roles, clients] = await Promise.all([
    listAllDocuments<UserRole>(databases, C.userRoles, [Query.orderAsc("$id")]),
    listAllDocuments<ClientUser>(databases, C.clientUsers, [Query.orderAsc("$id")]),
    getRoles(),
    getClients(),
  ])
  const usersById = await fetchAccountsById(users, [...staff, ...links].map(link => link.userId), "workspace account")

  const rolesById = new Map(roles.map(role => [role.$id, role.name]))
  const clientsById = new Map(clients.map(client => [client.$id, client.name]))
  return {
    canGrantAdmin: roleName === "super_admin",
    staff: staff.map(link => {
      const relation: unknown = link.role
      const role = typeof relation === "object" && relation !== null && "name" in relation && typeof relation.name === "string"
        ? relation.name
        : rolesById.get(relationId(relation) ?? "") ?? "Unknown role"
      return {
        id: link.$id,
        userId: link.userId,
        account: usersById.get(link.userId) ?? null,
        access: role,
        canRemove: role !== "Unknown role" && canChangeStaffAccess({ actorId: user.$id, actorRole: roleName, targetId: link.userId, currentRole: role }),
      }
    }),
    clients: links.map(link => ({
      id: link.$id,
      userId: link.userId,
      account: usersById.get(link.userId) ?? null,
      access: clientsById.get(relationId(link.client) ?? "") ?? "Client unavailable",
      canRemove: link.userId !== user.$id,
    })),
  }
}


// ============================================================================
// CLIENTS
// ============================================================================

export async function getClients(params?: ListParams & { search?: string; sortBy?: "name" | "status"; sortOrder?: "asc" | "desc" }): Promise<Client[]> {
  try {
    const { databases } = await createStaffClient()
    const extraQueries: string[] = []
    if (params) {
      const term = params.search?.trim()
      if (term) {
        extraQueries.push(Query.or([
          Query.contains("name", term),
          Query.contains("industry", term),
          Query.contains("email", term),
        ]))
      }
      const sortField = params.sortBy === "status" ? "status" : "name"
      extraQueries.push(params.sortOrder === "desc" ? Query.orderDesc(sortField) : Query.orderAsc(sortField))
      extraQueries.push(Query.orderAsc("$id"))
    }
    return await listCollection<Client>(databases, C.clients, params, { extraQueries })
  } catch (error) {
    throw toActionError(error)
  }
}

/** Status counts for the clients screen, without transferring every row. */
export async function getClientStats(): Promise<{ total: number; active: number; leads: number }> {
  try {
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const count = async (queries: string[]) => {
      const res = await databases.listRows({ databaseId, tableId: C.clients, queries: [...queries, Query.limit(1)] })
      return res.total
    }
    const [total, active, leads] = await Promise.all([
      count([]),
      count([Query.equal("status", "active")]),
      count([Query.equal("status", "lead")]),
    ])
    return { total, active, leads }
  } catch (error) {
    throw toActionError(error, "client stats")
  }
}


export async function createClient(data: {
  name: string
  industry?: string
  description?: string
  email?: string
  phone?: string
  website?: string
  address?: string
  status?: string
}) {
  return mutate("create client", async () => {
  const user = await requireStaff()
  const parsed = assertInput(clientSchema, data)
  const { databases } = await createStaffClient()

  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.clients, rowId: ID.unique(), data: {
    name: parsed.name,
    industry: parsed.industry || null,
    description: parsed.description || null,
    email: parsed.email || null,
    phone: parsed.phone || null,
    website: parsed.website || null,
    address: parsed.address || null,
    status: parsed.status,
    createdBy: user.$id,
  } })

  await logActivity("created", parsed.name, "client", "New client added", doc.$id)
  revalidatePath("/clients")
  revalidatePath("/dashboard")
  return plainAppwriteData(doc as unknown as Client)
  })
}

export async function updateClient(id: string, data: Record<string, unknown>) {
  return mutate("update client", async () => {
    await requireStaff()
    assertInput(idSchema, id)
    const update = assertUpdate(clientSchema, data)
    const { databases } = await createStaffClient()
    const doc = await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.clients, rowId: id, data: update })
    await logActivity("updated", doc.name, "client", "Client updated", id)
    revalidatePath("/clients")
    revalidatePath("/dashboard")
    return plainAppwriteData(doc as unknown as Client)
  })
}

export async function deleteClient(id: string) {
  return mutate("delete client", async () => {
    await requireAdmin()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const client = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.clients, rowId: id })
    await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.clients, rowId: id })
    await logActivity("deleted", client.name, "client", "Client removed", id)
    revalidatePath("/clients")
    revalidatePath("/dashboard")
  })
}

// ── Client Users ────────────────────────────────────────────────────────


export async function addClientUser(clientId: string, userId: string, role: string = "contact") {
  return mutate("add client user", async () => {
    await requireAdmin()
    assertInput(accountIdentifierSchema, userId)
    const { databases, users } = await createStaffClient()
    const targetUserId = await resolveAccountUserId(users, userId)
    assertInput(clientUserSchema, { clientId, userId: targetUserId, role })
    await requireExistingRow(databases, C.clients, clientId, "Client")
    await users.get({ userId: targetUserId })
    const existing = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId: C.clientUsers, queries: [Query.equal("userId", targetUserId), Query.limit(1)] })
    if (existing.rows.length) throw new AppError("conflict", "This account already has a client link.")
    const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.clientUsers, rowId: targetUserId, data: {
      userId: targetUserId,
      role,
      client: clientId,
    } })
    revalidatePath("/clients")
    revalidatePath("/team")
    return plainAppwriteData(doc)
  })
}

export async function removeClientUser(id: string) {
  return mutate("remove client user", () => removeClientUserImpl(id))
}

async function removeClientUserImpl(id: string) {
  const { user } = await requireAdmin()
  assertInput(accessIdSchema, id)
  const { databases, users } = await createStaffClient()
  const databaseId = await workspaceDatabaseId()
  const link = await databases.getRow({ databaseId, tableId: C.clientUsers, rowId: id })
  if (String(link.userId) === user.$id) throw new AppError("forbidden", "You can't remove your own portal access.")
  await databases.deleteRow({ databaseId, tableId: C.clientUsers, rowId: id })
  await logActivity("deleted", String(link.userId), "role", "Client portal access removed")
  await users.deleteSessions(String(link.userId)).catch(() => undefined)
  revalidatePath("/clients")
  revalidatePath("/team")
}

// ============================================================================
// PROJECTS
// ============================================================================

function normalizeProject(row: Project): Project {
  const { client, milestones, budgets, ...project } = row
  const ids = (links?: string[]) => links?.map(relationId).filter((value): value is string => value !== null)
  return { ...project, client: relationId(client), milestones: ids(milestones), budgets: ids(budgets) }
}

export async function getProjects(params?: ListParams): Promise<Project[]> {
  try {
    const { databases } = await createStaffClient()
    const rows = await listCollection<Project>(databases, C.projects, params)
    return rows.map(normalizeProject)
  } catch (error) {
    throw toActionError(error)
  }
}


export async function createProject(data: {
  name: string
  description?: string
  clientId?: string
  status?: string
  priority?: string
  startDate?: string
  expectedEndDate?: string
}) {
  return mutate("create project", async () => {
  const user = await requireStaff()
  const parsed = assertInput(projectSchema, data)
  const { databases } = await createStaffClient()
  if (parsed.clientId) await requireExistingRow(databases, C.clients, parsed.clientId, "Client")

  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.projects, rowId: ID.unique(), data: {
    name: parsed.name,
    description: parsed.description || null,
    client: parsed.clientId || null,
    status: parsed.status,
    priority: parsed.priority,
    startDate: parsed.startDate || null,
    expectedEndDate: parsed.expectedEndDate || null,
    actualEndDate: null,
    createdBy: user.$id,
  } })

  await logActivity("created", parsed.name, "project", "New project created", doc.$id)
  revalidatePath("/projects")
  revalidatePath("/dashboard")
  return normalizeProject(doc as unknown as Project)
  })
}

export async function updateProject(id: string, data: Record<string, unknown>) {
  return mutate("update project", async () => {
    await requireStaff()
    assertInput(idSchema, id)
    const update = assertUpdate(projectSchema.extend({ actualEndDate: optionalDateTimeSchema }), data)
    const { databases } = await createStaffClient()
    // The `client` attribute is a relationship; callers pass the friendlier `clientId`.
    const { clientId, ...rest } = update
    if (typeof clientId === "string" && clientId) await requireExistingRow(databases, C.clients, clientId, "Client")
    const payload = clientId === undefined ? rest : { ...rest, client: clientId || null }
    const doc = await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.projects, rowId: id, data: payload })
    await logActivity("updated", doc.name, "project", update.status ? `Status → ${update.status}` : "Project updated", id)
    revalidatePath("/projects")
    revalidatePath("/dashboard")
    return normalizeProject(doc as unknown as Project)
  })
}

export async function deleteProject(id: string) {
  return mutate("delete project", async () => {
    await requireAdmin()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const project = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.projects, rowId: id })
    await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.projects, rowId: id })
    await logActivity("deleted", project.name, "project", "Project removed", id, id)
    revalidatePath("/projects")
    revalidatePath("/dashboard")
  })
}

// ============================================================================
// MILESTONES
// ============================================================================

export async function getMilestones(projectId: string): Promise<Milestone[]> {
  try {
    assertInput(idSchema, projectId)
    const { databases } = await createStaffClient()
    return await listAllDocuments<Milestone>(databases, C.milestones, [
      Query.equal("project", projectId),
      Query.orderAsc("sortOrder"),
      Query.orderAsc("$id"),
    ])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function createMilestone(data: {
  projectId: string
  name: string
  description?: string
  dueDate?: string
  sortOrder?: number
}) {
  return mutate("create milestone", async () => {
  await requireStaff()
  const parsed = assertInput(milestoneSchema, data)
  const { databases } = await createStaffClient()
  await requireExistingRow(databases, C.projects, parsed.projectId, "Project")

  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.milestones, rowId: ID.unique(), data: {
    project: parsed.projectId,
    name: parsed.name,
    description: parsed.description || null,
    status: "pending",
    dueDate: parsed.dueDate || null,
    sortOrder: parsed.sortOrder ?? 0,
  } })

  await logActivity("created", parsed.name, "milestone", "Milestone added", doc.$id)
  revalidatePath("/projects")
  return plainAppwriteData(doc as unknown as Milestone)
  })
}

export async function updateMilestone(id: string, data: Record<string, unknown>) {
  return mutate("update milestone", async () => {
    await requireStaff()
    assertInput(idSchema, id)
    const update = assertUpdate(milestoneSchema.extend({ status: milestoneStatusSchema }), data)
    const { databases } = await createStaffClient()
    const { projectId, ...fields } = update
    if (typeof projectId === "string" && projectId) await requireExistingRow(databases, C.projects, projectId, "Project")
    const payload = projectId === undefined ? fields : { ...fields, project: projectId || null }
    const doc = await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.milestones, rowId: id, data: payload })
    await logActivity("updated", doc.name, "milestone", update.status ? `Status → ${update.status}` : "Milestone updated", id)
    revalidatePath("/projects")
    return plainAppwriteData(doc as unknown as Milestone)
  })
}

export async function deleteMilestone(id: string) {
  return mutate("delete milestone", async () => {
    await requireAdmin()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const ms = await databases.getRow({ databaseId, tableId: C.milestones, rowId: id })
    await withTransaction(databases, async transactionId => {
      const linkedTasks = await listAllDocuments<Task>(databases, C.tasks, [Query.equal("milestoneId", id), Query.orderAsc("$id")], transactionId)
      for (const task of linkedTasks) {
        await databases.updateRow({ databaseId, tableId: C.tasks, rowId: task.$id, data: { milestoneId: null }, permissions: undefined, transactionId })
      }
      await databases.deleteRow({ databaseId, tableId: C.milestones, rowId: id, transactionId })
    })
    await logActivity("deleted", ms.name, "milestone", "Milestone removed", id, relationId(ms.project))
    revalidatePath("/projects")
  })
}

// ============================================================================
// TASKS
// ============================================================================

export async function getTasks(params?: ListParams): Promise<Task[]> {
  try {
    const { databases } = await createStaffClient()
    return await listCollection<Task>(databases, C.tasks, params)
  } catch (error) {
    throw toActionError(error)
  }
}

export async function getTasksByProject(projectId: string): Promise<Task[]> {
  try {
    assertInput(idSchema, projectId)
    const { databases } = await createStaffClient()
    return await listAllDocuments<Task>(databases, C.tasks, [
      Query.equal("projectId", projectId),
      Query.orderAsc("sortOrder"),
      Query.orderAsc("$id"),
    ])
  } catch (error) {
    throw toActionError(error)
  }
}


export async function createTask(data: {
  projectId: string
  milestoneId?: string
  name: string
  description?: string
  assigneeId?: string
  priority?: string
  dueDate?: string
  startDate?: string
  estimatedHours?: number
  sortOrder?: number
}) {
  return mutate("create task", async () => {
  await requireStaff()
  const parsed = assertInput(taskSchema, data)
  const { databases } = await createStaffClient()
  await requireExistingRow(databases, C.projects, parsed.projectId, "Project")
  if (parsed.milestoneId) {
    const milestone = await requireExistingRow(databases, C.milestones, parsed.milestoneId, "Milestone")
    if (relationId(milestone.project) !== parsed.projectId) throw new AppError("invalid", "Milestone does not belong to this project.")
  }

  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.tasks, rowId: ID.unique(), data: {
    projectId: parsed.projectId,
    milestoneId: parsed.milestoneId || null,
    name: parsed.name,
    description: parsed.description || null,
    assigneeId: parsed.assigneeId || null,
    status: "todo",
    priority: parsed.priority,
    dueDate: parsed.dueDate || null,
    startDate: parsed.startDate || null,
    estimatedHours: parsed.estimatedHours ?? null,
    sortOrder: parsed.sortOrder ?? 0,
  } })

  await logActivity("created", data.name, "task", "New task added", doc.$id)
  revalidatePath("/tasks")
  revalidatePath("/projects")
  return plainAppwriteData(doc as unknown as Task)
  })
}

export async function updateTask(id: string, data: Record<string, unknown>) {
  return mutate("update task", async () => {
    await requireStaff()
    assertInput(idSchema, id)
    const update = assertUpdate(taskSchema.extend({ status: taskStatusSchema }), data)
    const { databases } = await createStaffClient()
    if (update.projectId === null) throw new AppError("invalid", "Project is required.")
    if (update.projectId !== undefined || update.milestoneId !== undefined) {
      const current = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.tasks, rowId: id }) as unknown as Task
      const projectId = typeof update.projectId === "string" && update.projectId ? update.projectId : current.projectId
      if (typeof update.projectId === "string" && update.projectId) {
        await requireExistingRow(databases, C.projects, update.projectId, "Project")
      }
      const milestoneId = update.milestoneId !== undefined ? update.milestoneId : current.milestoneId
      if (typeof milestoneId === "string" && milestoneId) {
        const milestone = await requireExistingRow(databases, C.milestones, milestoneId, "Milestone")
        if (relationId(milestone.project) !== projectId) throw new AppError("invalid", "Milestone does not belong to this project.")
      }
    }
    const doc = await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.tasks, rowId: id, data: update })

    const detail = update.status ? `Status → ${update.status}` : update.assigneeId ? "Task reassigned" : "Task updated"
    await logActivity("updated", doc.name, "task", detail, id)
    revalidatePath("/tasks")
    revalidatePath("/team")
    revalidatePath("/projects")
    return plainAppwriteData(doc as unknown as Task)
  })
}

export async function deleteTask(id: string) {
  return mutate("delete task", async () => {
    await requireAdmin()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const task = await databases.getRow({ databaseId, tableId: C.tasks, rowId: id })
    await withTransaction(databases, async transactionId => {
      // Dependency links die with the task (either direction); comments and
      // time logs are kept, as the delete confirmation tells the user.
      for (const field of ["taskId", "dependsOnTaskId"] as const) {
        const dependencies = await listAllDocuments<TaskDependency>(databases, C.taskDependencies, [
          Query.equal(field, id), Query.orderAsc("$id"),
        ], transactionId)
        for (const dependency of dependencies) {
          await databases.deleteRow({ databaseId, tableId: C.taskDependencies, rowId: dependency.$id, transactionId })
        }
      }
      await databases.deleteRow({ databaseId, tableId: C.tasks, rowId: id, transactionId })
    })
    await logActivity("deleted", task.name, "task", "Task removed", id, task.projectId)
    revalidatePath("/tasks")
    revalidatePath("/projects")
  })
}

// ── Task Dependencies ────────────────────────────────────────────────────

export async function getTaskDependencies(taskId: string): Promise<TaskDependency[]> {
  try {
    assertInput(idSchema, taskId)
    const { databases } = await createStaffClient()
    return await listAllDocuments<TaskDependency>(databases, C.taskDependencies, [
      Query.equal("taskId", taskId),
      Query.orderAsc("$id"),
    ])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function addTaskDependency(data: {
  taskId: string
  dependsOnTaskId: string
  type?: string
}) {
  try {
    await requireStaff()
    const parsed = parseInput(taskDependencySchema, data)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const [task, dependsOnTask, duplicates] = await Promise.all([
      databases.getRow({ databaseId, tableId: C.tasks, rowId: parsed.taskId }),
      databases.getRow({ databaseId, tableId: C.tasks, rowId: parsed.dependsOnTaskId }),
      listAllDocuments<{ $id: string; taskId: string; dependsOnTaskId: string; type: string }>(databases, C.taskDependencies, [
        Query.equal("taskId", parsed.taskId), Query.equal("dependsOnTaskId", parsed.dependsOnTaskId), Query.orderAsc("$id"),
      ]),
    ])
    if (task.projectId !== dependsOnTask.projectId) throw new AppError("invalid", "Dependencies must belong to the same project.")
    if (duplicates.some(dependency => dependency.type === parsed.type)) throw new AppError("conflict", "This dependency already exists.")
    const doc = await databases.createRow({ databaseId, tableId: C.taskDependencies, rowId: ID.unique(), data: {
      taskId: parsed.taskId,
      dependsOnTaskId: parsed.dependsOnTaskId,
      type: parsed.type,
    } })
    revalidatePath("/tasks")
    return plainAppwriteData(doc)
  } catch (e) {
    throw toActionError(e, "add task dependency")
  }
}

export async function removeTaskDependency(id: string) {
  return mutate("remove task dependency", async () => {
    await requireStaff()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.taskDependencies, rowId: id })
    revalidatePath("/tasks")
  })
}

// ── Task Comments ────────────────────────────────────────────────────────

export async function getTaskComments(taskId: string): Promise<TaskComment[]> {
  try {
    assertInput(idSchema, taskId)
    const { databases } = await createStaffClient()
    return await listAllDocuments<TaskComment>(databases, C.taskComments, [
      Query.equal("taskId", taskId),
      Query.orderAsc("$createdAt"),
      Query.orderAsc("$id"),
    ])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function addTaskComment(taskId: string, content: string) {
  return mutate("add task comment", async () => {
  const user = await requireStaff()
  assertInput(idSchema, taskId)
  assertInput(taskCommentSchema, { taskId, content })
  const { databases } = await createStaffClient()
  await requireExistingRow(databases, C.tasks, taskId, "Task")

  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.taskComments, rowId: ID.unique(), data: {
    taskId,
    userId: user.$id,
    userName: user.name,
    content,
  } })

  await logActivity("commented", content.substring(0, 50), "task", "Comment added", taskId)
  revalidatePath("/tasks")
  return plainAppwriteData(doc as unknown as TaskComment)
  })
}

export async function deleteTaskComment(id: string) {
  return mutate("delete task comment", async () => {
    await requireStaff()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.taskComments, rowId: id })
    revalidatePath("/tasks")
  })
}

// ── Time Logs ────────────────────────────────────────────────────────────

export async function getTimeLogs(params?: ListParams & { taskId?: string; userId?: string }): Promise<TimeLog[]> {
  try {
    const { databases } = await createStaffClient()
    const extraQueries: string[] = []
    if (params?.taskId) extraQueries.push(Query.equal("taskId", params.taskId))
    if (params?.userId) extraQueries.push(Query.equal("userId", params.userId))
    return await listCollection<TimeLog>(databases, C.timeLogs, params, {
      paginated: true,
      fallbackOrder: Query.orderDesc("logDate"),
      extraQueries,
    })
  } catch (error) {
    throw toActionError(error)
  }
}

export async function getTimeLogsForRange(startDate: string, endDate: string): Promise<TimeLog[]> {
  try {
    assertInput(dateTimeSchema, startDate)
    assertInput(dateTimeSchema, endDate)
    if (new Date(startDate).getTime() > new Date(endDate).getTime()) throw new AppError("invalid", "Start date must be on or before end date.")
    const { databases } = await createStaffClient()
    return await listAllDocuments<TimeLog>(databases, C.timeLogs, [
      Query.between("logDate", startDate, endDate),
      Query.orderAsc("$id"),
    ])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function logTime(data: {
  taskId: string
  hours: number
  description?: string
  logDate?: string
}) {
  return mutate("log time", async () => {
  const user = await requireStaff()
  const parsed = assertInput(timeLogSchema, data)
  const { databases } = await createStaffClient()
  await requireExistingRow(databases, C.tasks, parsed.taskId, "Task")

  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.timeLogs, rowId: ID.unique(), data: {
    taskId: parsed.taskId,
    userId: user.$id,
    userName: user.name,
    hours: parsed.hours,
    description: parsed.description || null,
    logDate: parsed.logDate || new Date().toISOString(),
  } })

  await logActivity("logged_time", `${parsed.hours}h`, "time_log", "Time logged on task", doc.$id)
  revalidatePath("/tasks")
  revalidatePath("/projects")
  return plainAppwriteData(doc as unknown as TimeLog)
  })
}

export async function deleteTimeLog(id: string) {
  return mutate("delete time log", async () => {
    await requireStaff()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const log = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.timeLogs, rowId: id })
    await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.timeLogs, rowId: id })
    await logActivity("deleted", `${log.hours}h`, "time_log", "Time log removed", id, null)
    revalidatePath("/tasks")
    revalidatePath("/reports")
  })
}

// ============================================================================
// BUDGETS & INSTALLMENTS
// ============================================================================

export async function getBudgets(projectId: string): Promise<Budget[]> {
  try {
    assertInput(idSchema, projectId)
    const { databases } = await createStaffClient()
    return await listAllDocuments<Budget>(databases, C.budgets, [
      Query.equal("project", projectId),
      Query.orderAsc("$id"),
    ])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function createBudget(data: {
  projectId: string
  totalAmount: number
  currency?: string
  notes?: string
}) {
  return mutate("create budget", async () => {
  await requireFinanceWrite()
  const parsed = assertInput(budgetSchema, data)
  const { databases } = await createStaffClient()
  await requireExistingRow(databases, C.projects, parsed.projectId, "Project")
  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.budgets, rowId: ID.unique(), data: {
    project: parsed.projectId,
    totalAmount: parsed.totalAmount,
    currency: parsed.currency,
    notes: parsed.notes || null,
  } })
  await logActivity("created", rupeeLabel(parsed.totalAmount), "budget", "Budget created", doc.$id)
  revalidatePath("/projects")
  return plainAppwriteData(doc as unknown as Budget)
  })
}

export async function updateBudget(id: string, data: Record<string, unknown>) {
  return mutate("update budget", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, id)
    const update = assertUpdate(budgetSchema, data)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const { projectId, ...fields } = update
    if (projectId === null) throw new AppError("invalid", "Project is required.")
    if (update.totalAmount === null) throw new AppError("invalid", "Total amount is required.")
    const payload = projectId === undefined ? fields : { ...fields, project: projectId || null }
    const doc = await withTransaction(databases, async transactionId => {
      if (typeof projectId === "string" && projectId) await requireExistingRow(databases, C.projects, projectId, "Project", transactionId)
      if (typeof update.totalAmount === "number") {
        const allocatedCents = await budgetInstallmentCents(databases, id, transactionId)
        const budget = await requireExistingRow(databases, C.budgets, id, "Budget", transactionId)
        await stageBudget(databases, budget, transactionId)
        if (toCents(update.totalAmount) < allocatedCents) {
          throw new AppError("invalid", "Budget total cannot be below the installments already allocated.")
        }
      }
      return databases.updateRow({ databaseId, tableId: C.budgets, rowId: id, data: payload, permissions: undefined, transactionId })
    })
    await logActivity("updated", rupeeLabel(Number(doc.totalAmount ?? 0)), "budget", "Budget updated", id, relationId(doc.project))
    revalidatePath("/projects")
    return plainAppwriteData(doc as unknown as Budget)
  })
}

export async function deleteBudget(id: string) {
  return mutate("delete budget", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const budget = await databases.getRow({ databaseId, tableId: C.budgets, rowId: id })
    const installments = await listAllDocuments<BudgetInstallment>(databases, C.budgetInstallments, [
      Query.equal("budget", id), Query.orderAsc("$id"),
    ])
    if (installments.some(installment => installment.status === "paid")) {
      throw new AppError("invalid", "Reverse the paid installments before deleting this budget.")
    }
    await databases.deleteRow({ databaseId, tableId: C.budgets, rowId: id })
    await logActivity("deleted", rupeeLabel(Number(budget.totalAmount)), "budget", "Budget removed", id, relationId(budget.project))
    revalidatePath("/projects")
  })
}

// ── Installments ─────────────────────────────────────────────────────────

export async function getInstallments(budgetId: string): Promise<BudgetInstallment[]> {
  try {
    assertInput(idSchema, budgetId)
    const { databases } = await createStaffClient()
    return await listAllDocuments<BudgetInstallment>(databases, C.budgetInstallments, [
      Query.equal("budget", budgetId),
      Query.orderAsc("dueDate"),
      Query.orderAsc("$id"),
    ])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function createInstallment(data: {
  budgetId: string
  amount: number
  dueDate: string
  notes?: string
}) {
  return mutate("create installment", async () => {
    await requireFinanceWrite()
    const parsed = assertInput(installmentSchema, data)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const doc = await withTransaction(databases, async transactionId => {
      const existingCents = await budgetInstallmentCents(databases, parsed.budgetId, transactionId)
      const budget = await assertWithinBudget(databases, parsed.budgetId, existingCents + toCents(parsed.amount), transactionId)
      await stageBudget(databases, budget, transactionId)
      return databases.createRow({ databaseId, tableId: C.budgetInstallments, rowId: ID.unique(), data: {
        budget: parsed.budgetId,
        amount: parsed.amount,
        dueDate: parsed.dueDate,
        status: "pending",
        paidDate: null,
        notes: parsed.notes || null,
      }, permissions: undefined, transactionId })
    })
    await logActivity("created", rupeeLabel(parsed.amount), "budget", "Installment added", doc.$id)
    revalidatePath("/projects")
    return plainAppwriteData(doc)
  })
}

export async function updateInstallment(id: string, data: Record<string, unknown>) {
  return mutate("update installment", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, id)
    const update = assertUpdate(installmentUpdateSchema, data)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const { budgetId, ...fields } = update
    if (budgetId === null) throw new AppError("invalid", "Budget is required.")
    if (update.amount === null) throw new AppError("invalid", "Amount is required.")
    const doc = await withTransaction(databases, async transactionId => {
      const current = await databases.getRow({ databaseId, tableId: C.budgetInstallments, rowId: id, transactionId }) as unknown as BudgetInstallment
      if (current.status === "paid" && update.status !== "pending" && update.status !== "overdue") {
        const amountChanges = typeof update.amount === "number" && toCents(update.amount) !== toCents(Number(current.amount))
        if (amountChanges || budgetId !== undefined) {
          throw new AppError("invalid", "A paid installment's amount and budget cannot be changed. Mark it pending first.")
        }
      }
      const targetBudgetId = typeof budgetId === "string" && budgetId ? budgetId : relationId(current.budget) ?? ""
      const payload: Record<string, unknown> = budgetId === undefined ? { ...fields } : { ...fields, budget: budgetId || null }
      const effectiveStatus = typeof update.status === "string" ? update.status : current.status
      if (effectiveStatus === "paid" && !payload.paidDate && !current.paidDate) payload.paidDate = new Date().toISOString()
      if (typeof update.status === "string" && update.status !== "paid") payload.paidDate = null
      if (update.amount !== undefined || budgetId !== undefined) {
        const amount = typeof update.amount === "number" ? update.amount : Number(current.amount)
        const otherCents = await budgetInstallmentCents(databases, targetBudgetId, transactionId, id)
        const budget = await assertWithinBudget(databases, targetBudgetId, otherCents + toCents(amount), transactionId)
        await stageBudget(databases, budget, transactionId)
      }
      return databases.updateRow({ databaseId, tableId: C.budgetInstallments, rowId: id, data: payload, permissions: undefined, transactionId })
    })
    await logActivity("updated", rupeeLabel(Number(doc.amount)), "budget", update.status ? `Installment → ${update.status}` : "Installment updated", id)
    revalidatePath("/projects")
    return plainAppwriteData(doc)
  })
}

export async function deleteInstallment(id: string) {
  return mutate("delete installment", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const installment = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.budgetInstallments, rowId: id })
    if (installment.status === "paid") {
      throw new AppError("invalid", "Reverse this paid installment (mark it pending) before deleting it.")
    }
    await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.budgetInstallments, rowId: id })
    await logActivity("deleted", rupeeLabel(Number(installment.amount)), "budget", "Installment removed", id)
    revalidatePath("/projects")
  })
}

// ============================================================================
// EXPENSES
// ============================================================================

export async function getExpenses(params?: ListParams): Promise<Expense[]> {
  try {
    const { databases } = await createStaffClient()
    return await listCollection<Expense>(databases, C.expenses, params)
  } catch (error) {
    throw toActionError(error)
  }
}

export async function getExpensesByProject(projectId: string): Promise<Expense[]> {
  try {
    assertInput(idSchema, projectId)
    const { databases } = await createStaffClient()
    return await listAllDocuments<Expense>(databases, C.expenses, [
      Query.equal("projectId", projectId),
      Query.orderDesc("$createdAt"),
      Query.orderDesc("$id"),
    ])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function createExpense(data: {
  projectId: string
  taskId?: string
  category: string
  amount: number
  description?: string
  receiptFileId?: string
  expenseDate?: string
}) {
  return mutate("create expense", async () => {
  const user = await requireStaff()
  const parsed = assertInput(expenseSchema, data)
  const { databases } = await createStaffClient()
  await requireExistingRow(databases, C.projects, parsed.projectId, "Project")
  if (parsed.taskId) {
    const task = await requireExistingRow(databases, C.tasks, parsed.taskId, "Task") as unknown as Task
    if (task.projectId !== parsed.projectId) throw new AppError("invalid", "Task does not belong to this project.")
  }

  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.expenses, rowId: ID.unique(), data: {
    projectId: parsed.projectId,
    taskId: parsed.taskId || null,
    category: parsed.category,
    amount: parsed.amount,
    description: parsed.description || null,
    addedBy: user.$id,
    receiptFileId: parsed.receiptFileId || null,
    expenseDate: parsed.expenseDate || new Date().toISOString(),
  } })

  await logActivity("created", rupeeLabel(parsed.amount), "expense", parsed.category, doc.$id)
  revalidatePath("/expenses")
  revalidatePath("/projects")
  revalidatePath("/dashboard")
  return plainAppwriteData(doc as unknown as Expense)
  })
}


export async function deleteExpense(id: string) {
  return mutate("delete expense", async () => {
    await requireAdmin()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const expense = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.expenses, rowId: id })
    await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.expenses, rowId: id })
    await logActivity("deleted", rupeeLabel(Number(expense.amount)), "expense", "Expense removed", id, expense.projectId)
    revalidatePath("/expenses")
    revalidatePath("/projects")
  })
}

// ============================================================================
// QUOTATIONS
// ============================================================================

export async function getQuotations(params?: ListParams): Promise<Quotation[]> {
  try {
    const { databases } = await createStaffClient()
    return await listCollection<Quotation>(databases, C.quotations, params)
  } catch (error) {
    throw toActionError(error)
  }
}

export async function getQuotation(id: string): Promise<Quotation | null> {
  try {
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    return plainAppwriteData((await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.quotations, rowId: id })) as unknown as Quotation)
  } catch (error) {
    if (isNotFoundError(error)) return null
    throw toActionError(error)
  }
}

export async function createQuotation(data: Parameters<typeof createQuotationImpl>[0]) {
  return mutate("create quotation", () => createQuotationImpl(data))
}

async function createQuotationImpl(data: {
  clientId: string
  projectId?: string
  quotationNumber: string
  items: Array<{ serviceId?: string; description: string; quantity: number; unitPrice: number }>
  taxRate?: number
  discount?: number
  validUntil?: string
  notes?: string
}) {
  const user = await requireFinanceWrite()
  const parsed = assertInput(quotationSchema, data)
  const { databases } = await createStaffClient()
  const databaseId = await workspaceDatabaseId()
  await requireExistingRow(databases, C.clients, parsed.clientId, "Client")
  if (parsed.projectId) await requireExistingRow(databases, C.projects, parsed.projectId, "Project")
  for (const serviceId of new Set(parsed.items.map(item => item.serviceId).filter((id): id is string => !!id))) {
    await requireExistingRow(databases, C.services, serviceId, "Service")
  }
  const totals = calculateDocumentTotals(parsed.items, parsed.taxRate, parsed.discount)
  const quotationNumber = await uniqueDocumentNumber(databases, C.quotations, "quotationNumber", parsed.quotationNumber)

  const doc = await withTransaction(databases, async transactionId => {
    const quotation = await databases.createRow({ databaseId, tableId: C.quotations, rowId: ID.unique(), data: {
      client: parsed.clientId,
      projectId: parsed.projectId || null,
      quotationNumber,
      status: "draft",
      subtotal: totals.subtotal,
      taxRate: parsed.taxRate,
      taxAmount: totals.taxAmount,
      discount: parsed.discount,
      total: totals.total,
      validUntil: parsed.validUntil || null,
      notes: parsed.notes || null,
      createdBy: user.$id,
    }, permissions: undefined, transactionId })

    for (let i = 0; i < parsed.items.length; i++) {
      const item = parsed.items[i]
      await databases.createRow({ databaseId, tableId: C.quotationItems, rowId: ID.unique(), data: {
        quotation: quotation.$id,
        serviceId: item.serviceId || null,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        amount: lineAmount(item.quantity, item.unitPrice),
        sortOrder: i,
      }, permissions: undefined, transactionId })
    }
    return quotation
  })

  await logActivity("created", quotationNumber, "quotation", `${rupeeLabel(totals.total)} quotation created`, doc.$id)
  revalidatePath("/quotes")
  revalidatePath("/dashboard")
  return plainAppwriteData(doc as unknown as Quotation)
}

async function recalculateQuotationTotals(databases: StaffDatabases, id: string, transactionId: string) {
  const databaseId = await workspaceDatabaseId()
  const [quotation, items] = await Promise.all([
    databases.getRow({ databaseId, tableId: C.quotations, rowId: id, transactionId }),
    listAllDocuments<QuotationItem>(databases, C.quotationItems, [Query.equal("quotation", id), Query.orderAsc("$id")], transactionId),
  ])
  assertQuotationEditable(String(quotation.status))
  const totals = calculateDocumentTotals(items, Number(quotation.taxRate || 0), Number(quotation.discount || 0))
  return databases.updateRow({ databaseId, tableId: C.quotations, rowId: id, data: totals, permissions: undefined, transactionId })
}

export async function updateQuotation(id: string, data: Record<string, unknown>) {
  return mutate("update quotation", () => updateQuotationImpl(id, data))
}

async function updateQuotationImpl(id: string, data: Record<string, unknown>) {
  await requireFinanceWrite()
  const update = assertUpdate(quotationSchema.omit({ items: true }).extend({ status: quotationStatusSchema }), data)
  const { databases } = await createStaffClient()
  const databaseId = await workspaceDatabaseId()
  const doc = await withTransaction(databases, async transactionId => {
    const { clientId, ...fields } = update
    const current = await databases.getRow({ databaseId, tableId: C.quotations, rowId: id, transactionId })
    const touchesAmounts = clientId !== undefined || update.projectId !== undefined || update.quotationNumber !== undefined
      || update.taxRate !== undefined || update.discount !== undefined || update.validUntil !== undefined
    if (touchesAmounts) assertQuotationEditable(String(current.status))
    if (typeof clientId === "string" && clientId) await requireExistingRow(databases, C.clients, clientId, "Client", transactionId)
    if (typeof update.projectId === "string" && update.projectId) await requireExistingRow(databases, C.projects, update.projectId, "Project", transactionId)
    let payload = clientId === undefined ? fields : { ...fields, client: clientId || null }
    if (update.taxRate === null) payload = { ...payload, taxRate: 0 }
    if (update.discount === null) payload = { ...payload, discount: 0 }
    const updated = await databases.updateRow({ databaseId, tableId: C.quotations, rowId: id, data: payload, permissions: undefined, transactionId })
    if (update.taxRate !== undefined || update.discount !== undefined) return recalculateQuotationTotals(databases, id, transactionId)
    return updated
  })
  await logActivity("updated", doc.quotationNumber, "quotation", update.status ? `Status → ${update.status}` : "Quotation updated", id)
  revalidatePath("/quotes")
  return plainAppwriteData(doc as unknown as Quotation)
}

export async function deleteQuotation(id: string) {
  return mutate("delete quotation", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const q = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.quotations, rowId: id })
    assertQuotationEditable(String(q.status))
    await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.quotations, rowId: id })
    await logActivity("deleted", q.quotationNumber, "quotation", "Quotation removed", id, q.projectId)
    revalidatePath("/quotes")
  })
}

// ── Quotation Items ─────────────────────────────────────────────────────

export async function getQuotationItems(quotationId: string): Promise<QuotationItem[]> {
  try {
    assertInput(idSchema, quotationId)
    const { databases } = await createStaffClient()
    return await listAllDocuments<QuotationItem>(databases, C.quotationItems, [
      Query.equal("quotation", quotationId),
      Query.orderAsc("sortOrder"),
      Query.orderAsc("$id"),
    ])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function addQuotationItem(quotationId: string, data: {
  serviceId?: string
  description: string
  quantity: number
  unitPrice: number
  sortOrder?: number
}) {
  try {
    await requireFinanceWrite()
    assertInput(quotationItemSchema, data)
    assertInput(idSchema, quotationId)
    if (data.sortOrder !== undefined && (!Number.isInteger(data.sortOrder) || data.sortOrder < 0)) throw new AppError("invalid", "Sort order must be a nonnegative integer.")
    const { databases } = await createStaffClient()
    if (data.serviceId) await requireExistingRow(databases, C.services, data.serviceId, "Service")
    const databaseId = await workspaceDatabaseId()
    const doc = await withTransaction(databases, async transactionId => {
      const quotation = await databases.getRow({ databaseId, tableId: C.quotations, rowId: quotationId, transactionId })
      assertQuotationEditable(String(quotation.status))
      const item = await databases.createRow({ databaseId, tableId: C.quotationItems, rowId: ID.unique(), data: {
        quotation: quotationId,
        serviceId: data.serviceId || null,
        description: data.description,
        quantity: data.quantity,
        unitPrice: data.unitPrice,
        amount: lineAmount(data.quantity, data.unitPrice),
        sortOrder: data.sortOrder ?? 0,
      }, permissions: undefined, transactionId })
      await recalculateQuotationTotals(databases, quotationId, transactionId)
      return item
    })
    revalidatePath("/quotes")
    return plainAppwriteData(doc)
  } catch (e) {
    throw toActionError(e, "add quotation item")
  }
}

export async function deleteQuotationItem(id: string) {
  return mutate("delete quotation item", () => deleteQuotationItemImpl(id))
}

async function deleteQuotationItemImpl(id: string) {
  await requireFinanceWrite()
  assertInput(idSchema, id)
  const { databases } = await createStaffClient()
  const databaseId = await workspaceDatabaseId()
  await withTransaction(databases, async transactionId => {
    const item = await databases.getRow({ databaseId, tableId: C.quotationItems, rowId: id, transactionId })
    const quotationId = relationId(item.quotation)
    if (quotationId) {
      const quotation = await databases.getRow({ databaseId, tableId: C.quotations, rowId: quotationId, transactionId })
      assertQuotationEditable(String(quotation.status))
    }
    await databases.deleteRow({ databaseId, tableId: C.quotationItems, rowId: id, transactionId })
    if (quotationId) await recalculateQuotationTotals(databases, quotationId, transactionId)
  })
  revalidatePath("/quotes")
}

// ============================================================================
// INVOICES
// ============================================================================

export async function getInvoices(params?: ListParams & { status?: string; clientId?: string }): Promise<Invoice[]> {
  try {
    const { databases } = await createStaffClient()
    const extraQueries: string[] = []
    if (params?.status) extraQueries.push(Query.equal("status", params.status))
    if (params?.clientId) extraQueries.push(Query.equal("client", params.clientId))
    return await listCollection<Invoice>(databases, C.invoices, params, { extraQueries })
  } catch (error) {
    throw toActionError(error)
  }
}

/** KPI totals for the invoices screen, aggregated server-side so the list can paginate. */
export async function getInvoiceStats(): Promise<{ total: number; totalInvoiced: number; collected: number; outstanding: number; overdue: number }> {
  try {
    const { databases } = await createStaffClient()
    const [invoices, payments] = await Promise.all([
      listAllDocuments<Invoice>(databases, C.invoices, [
        Query.select(["status", "total", "dueDate"]), Query.orderAsc("$id"),
      ]),
      listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
        Query.select(["amount", "paymentDate", "invoice"]), Query.orderAsc("$id"),
      ]),
    ])
    const collections = summarizeCollections(invoices, payments)
    return { total: invoices.length, totalInvoiced: collections.invoiced, collected: collections.collected, outstanding: collections.outstanding, overdue: collections.overdue }
  } catch (error) {
    throw toActionError(error, "invoice stats")
  }
}

export async function getInvoice(id: string): Promise<Invoice | null> {
  try {
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    return plainAppwriteData((await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.invoices, rowId: id })) as unknown as Invoice)
  } catch (error) {
    if (isNotFoundError(error)) return null
    throw toActionError(error)
  }
}



export async function createInvoice(data: Parameters<typeof createInvoiceImpl>[0]) {
  return mutate("create invoice", () => createInvoiceImpl(data))
}

async function createInvoiceImpl(data: {
  clientId: string
  projectId?: string
  quotationId?: string
  installmentId?: string
  invoiceNumber: string
  items: Array<{ description: string; quantity: number; unitPrice: number }>
  taxRate?: number
  discount?: number
  issueDate: string
  dueDate: string
  notes?: string
  upiId?: string
}) {
  const user = await requireFinanceWrite()
  const parsed = assertInput(createInvoiceSchema, data)
  const { databases } = await createStaffClient()
  const databaseId = await workspaceDatabaseId()
  await requireExistingRow(databases, C.clients, parsed.clientId, "Client")
  if (parsed.projectId) await requireExistingRow(databases, C.projects, parsed.projectId, "Project")
  if (parsed.installmentId) await requireExistingRow(databases, C.budgetInstallments, parsed.installmentId, "Installment")
  if (parsed.quotationId) {
    const quotation = await requireExistingRow(databases, C.quotations, parsed.quotationId, "Quotation")
    if (relationId(quotation.client) !== parsed.clientId) throw new AppError("invalid", "Quotation does not belong to this client.")
  }
  const totals = calculateDocumentTotals(parsed.items, parsed.taxRate, parsed.discount)
  const invoiceNumber = await uniqueDocumentNumber(databases, C.invoices, "invoiceNumber", parsed.invoiceNumber)

  const doc = await withTransaction(databases, async (transactionId) => {
    const invoice = await databases.createRow({ databaseId, tableId: C.invoices, rowId: ID.unique(), data: {
      client: parsed.clientId,
      projectId: parsed.projectId || null,
      quotationId: parsed.quotationId || null,
      installmentId: parsed.installmentId || null,
      invoiceNumber,
      status: "draft",
      subtotal: totals.subtotal,
      taxRate: parsed.taxRate,
      taxAmount: totals.taxAmount,
      discount: parsed.discount,
      total: totals.total,
      issueDate: parsed.issueDate,
      dueDate: parsed.dueDate,
      notes: parsed.notes || null,
      upiId: parsed.upiId || null,
      createdBy: user.$id,
    }, permissions: undefined, transactionId })

    for (let i = 0; i < parsed.items.length; i++) {
      const item = parsed.items[i]
      await databases.createRow({ databaseId, tableId: C.invoiceItems, rowId: ID.unique(), data: {
        invoice: invoice.$id,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        amount: lineAmount(item.quantity, item.unitPrice),
        sortOrder: i,
      }, permissions: undefined, transactionId })
    }
    return invoice
  })

  await logActivity("created", invoiceNumber, "invoice", `${rupeeLabel(totals.total)} invoice created`, doc.$id)
  revalidatePath("/invoices")
  revalidatePath("/dashboard")
  return plainAppwriteData(doc as unknown as Invoice)
}

export async function updateInvoice(id: string, data: Record<string, unknown>) {
  return mutate("update invoice", () => updateInvoiceImpl(id, data))
}

async function updateInvoiceImpl(id: string, data: Record<string, unknown>) {
  await requireFinanceWrite()
  assertInput(idSchema, id)
  const update = assertUpdate(updateInvoiceSchema, data)
  const { databases } = await createStaffClient()
  const databaseId = await workspaceDatabaseId()
  const doc = await withTransaction(databases, async transactionId => {
    const invoice = await stageInvoiceForPayment(databases, id, transactionId)
    const payload: Record<string, unknown> = { ...update }
    if (payload.taxRate === null) payload.taxRate = 0
    if (payload.discount === null) payload.discount = 0
    const recalculate = update.taxRate !== undefined || update.discount !== undefined
    const sourceStatus = invoice.status
    if (recalculate) assertInvoiceTotalsEditable(sourceStatus)
    let currentInvoice = await databases.updateRow({ databaseId, tableId: C.invoices, rowId: id, data: payload, permissions: undefined, transactionId }) as unknown as Invoice

    if (recalculate) currentInvoice = await recalculateInvoiceTotals(databases, id, transactionId)

    const targetStatus = typeof update.status === "string" ? update.status : undefined
    const needsPaymentCheck = targetStatus !== undefined || recalculate
    const payments = needsPaymentCheck
      ? await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [Query.equal("invoice", id), Query.orderAsc("$id")], transactionId)
      : []
    const paidTotal = sumPaidCents(payments)
    const total = toCents(currentInvoice.total)
    if (targetStatus) {
      assertStatusTransition({ currentStatus: sourceStatus, targetStatus: targetStatus as Invoice["status"], paid: paidTotal, total })
    } else {
      assertTotalCoversPayments({ paid: paidTotal, total })
    }
    return currentInvoice
  })
  await logActivity("updated", doc.invoiceNumber, "invoice", update.status ? `Status → ${update.status}` : "Invoice updated", id)
  revalidatePath("/invoices")
  revalidatePath("/dashboard")
  return plainAppwriteData(doc as unknown as Invoice)
}

export async function deleteInvoice(id: string) {
  return mutate("delete invoice", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const inv = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.invoices, rowId: id })
    await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.invoices, rowId: id })
    await logActivity("deleted", inv.invoiceNumber, "invoice", "Invoice removed", id, inv.projectId)
    revalidatePath("/invoices")
  })
}

// ── Invoice Items ─────────────────────────────────────────────────────────

export async function getInvoiceItems(invoiceId: string): Promise<InvoiceItem[]> {
  try {
    assertInput(idSchema, invoiceId)
    const { databases } = await createStaffClient()
    return await listAllDocuments<InvoiceItem>(databases, C.invoiceItems, [
      Query.equal("invoice", invoiceId),
      Query.orderAsc("sortOrder"),
      Query.orderAsc("$id"),
    ])
  } catch (error) {
    throw toActionError(error)
  }
}

async function recalculateInvoiceTotals(databases: StaffDatabases, id: string, transactionId: string) {
  const databaseId = await workspaceDatabaseId()
  const invoice = await stageInvoiceForPayment(databases, id, transactionId) as unknown as Invoice
  assertInvoiceTotalsEditable(invoice.status)
  const [items, payments] = await Promise.all([
    listAllDocuments<InvoiceItem>(databases, C.invoiceItems, [Query.equal("invoice", id), Query.orderAsc("$id")], transactionId),
    listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [Query.equal("invoice", id), Query.orderAsc("$id")], transactionId),
  ])
  const totals = calculateDocumentTotals(items, Number(invoice.taxRate || 0), Number(invoice.discount || 0))
  assertTotalCoversPayments({ paid: sumPaidCents(payments), total: toCents(totals.total) })
  const updated = await databases.updateRow({ databaseId, tableId: C.invoices, rowId: id, data: totals, permissions: undefined, transactionId }) as unknown as Invoice
  await syncInvoicePaymentStatus(databases, { ...invoice, ...totals, ...updated, total: totals.total }, transactionId)
  return updated
}

export async function addInvoiceItem(invoiceId: string, data: {
  description: string
  quantity: number
  unitPrice: number
  sortOrder?: number
}) {
  try {
    await requireFinanceWrite()
    assertInput(invoiceItemSchema, data)
    assertInput(idSchema, invoiceId)
    if (data.sortOrder !== undefined && (!Number.isInteger(data.sortOrder) || data.sortOrder < 0)) throw new AppError("invalid", "Sort order must be a nonnegative integer.")
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const doc = await withTransaction(databases, async transactionId => {
      const item = await databases.createRow({ databaseId, tableId: C.invoiceItems, rowId: ID.unique(), data: {
        invoice: invoiceId,
        description: data.description,
        quantity: data.quantity,
        unitPrice: data.unitPrice,
        amount: lineAmount(data.quantity, data.unitPrice),
        sortOrder: data.sortOrder ?? 0,
      }, permissions: undefined, transactionId })
      await recalculateInvoiceTotals(databases, invoiceId, transactionId)
      return item
    })
    revalidatePath("/invoices")
    return plainAppwriteData(doc)
  } catch (e) {
    throw toActionError(e, "add invoice item")
  }
}

export async function deleteInvoiceItem(id: string) {
  return mutate("delete invoice item", () => deleteInvoiceItemImpl(id))
}

async function deleteInvoiceItemImpl(id: string) {
  await requireFinanceWrite()
  assertInput(idSchema, id)
  const { databases } = await createStaffClient()
  const databaseId = await workspaceDatabaseId()
  await withTransaction(databases, async transactionId => {
    const item = await databases.getRow({ databaseId, tableId: C.invoiceItems, rowId: id, transactionId })
    const invoiceId = relationId(item.invoice)
    await databases.deleteRow({ databaseId, tableId: C.invoiceItems, rowId: id, transactionId })
    if (invoiceId) await recalculateInvoiceTotals(databases, invoiceId, transactionId)
  })
  revalidatePath("/invoices")
}

// ── Invoice Payments ──────────────────────────────────────────────────────

export async function getWorkspacePayments() {
  try {
    const { databases } = await createStaffClient()
    const payments = await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
      Query.orderAsc("$id"),
    ])
    return payments.flatMap(({ $id, amount, paymentDate, invoice }) => {
      const invoiceId = relationId(invoice)
      return invoiceId ? [{ $id, amount, paymentDate, invoice: invoiceId }] : []
    })
  } catch (error) {
    throw toActionError(error, "workspace payments")
  }
}


const gatewayProviderSchema = z.literal("razorpay")

async function payableInvoiceBalance(databases: StaffDatabases, invoiceId: string) {
  const invoice = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.invoices, rowId: invoiceId }) as unknown as Invoice
  if (invoice.status === "draft") throw new AppError("invalid", "Send the invoice before creating a payment link.")
  if (invoice.status === "cancelled") throw new AppError("invalid", "A cancelled invoice cannot be paid.")
  if (invoice.status === "paid") throw new AppError("invalid", "This invoice is already paid.")
  const payments = await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
    Query.equal("invoice", invoiceId), Query.orderAsc("$id"),
  ])
  const remaining = remainingCents(invoice.total, payments)
  if (remaining <= 0) throw new AppError("invalid", "There is no balance left to pay on this invoice.")
  return { invoice, amount: remaining / 100 }
}

/** Which payment providers this deployment has connected (names and on/off only, no credentials). */
export async function getPaymentProviders() {
  await requireUser()
  return publicPaymentProviders(readPaymentsConfig())
}

export async function createStaffPaymentLink(invoiceId: string, provider: GatewayProviderId) {
  return mutate("create payment link", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, invoiceId)
    assertInput(gatewayProviderSchema, provider)
    const { databases } = await createStaffClient()
    const { invoice, amount } = await payableInvoiceBalance(databases, invoiceId)
    const link = await createPaymentLink(
      { invoiceId, invoiceNumber: invoice.invoiceNumber, amount },
      `${await siteOrigin()}/invoices`,
    )
    await logActivity("created", invoice.invoiceNumber, "invoice", "Payment link created", invoiceId)
    return link
  })
}

export async function recordPayment(data: {
  invoiceId: string
  amount: number
  paymentDate: string
  paymentMethod: string
  reference?: string
  notes?: string
}) {
  return recordAction("record_payment", async () => {
    await requireFinanceWrite()
    assertInput(paymentSchema, data)
    const { databases } = await createStaffClient()

    const doc = await withTransaction(databases, async (transactionId) => {
      const databaseId = await workspaceDatabaseId()
      const invoice = await stageInvoiceForPayment(databases, data.invoiceId, transactionId)
      if (invoice.status === "cancelled") throw new AppError("invalid", "Cannot record payment on a cancelled invoice.")
      if (invoice.status === "draft") throw new AppError("invalid", "Mark the invoice as sent before recording payment.")
      const payments = await listAllDocuments<InvoicePayment>(
        databases, C.invoicePayments, [Query.equal("invoice", data.invoiceId), Query.orderAsc("$id")], transactionId,
      )
      assertPaymentWithinBalance({ paid: sumPaidCents(payments), total: toCents(invoice.total), amount: data.amount })
      const payment = await databases.createRow({ databaseId, tableId: C.invoicePayments, rowId: ID.unique(), data: {
        invoice: data.invoiceId,
        amount: data.amount,
        paymentDate: data.paymentDate,
        paymentMethod: data.paymentMethod,
        reference: data.reference || null,
        notes: data.notes || null,
      }, permissions: undefined, transactionId })
      await syncInvoicePaymentStatus(databases, invoice, transactionId)
      return payment
    })

    await logActivity("created", rupeeLabel(data.amount), "invoice", "Payment recorded", data.invoiceId)
    revalidatePath("/invoices")
    revalidatePath("/dashboard")
    revalidatePath("/reports")
    return plainAppwriteData(doc as unknown as InvoicePayment)
  })
}

async function stageInvoiceForPayment(databases: StaffDatabases, invoiceId: string, transactionId: string) {
  const databaseId = await workspaceDatabaseId()
  // Read the snapshot first, then stage a write to a real attribute so competing
  // transactions conflict. Writing an empty payload relies on Appwrite accepting
  // a no-op update, which is not guaranteed across versions.
  const invoice = await databases.getRow({ databaseId, tableId: C.invoices, rowId: invoiceId, transactionId })
  const status = typeof invoice.status === "string" ? invoice.status : "draft"
  await databases.updateRow({ databaseId, tableId: C.invoices, rowId: invoiceId, data: { status }, permissions: undefined, transactionId })
  return invoice as unknown as Invoice
}

async function syncInvoicePaymentStatus(databases: StaffDatabases, invoice: Invoice, transactionId: string) {
  const payments = await listAllDocuments<InvoicePayment>(
    databases, C.invoicePayments, [Query.equal("invoice", invoice.$id), Query.orderAsc("$id")], transactionId,
  )
  const status = statusAfterPaymentChange(invoice, payments, new Date().toISOString().slice(0, 10))
  if (status !== invoice.status) {
    await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.invoices, rowId: invoice.$id, data: { status }, permissions: undefined, transactionId })
  }
}

export async function deletePayment(id: string) {
  return recordAction("delete_payment", async () => {
    await requireFinanceWrite()
    const { databases } = await createStaffClient()
    assertInput(paymentSchema.shape.invoiceId, id)
    let details = "Payment reversed"
    let invoiceId: string | undefined
    await withTransaction(databases, async (transactionId) => {
      const payment = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.invoicePayments, rowId: id, queries: undefined, transactionId })
      invoiceId = relationId(payment.invoice) ?? undefined
      if (!invoiceId) throw new AppError("invalid", "Payment has no linked invoice.")
      details = `${rupeeLabel(Number(payment.amount))} payment reversed`
      const invoice = await stageInvoiceForPayment(databases, invoiceId, transactionId)
      await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.invoicePayments, rowId: id, transactionId })
      await syncInvoicePaymentStatus(databases, invoice, transactionId)
    })
    await logActivity("deleted", details, "invoice", "Payment removed", invoiceId)
    revalidatePath("/invoices")
    revalidatePath("/dashboard")
    revalidatePath("/reports")
  })
}

// ============================================================================
// DOCUMENTS
// ============================================================================

export async function getDocuments(params?: ListParams): Promise<AMSDocument[]> {
  try {
    const { databases } = await createStaffClient()
    return await listCollection<AMSDocument>(databases, C.documents, params)
  } catch (error) {
    throw toActionError(error)
  }
}

export async function uploadDocument(formData: FormData) {
  try {
    const user = await requireStaff()
    const file = formData.get("file")
    const id = formData.get("uploadId")
    if (!(file instanceof File) || typeof id !== "string" || !uuidSchema.safeParse(id).success) {
      throw new AppError("invalid", "Choose a file to upload.")
    }
    const issue = documentUploadError(file)
    if (issue) throw new AppError("invalid", issue)

    const { databases, storage } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const tableId = C.documents
    const bucketId = await workspaceBucket(appwriteConfig.buckets.documents)
    const findDocument = async () => {
      try {
        const row = await databases.getRow({ databaseId, tableId, rowId: id })
        return plainAppwriteData(row as unknown as AMSDocument)
      } catch (error) {
        if (isNotFoundError(error)) return null
        throw error
      }
    }
    const existing = await findDocument()
    if (existing) {
      if (existing.uploadedBy !== user.$id || existing.name !== file.name || existing.size !== file.size) {
        throw new AppError("conflict")
      }
      return existing
    }

    let uploaded
    try {
      uploaded = await storage.createFile({ bucketId, fileId: id, file })
    } catch (error) {
      if ((error as { code?: number }).code !== 409) throw error
      uploaded = await storage.getFile({ bucketId, fileId: id })
      if (uploaded.name !== file.name || uploaded.sizeOriginal !== file.size || uploaded.chunksUploaded < uploaded.chunksTotal) {
        throw new AppError("conflict", "The previous upload is incomplete. Select the file again to start a new upload.")
      }
    }
    let doc
    try {
      doc = await databases.createRow({ databaseId, tableId, rowId: id, data: {
        name: uploaded.name,
        fileId: uploaded.$id,
        bucketId: appwriteConfig.buckets.documents,
        mimeType: uploaded.mimeType?.slice(0, 100) || null,
        size: uploaded.sizeOriginal,
        uploadedBy: user.$id,
      } })
    } catch (error) {
      // A lost response can follow a successful write. Check the row before touching the file.
      const saved = await findDocument()
      if (saved?.uploadedBy === user.$id && saved.fileId === id) return saved
      const code = (error as { code?: number }).code
      if (!saved && code && [400, 401, 403, 404, 422].includes(code)) {
        try {
          await storage.deleteFile({ bucketId, fileId: id })
        } catch (cleanupError) {
          if (!isNotFoundError(cleanupError)) console.error("[documents] upload cleanup failed", { fileId: id })
        }
      }
      throw error
    }
    await logActivity("uploaded", uploaded.name, "document", "Document uploaded", id)
    revalidatePath("/documents")
    revalidatePath("/projects")
    return plainAppwriteData(doc as unknown as AMSDocument)
  } catch (error) {
    throw toActionError(error, "upload document")
  }
}

export async function deleteDocument(id: string) {
  try {
    await requireAdmin()
    assertInput(idSchema, id)
    const { databases, storage } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const tableId = C.documents
    let document
    try {
      document = await databases.getRow({ databaseId, tableId, rowId: id })
    } catch (error) {
      if (isNotFoundError(error)) return
      throw error
    }
    const { fileId, bucketId: logicalBucket } = document
    // Older records could point at the same file.
    const shared = await databases.listRows({ databaseId, tableId, queries: [
      Query.equal("fileId", fileId), Query.equal("bucketId", logicalBucket), Query.limit(2),
    ] })
    if (!shared.rows.some(row => row.$id !== id)) {
      try {
        await storage.deleteFile({ bucketId: await workspaceBucket(logicalBucket), fileId })
      } catch (error) {
        if (!isNotFoundError(error)) throw error
      }
    }
    try {
      await databases.deleteRow({ databaseId, tableId, rowId: id })
    } catch (error) {
      if (isNotFoundError(error)) return
      throw error
    }
    await logActivity("deleted", document.name, "document", "Document removed", id)
    revalidatePath("/documents")
    revalidatePath("/projects")
  } catch (error) {
    throw toActionError(error, "delete document")
  }
}

// ── Document Links ──────────────────────────────────────────────────────

export async function linkDocument(documentId: string, entityType: string, entityId: string) {
  return mutate("link document", async () => {
    await requireStaff()
    assertInput(documentLinkSchema, { documentId, entityType, entityId })
    const { databases } = await createStaffClient()
    await requireExistingRow(databases, C.documents, documentId, "Document")
    const entityCollections: Record<string, string> = {
      project: C.projects, task: C.tasks, client: C.clients,
      case_study: C.caseStudies, invoice: C.invoices, quotation: C.quotations,
    }
    const entityTable = entityCollections[entityType]
    if (!entityTable) throw new AppError("invalid", "Unknown entity type.")
    await requireExistingRow(databases, entityTable, entityId, "Linked record")
    const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.documentLinks, rowId: ID.unique(), data: {
      document: documentId,
      entityType,
      entityId,
    } })
    revalidatePath("/projects")
    return plainAppwriteData(doc)
  })
}

export async function getDocumentLinks(entityType: string, entityId: string): Promise<DocumentLink[]> {
  try {
    assertInput(documentLinkSchema.shape.entityType, entityType)
    assertInput(idSchema, entityId)
    const { databases } = await createStaffClient()
    return await listAllDocuments<DocumentLink>(databases, C.documentLinks, [
      Query.equal("entityType", entityType),
      Query.equal("entityId", entityId),
      Query.orderAsc("$id"),
    ])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function unlinkDocument(id: string) {
  return mutate("unlink document", async () => {
    await requireStaff()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.documentLinks, rowId: id })
    revalidatePath("/projects")
  })
}

// ============================================================================
// SERVICES & DELIVERABLES
// ============================================================================

export async function getServices(params?: ListParams): Promise<Service[]> {
  try {
    const { databases } = await createStaffClient()
    return await listCollection<Service>(databases, C.services, params, {
      paginated: true,
      fallbackOrder: Query.orderAsc("name"),
    })
  } catch (error) {
    throw toActionError(error)
  }
}

export async function createService(data: {
  name: string
  description?: string
  category?: string
  defaultPrice?: number
}) {
  return mutate("create service", async () => {
  await requireStaff()
  const parsed = assertInput(serviceSchema, data)
  const { databases } = await createStaffClient()
  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.services, rowId: ID.unique(), data: {
    name: parsed.name,
    description: parsed.description || null,
    category: parsed.category || null,
    defaultPrice: parsed.defaultPrice ?? null,
    isActive: true,
  } })
  await logActivity("created", parsed.name, "service", "Service added", doc.$id)
  revalidatePath("/dashboard")
  revalidatePath("/services")
  return plainAppwriteData(doc as unknown as Service)
  })
}

export async function updateService(id: string, data: Record<string, unknown>) {
  return mutate("update service", async () => {
    await requireStaff()
    assertInput(idSchema, id)
    const update = assertUpdate(serviceSchema, data)
    const { databases } = await createStaffClient()
    const doc = await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.services, rowId: id, data: update })
    await logActivity("updated", String(doc.name), "service", "Service updated", id)
    revalidatePath("/dashboard")
    revalidatePath("/services")
    return plainAppwriteData(doc as unknown as Service)
  })
}

export async function deleteService(id: string) {
  return mutate("delete service", async () => {
    await requireAdmin()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const service = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.services, rowId: id })
    await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.services, rowId: id })
    await logActivity("deleted", String(service.name), "service", "Service removed", id)
    revalidatePath("/dashboard")
    revalidatePath("/services")
  })
}

// ── Deliverables ─────────────────────────────────────────────────────────

export async function getDeliverables(serviceId: string): Promise<Deliverable[]> {
  try {
    assertInput(idSchema, serviceId)
    const { databases } = await createStaffClient()
    return await listAllDocuments<Deliverable>(databases, C.deliverables, [
      Query.equal("service", serviceId),
      Query.orderAsc("$id"),
    ])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function createDeliverable(data: {
  serviceId: string
  name: string
  description?: string
  estimatedHours?: number
}) {
  return mutate("create deliverable", async () => {
  await requireStaff()
  assertInput(deliverableSchema, data)
  const { databases } = await createStaffClient()
  await requireExistingRow(databases, C.services, data.serviceId, "Service")
  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.deliverables, rowId: ID.unique(), data: {
    service: data.serviceId,
    name: data.name,
    description: data.description || null,
    estimatedHours: data.estimatedHours ?? null,
  } })
  revalidatePath("/dashboard")
  revalidatePath("/services")
  return plainAppwriteData(doc)
  })
}

export async function deleteDeliverable(id: string) {
  return mutate("delete deliverable", async () => {
    await requireAdmin()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.deliverables, rowId: id })
    revalidatePath("/dashboard")
    revalidatePath("/services")
  })
}

// ============================================================================
// CASE STUDIES
// ============================================================================

export async function getCaseStudies(params?: ListParams): Promise<CaseStudy[]> {
  try {
    const { databases } = await createStaffClient()
    return await listCollection<CaseStudy>(databases, C.caseStudies, params, { paginated: true })
  } catch (error) {
    throw toActionError(error)
  }
}

export async function createCaseStudy(data: {
  projectId?: string
  title: string
  description?: string
  industry?: string
  liveUrl?: string
  featuredImageId?: string
}) {
  return mutate("create case study", async () => {
  await requireStaff()
  const parsed = assertInput(caseStudySchema, data)
  const { databases } = await createStaffClient()
  if (parsed.projectId) await requireExistingRow(databases, C.projects, parsed.projectId, "Project")
  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.caseStudies, rowId: ID.unique(), data: {
    projectId: parsed.projectId || null,
    title: parsed.title,
    description: parsed.description || null,
    industry: parsed.industry || null,
    liveUrl: parsed.liveUrl || null,
    featuredImageId: parsed.featuredImageId || null,
    status: "draft",
    publishedAt: null,
  } })
  await logActivity("created", parsed.title, "case_study", "Case study created", doc.$id)
  revalidatePath("/dashboard")
  revalidatePath("/case-studies")
  return plainAppwriteData(doc as unknown as CaseStudy)
  })
}

export async function updateCaseStudy(id: string, data: Record<string, unknown>) {
  return mutate("update case study", async () => {
    await requireStaff()
    assertInput(idSchema, id)
    const update = assertUpdate(caseStudySchema, data)
    const { databases } = await createStaffClient()
    if (typeof update.projectId === "string" && update.projectId) await requireExistingRow(databases, C.projects, update.projectId, "Project")
    const current = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.caseStudies, rowId: id })
    const payload = { ...update }
    if (update.status === "published" && current.status !== "published") payload.publishedAt = new Date().toISOString()
    if (update.status === "draft" && current.status === "published") payload.publishedAt = null
    const doc = await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.caseStudies, rowId: id, data: payload })
    await logActivity("updated", doc.title, "case_study", update.status ? `Status → ${update.status}` : "Case study updated", id)
    revalidatePath("/dashboard")
    revalidatePath("/case-studies")
    return plainAppwriteData(doc as unknown as CaseStudy)
  })
}

export async function deleteCaseStudy(id: string) {
  return mutate("delete case study", async () => {
    await requireAdmin()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const cs = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.caseStudies, rowId: id })
    await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: C.caseStudies, rowId: id })
    await logActivity("deleted", cs.title, "case_study", "Case study removed", id)
    revalidatePath("/dashboard")
    revalidatePath("/case-studies")
  })
}

// ============================================================================
// STAFF DASHBOARD OVERVIEW — one aggregated server read
// ============================================================================

/**
 * Everything the staff overview renders, in one round trip.
 *
 * The page used to fire nine collection actions and aggregate in the browser,
 * so every workspace (and every polling tick) transferred each full
 * collection. Aggregation now happens server-side in
 * `lib/dashboard/overview.ts`; the browser receives counts, KPIs, the trend,
 * and the top-five lists only. A payments failure degrades to
 * `paymentsAvailable: false` instead of failing the whole overview, matching
 * the previous behaviour where only the money cards showed "Unavailable".
 */
export async function getDashboardOverview() {
  try {
    const { databases } = await createStaffClient()
    const paymentsAttempt = fetchPaymentsAttempt(databases)
    const [projects, tasks, clients, expenses, invoices, quotations, budgets, staff, clientUsers, paymentsResult] = await Promise.all([
      listAllDocuments<Project>(databases, C.projects, [Query.orderDesc("$createdAt"), Query.orderDesc("$id")]),
      listAllDocuments<Task>(databases, C.tasks, [Query.orderDesc("$createdAt"), Query.orderDesc("$id")]),
      listAllDocuments<Client>(databases, C.clients, [
        Query.select(["name"]), Query.orderAsc("$id"),
      ]),
      listAllDocuments<Expense>(databases, C.expenses, [Query.orderDesc("$createdAt"), Query.orderDesc("$id")]),
      listAllDocuments<Invoice>(databases, C.invoices, [Query.orderDesc("$createdAt"), Query.orderDesc("$id")]),
      listAllDocuments<Quotation>(databases, C.quotations, [Query.orderDesc("$createdAt"), Query.orderDesc("$id")]),
      listAllDocuments<Budget>(databases, C.budgets, [
        Query.select(["totalAmount", "project"]), Query.orderAsc("$id"),
      ]),
      getWorkspaceStaff(),
      listAllDocuments<ClientUser>(databases, C.clientUsers, [
        Query.select(["userId"]), Query.orderAsc("$id"),
      ]),
      paymentsAttempt,
    ])

    return buildDashboardOverview({
      projects,
      tasks,
      clients: clients.map(client => ({ $id: client.$id, name: client.name })),
      expenses,
      invoices,
      quotations,
      budgets,
      staff,
      payments: paymentsResult.payments.map(({ $id, amount, paymentDate, invoice }) => ({ $id, amount, paymentDate, invoice })),
      paymentsAvailable: paymentsResult.available,
      portalClients: clientUsers.length,
    })
  } catch (error) {
    throw toActionError(error, "dashboard overview")
  }
}

const reportsRangeSchema = z.enum(["7d", "30d", "90d", "365d", "all"])

/** Database id for browser realtime subscriptions (workspace slots differ per host). */
export async function getRealtimeDatabaseId(): Promise<string> {
  await requireUser()
  return workspaceDatabaseId()
}

/**
 * Everything the reports screen renders for one range, aggregated server-side
 * (see `lib/reports/overview.ts`). Replaces eight client collection hooks
 * polling every 30s. A payments failure degrades to
 * `paymentsAvailable: false`, matching the previous "Unavailable" cards.
 */
export async function getReportsOverview(range: ReportsRange) {
  try {
    assertInput(reportsRangeSchema, range)
    const { databases } = await createStaffClient()
    const paymentsAttempt = fetchPaymentsAttempt(databases)
    const [projects, clients, staff, expenses, invoices, quotations, tasks, paymentsResult] = await Promise.all([
      listAllDocuments<Project>(databases, C.projects, [
        Query.select(["status", "client"]), Query.orderAsc("$id"),
      ]),
      listAllDocuments<Client>(databases, C.clients, [
        Query.select(["name"]), Query.orderAsc("$id"),
      ]),
      getWorkspaceStaff(),
      listAllDocuments<Expense>(databases, C.expenses, [Query.orderDesc("$createdAt"), Query.orderDesc("$id")]),
      listAllDocuments<Invoice>(databases, C.invoices, [
        Query.select(["status", "total", "issueDate", "client"]), Query.orderAsc("$id"),
      ]),
      listAllDocuments<Quotation>(databases, C.quotations, [
        Query.select(["status", "total"]), Query.orderAsc("$id"),
      ]),
      listAllDocuments<Task>(databases, C.tasks, [
        Query.select(["status", "dueDate", "assigneeId"]), Query.orderAsc("$id"),
      ]),
      paymentsAttempt,
    ])

    return buildReportsOverview({
      projects,
      clients: clients.map(client => ({ $id: client.$id, name: client.name })),
      staff,
      expenses,
      invoices,
      quotations,
      tasks,
      payments: paymentsResult.payments.map(({ $id, amount, paymentDate, invoice }) => ({ $id, amount, paymentDate, invoice })),
      paymentsAvailable: paymentsResult.available,
    }, range)
  } catch (error) {
    throw toActionError(error, "reports overview")
  }
}

// ============================================================================
// CLIENT PORTAL — scoped queries for external client users
// ============================================================================

/** Find the client record linked to the current authenticated user */
export async function getMyClient(): Promise<Pick<Client, "$id" | "name"> & { role: ClientUserRole } | null> {
  try {
    const user = await requireUser()
    const { databases } = await createAdminClient()
    const links = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId: C.clientUsers, queries: [
      Query.equal("userId", user.$id),
      Query.limit(1),
    ] })
    if (links.rows.length === 0) return null
    const cu = links.rows[0] as unknown as ClientUser
    const clientId = relationId(cu.client)
    if (!clientId) return null
    const client = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.clients, rowId: clientId, queries: [Query.select(["name"])] })
    return { $id: client.$id, name: client.name, role: cu.role ?? "contact" }
  } catch (error) {
    if (isNotFoundError(error)) return null
    throw toActionError(error)
  }
}

/** Projects that belong to this client */
export async function getPortalProjects(): Promise<Pick<Project, "$id" | "name" | "status" | "priority" | "description" | "expectedEndDate">[]> {
  try {
    const client = await getMyClient()
    if (!client) return []
    const { databases } = await createAdminClient()
    const rows = await listAllDocuments<Pick<Project, "$id" | "name" | "status" | "priority" | "description" | "expectedEndDate">>(databases, C.projects, [
      Query.equal("client", client.$id),
      Query.notEqual("status", "draft"),
      Query.select(["name", "status", "priority", "description", "expectedEndDate"]),
      Query.orderDesc("$createdAt"), Query.orderDesc("$id"),
    ])
    return rows.map(({ $id, name, status, priority, description, expectedEndDate }) => ({ $id, name, status, priority, description, expectedEndDate }))
  } catch (error) {
    throw toActionError(error)
  }
}

/** Invoices for this client */
export async function getPortalInvoices(): Promise<Pick<Invoice, "$id" | "invoiceNumber" | "status" | "total" | "issueDate" | "dueDate">[]> {
  try {
    const client = await getMyClient()
    if (!client) return []
    const { databases } = await createAdminClient()
    const rows = await listAllDocuments<Pick<Invoice, "$id" | "invoiceNumber" | "status" | "total" | "issueDate" | "dueDate">>(databases, C.invoices, [
      Query.equal("client", client.$id),
      Query.notEqual("status", "draft"),
      Query.select(["invoiceNumber", "status", "total", "issueDate", "dueDate"]),
      Query.orderDesc("$createdAt"), Query.orderDesc("$id"),
    ])
    return rows.map(({ $id, invoiceNumber, status, total, issueDate, dueDate }) => ({ $id, invoiceNumber, status, total, issueDate, dueDate }))
  } catch (error) {
    throw toActionError(error)
  }
}

async function requirePortalClient() {
  const client = await getMyClient()
  if (!client) throw new AppError("forbidden", "This account is not linked to a client.")
  return client
}

/** Portal write actions (pay, respond to quotes) are closed to view-only links. */
async function requirePortalClientWrite() {
  const client = await requirePortalClient()
  if (client.role === "viewer") {
    throw new AppError("forbidden", "Your portal access is view-only. Contact your agency to make payments or respond to quotations.")
  }
  return client
}

/**
 * One round trip for the portal overview.
 *
 * The page used to fire five separate actions, and each one re-resolved the
 * client with its own queries. This resolves the client once and reads the three
 * collections in parallel.
 */
export async function getPortalOverview() {
  const empty = { totalInvoiced: 0, totalPaid: 0, outstanding: 0, overdue: 0 }
  try {
    const client = await getMyClient()
    if (!client) return { client: null, projects: [], invoices: [], quotations: [], financials: empty }
    const { databases } = await createAdminClient()
    const [projects, invoices, quotations] = await Promise.all([
      listAllDocuments<Project>(databases, C.projects, [
        Query.equal("client", client.$id), Query.notEqual("status", "draft"),
        Query.orderDesc("$createdAt"), Query.orderDesc("$id"),
      ]),
      listAllDocuments<Invoice>(databases, C.invoices, [
        Query.equal("client", client.$id), Query.notEqual("status", "draft"), Query.orderDesc("$id"),
      ]),
      listAllDocuments<Quotation>(databases, C.quotations, [
        Query.equal("client", client.$id), Query.notEqual("status", "draft"), Query.orderDesc("$id"),
      ]),
    ])
    const invoiceIds = invoices.map(invoice => invoice.$id)
    const payments = invoiceIds.length === 0 ? [] : await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
      Query.equal("invoice", invoiceIds), Query.orderAsc("$id"),
    ])
    const collections = summarizeCollections(invoices, payments)
    return {
      client,
      projects: projects.map(({ $id, name, status, priority, description, expectedEndDate }) => ({ $id, name, status, priority, description, expectedEndDate })),
      invoices: invoices.map(({ $id, invoiceNumber, status, total, issueDate, dueDate }) => ({ $id, invoiceNumber, status, total, issueDate, dueDate })),
      quotations: quotations.map(({ $id, quotationNumber, status, total, validUntil }) => ({ $id, quotationNumber, status, total, validUntil })),
      financials: { totalInvoiced: collections.invoiced, totalPaid: collections.collected, outstanding: collections.outstanding, overdue: collections.overdue },
    }
  } catch (error) {
    throw toActionError(error, "portal overview")
  }
}

/** Invoice with its line items, scoped to the signed-in client. */
export async function getPortalInvoiceDetail(invoiceId: string) {
  try {
    await requireUser()
    assertInput(idSchema, invoiceId)
    const client = await requirePortalClient()
    const { databases } = await createAdminClient()
    const databaseId = await workspaceDatabaseId()
    const invoice = await databases.getRow({ databaseId, tableId: C.invoices, rowId: invoiceId })
    if (relationId(invoice.client) !== client.$id || invoice.status === "draft") {
      throw new AppError("not_found")
    }
    const items = await listAllDocuments<InvoiceItem>(databases, C.invoiceItems, [
      Query.equal("invoice", invoiceId), Query.orderAsc("sortOrder"), Query.orderAsc("$id"),
    ])
    const payments = await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
      Query.equal("invoice", invoiceId), Query.orderAsc("$id"),
    ])
    // Field-pick the invoice: the portal must never receive the raw row
    // (creator id, internal relations, permissions). Paid/balance ride
    // along so the client pays the remainder, not the full total.
    return {
      invoice: {
        $id: invoice.$id,
        invoiceNumber: invoice.invoiceNumber,
        status: invoice.status,
        subtotal: invoice.subtotal,
        taxRate: invoice.taxRate,
        taxAmount: invoice.taxAmount,
        discount: invoice.discount,
        total: invoice.total,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        notes: invoice.notes,
        upiId: invoice.upiId,
      },
      items: items.map(({ description, quantity, unitPrice, amount }) => ({ description, quantity, unitPrice, amount })),
      paid: sumPaidCents(payments) / 100,
      balance: remainingCents(Number(invoice.total), payments) / 100,
    }
  } catch (error) {
    throw toActionError(error, "portal invoice")
  }
}

/** A client creating a payment link for their own issued invoice. */
export async function createPortalPaymentLink(invoiceId: string, provider: GatewayProviderId) {
  try {
    await requireUser()
    assertInput(idSchema, invoiceId)
    assertInput(gatewayProviderSchema, provider)
    const client = await requirePortalClientWrite()
    const { databases } = await createAdminClient()
    const databaseId = await workspaceDatabaseId()
    const invoice = await databases.getRow({ databaseId, tableId: C.invoices, rowId: invoiceId }) as unknown as Invoice
    if (relationId(invoice.client) !== client.$id || invoice.status === "draft") {
      throw new AppError("not_found")
    }
    const { amount } = await payableInvoiceBalance(databases as StaffDatabases, invoiceId)
    return await createPaymentLink(
      { invoiceId, invoiceNumber: invoice.invoiceNumber, amount },
      `${await siteOrigin()}/portal/invoices`,
    )
  } catch (error) {
    throw toActionError(error, "portal payment link")
  }
}

/** A client accepting or declining an issued quotation. */
export async function respondToQuotation(quotationId: string, decision: "accepted" | "rejected") {
  try {
    await requireUser()
    assertInput(idSchema, quotationId)
    if (decision !== "accepted" && decision !== "rejected") throw new AppError("invalid")
    const client = await requirePortalClientWrite()
    const { databases } = await createAdminClient()
    const databaseId = await workspaceDatabaseId()
    const quotation = await databases.getRow({ databaseId, tableId: C.quotations, rowId: quotationId })
    if (relationId(quotation.client) !== client.$id) throw new AppError("not_found")
    if (quotation.status !== "sent") {
      throw new AppError("invalid", "This quotation is no longer open for a response.")
    }
    if (quotation.validUntil && new Date(quotation.validUntil).getTime() < Date.now()) {
      throw new AppError("invalid", "This quotation has expired. Contact your agency for a fresh quotation.")
    }
    await databases.updateRow({ databaseId, tableId: C.quotations, rowId: quotationId, data: { status: decision } })
    await logActivity("updated", String(quotation.quotationNumber), "quotation", `Client ${decision} the quotation`, quotationId, quotation.projectId ? String(quotation.projectId) : null)
    revalidatePath("/portal/quotes")
    revalidatePath("/quotes")
    return { status: decision }
  } catch (error) {
    throw toActionError(error, "respond to quotation")
  }
}

/** Quotations for this client */
export async function getPortalQuotations(): Promise<Pick<Quotation, "$id" | "quotationNumber" | "status" | "total" | "validUntil">[]> {
  try {
    const client = await getMyClient()
    if (!client) return []
    const { databases } = await createAdminClient()
    const rows = await listAllDocuments<Pick<Quotation, "$id" | "quotationNumber" | "status" | "total" | "validUntil">>(databases, C.quotations, [
      Query.equal("client", client.$id),
      Query.notEqual("status", "draft"),
      Query.select(["quotationNumber", "status", "total", "validUntil"]),
      Query.orderDesc("$createdAt"), Query.orderDesc("$id"),
    ])
    return rows.map(({ $id, quotationNumber, status, total, validUntil }) => ({ $id, quotationNumber, status, total, validUntil }))
  } catch (error) {
    throw toActionError(error)
  }
}
