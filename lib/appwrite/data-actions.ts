"use server"

import { z } from "zod"
import { canChangeStaffAccess } from "@/lib/auth/access-policy"
import { plainAppwriteData } from "./plain-data"
import { listAllDocuments } from "./list"
import { withTransaction } from "./transaction"
import { ID, Query } from "node-appwrite"
import { InputFile } from "node-appwrite/file"
import { createHash } from "node:crypto"
import { createAdminClient, getLoggedInUser, siteOrigin } from "./server"
import { publicPaymentProviders, readPaymentsConfig } from "@/lib/payments/config"
import { cancelPaymentLink, createPaymentLink, initiateGatewayRefund, notifyPaymentLink } from "@/lib/payments/create"
import { batchActivePaymentLinks, stageInvoiceForPayment, syncInvoicePaymentStatus } from "@/lib/payments/record"
import type { GatewayProviderId } from "@/lib/payments/types"
import { summarizeCollections } from "@/lib/finance/collections"
import { formatLongDate, utcTodayKey } from "@/lib/dates"
import { currencyOrInr, rupeeLabel } from "@/lib/finance/money"
import { buildDashboardOverview } from "@/lib/dashboard/overview"
import { buildReportsOverview, type ReportsRange } from "@/lib/reports/overview"
import { calculateDocumentTotals, lineAmount, splitTax, stateFromGstin } from "@/lib/finance/documents"
import { assertQuotationEditable } from "@/lib/finance/quotation-state"
import {
  assertInvoiceTotalsEditable,
  assertPaymentWithinBalance,
  assertStatusTransition,
  assertTotalCoversPayments,
  paidCents as sumPaidCents,
  creditsTotalCents,
  isPastDue,
  remainingCents,
  settledCents,
  toCents,
} from "@/lib/finance/invoice-state"
import { invoiceStatusSchema } from "@/lib/validations/fields"
import { recordAction } from "@/lib/action-events"
import { documentUploadError } from "@/lib/documents/upload"
import { workspaceBucket, workspaceDatabaseId, workspaceResources } from "@/lib/workspaces/current"
import { appwriteConfig } from "./config"
import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { sendEmail } from "@/lib/email/send"
import { buildInvoiceEmail, buildPaymentReceiptEmail } from "@/lib/email/invoice-mail"
import { TERMS_VERSION } from "@/lib/legal/content"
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
  PaymentLink,
  GatewayEvent,
  TermsAcceptance,
  WorkspaceProfile,
  CreditNote,
  Contract,
  ContractAcceptance,
  DocumentTemplate,
  TemplateKind,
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
import { templateKindSchema, templateSchema, templateUpdateSchema, type TemplateInput } from "@/lib/validations/template"
import { contractDraftSchema, contractSignerSchema, type ContractDraftInput, type ContractSignerInput } from "@/lib/validations/contract"
import { creditNoteSchema, workspaceProfileSchema } from "@/lib/validations/settings"
import { extractTemplateVariables, renderTemplateText } from "@/lib/templates/render"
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

function queryField(query: string): { method: string; attribute?: string } {
  try {
    const parsed = JSON.parse(query) as { method?: unknown; attribute?: unknown }
    return { method: typeof parsed.method === "string" ? parsed.method : "", attribute: typeof parsed.attribute === "string" ? parsed.attribute : undefined }
  } catch {
    return { method: "" }
  }
}

function buildQueries(params?: ListParams): string[] {
  // Caller-supplied limit clauses are clamped too: a crafted limit(100000)
  // must not bypass the page-size ceiling just by being explicit.
  const q: string[] = (params?.queries ? [...params.queries] : []).map(query => {
    if (queryField(query).method !== "limit") return query
    try {
      const parsed = JSON.parse(query) as { values?: unknown }
      const value = Array.isArray(parsed.values) ? Number(parsed.values[0]) : NaN
      return Query.limit(Number.isFinite(value) ? Math.min(100, Math.max(1, Math.trunc(value))) : 100)
    } catch {
      return Query.limit(100)
    }
  })
  // Appwrite rejects two clauses of the same type, so never add a second limit.
  // Detect clauses by parsing the query JSON — substring matching misfires
  // when a search term happens to contain "limit"/"orderAsc".
  if (!q.some((query) => queryField(query).method === "limit")) {
    const limit = params?.limit === undefined ? 100 : Math.min(100, Math.max(1, Math.trunc(params.limit)))
    q.push(Query.limit(Number.isFinite(limit) ? limit : 100))
  }
  const offset = params?.offset
  if (offset !== undefined && Number.isFinite(offset) && offset > 0 && !q.some((query) => queryField(query).method === "offset")) {
    q.push(Query.offset(Math.trunc(offset)))
  }
  return q
}

type StaffDatabases = Awaited<ReturnType<typeof createStaffClient>>["databases"]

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
  const orders = q.map(queryField)
  if (!orders.some((o) => o.method === "orderDesc" || o.method === "orderAsc")) {
    q.push(options.fallbackOrder ?? Query.orderDesc("$createdAt"))
  }
  // Stable pagination: always end with an $id tie-breaker.
  if (!orders.some((o) => o.attribute === "$id")) q.push(Query.orderAsc("$id"))
  const res = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId, queries: q })
  return plainAppwriteData(res.rows as unknown as T[])
}

/** All rows matching equality constraints (typically one parent FK), in caller order. */
async function listByRelation<T>(databases: StaffDatabases, tableId: string, constraints: string[], orders: string[]): Promise<T[]> {
  return listAllDocuments<T>(databases, tableId, [...constraints, ...orders])
}

/** Row count for KPI stats without transferring rows. */
async function countRows(databases: StaffDatabases, tableId: string, queries: string[] = []): Promise<number> {
  const res = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId, queries: [...queries, Query.limit(1)] })
  return res.total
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

/** Assert a relation points at the expected parent (staff-side checks; portal uses not_found instead). */
function assertBelongsTo(relationValue: unknown, expectedId: string, message: string) {
  if (relationId(relationValue) !== expectedId) throw new AppError("invalid", message)
}

/** Rename an update's friendly FK field (`clientId`) to its relationship attribute (`client`). */
function relationPayload(update: Record<string, unknown>, from: string, to: string): Record<string, unknown> {
  const rest = { ...update }
  const value = rest[from]
  delete rest[from]
  return value === undefined ? rest : { ...rest, [to]: value || null }
}

/** Validate an update's FK field: explicit null is rejected when required, a present id must exist. */
async function assertUpdateRelation(databases: StaffDatabases, update: Record<string, unknown>, field: string, tableId: string, label: string, options: { transactionId?: string; requiredMessage?: string } = {}) {
  const value = update[field]
  if (value === null && options.requiredMessage) throw new AppError("invalid", options.requiredMessage)
  if (typeof value === "string" && value) await requireExistingRow(databases, tableId, value, label, options.transactionId)
}

/** The simple delete shape: fetch for the log label, delete, log, revalidate. */
async function deleteWithLog(
  databases: StaffDatabases,
  tableId: string,
  id: string,
  labelOf: (row: Record<string, unknown>) => string,
  targetType: ActivityTargetType,
  message: string,
  paths: string[],
  projectIdOf: (row: Record<string, unknown>) => string | null = () => null,
) {
  const databaseId = await workspaceDatabaseId()
  const row = await databases.getRow({ databaseId, tableId, rowId: id }) as unknown as Record<string, unknown>
  await databases.deleteRow({ databaseId, tableId, rowId: id })
  await logActivity("deleted", labelOf(row), targetType, message, id, projectIdOf(row))
  for (const path of paths) revalidatePath(path)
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

/** Single-row getter shape shared by getInvoice/getQuotation. */
async function getRowOrNull<T>(databases: StaffDatabases, tableId: string, id: string): Promise<T | null> {
  try {
    assertInput(idSchema, id)
    return plainAppwriteData((await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId, rowId: id })) as unknown as T)
  } catch (error) {
    if (isNotFoundError(error)) return null
    throw toActionError(error)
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

/**
 * Stage a write to the budget row so competing installment changes conflict.
 * Increments `version`: same-value writes do not conflict in TablesDB
 * (verified live), changed values do.
 */
async function stageBudget(databases: StaffDatabases, budget: { $id: string; totalAmount?: unknown; version?: unknown }, transactionId: string) {
  const currentVersion = typeof budget.version === "number" ? budget.version : 0
  await databases.updateRow({
    databaseId: await workspaceDatabaseId(), tableId: C.budgets, rowId: budget.$id,
    data: { totalAmount: Number(budget.totalAmount), version: currentVersion + 1 }, permissions: undefined, transactionId,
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
    const res = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId: C.roles, queries: [Query.orderAsc("name"), Query.limit(100)] })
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

/**
 * Granting access by email string alone is only safe if the account proved
 * it owns that mailbox. Enforcement is opt-in (REQUIRE_VERIFIED_EMAILS=1)
 * because projects that never sent verification mail would otherwise lock
 * out every grant; when enabled, unverified accounts cannot be granted.
 */
function assertAccountEmailVerified(account: { emailVerification?: unknown }) {
  if (process.env.REQUIRE_VERIFIED_EMAILS === "1" && account.emailVerification !== true) {
    throw new AppError("invalid", "That account's email is not verified yet. Ask them to verify their email (or use their account ID from the access page) before granting access.")
  }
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
  assertAccountEmailVerified(await users.get({ userId: targetUserId }))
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
  await users.deleteSessions(targetId).catch(error => console.error("[auth] session revocation after staff removal failed", error))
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
      const term = params.search?.trim().slice(0, 100)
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
    const [total, active, leads] = await Promise.all([
      countRows(databases, C.clients),
      countRows(databases, C.clients, [Query.equal("status", "active")]),
      countRows(databases, C.clients, [Query.equal("status", "lead")]),
    ])
    return { total, active, leads }
  } catch (error) {
    throw toActionError(error, "client stats")
  }
}


/**
 * Duplicate guard for the clients form: returns the existing client's name
 * when the email or phone already belongs to a client (creating a second
 * record splits portal access and revenue), else null. Advice only — the
 * form confirms with the user before proceeding.
 */
export async function checkClientDuplicate(data: { email?: string; phone?: string }): Promise<{ name: string } | null> {
  try {
    await requireStaff()
    const email = typeof data?.email === "string" ? data.email.trim().toLowerCase() : ""
    const phoneDigits = typeof data?.phone === "string" ? data.phone.replace(/\D/g, "").slice(-10) : ""
    if (!email && phoneDigits.length < 10) return null
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    if (email) {
      const byEmail = await databases.listRows({
        databaseId, tableId: C.clients,
        queries: [Query.equal("email", email), Query.limit(1)],
      })
      const found = byEmail.rows[0] as unknown as { name?: unknown } | undefined
      if (found) return { name: typeof found.name === "string" ? found.name : "An existing client" }
    }
    if (phoneDigits.length >= 10) {
      const byPhone = await databases.listRows({
        databaseId, tableId: C.clients,
        queries: [Query.search("phone", phoneDigits), Query.limit(5)],
      }).catch(() => ({ rows: [] as never[] }))
      const found = (byPhone.rows as unknown as { name?: unknown; phone?: unknown }[]).find(row =>
        typeof row.phone === "string" && row.phone.replace(/\D/g, "").slice(-10) === phoneDigits)
      if (found) return { name: typeof found.name === "string" ? found.name : "An existing client" }
    }
    return null
  } catch (error) {
    throw toActionError(error, "check client duplicate")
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
  state?: string
  gstin?: string
  status?: string
  leadStage?: string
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
    state: parsed.state || null,
    gstin: parsed.gstin || null,
    status: parsed.status,
    leadStage: parsed.leadStage || null,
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
    const databaseId = await workspaceDatabaseId()
    // Financial documents keep their client relation (setNull on delete), so
    // deleting a billed client would orphan invoices/quotes from the portal
    // and from client revenue. Refuse while any exist.
    for (const tableId of [C.invoices, C.quotations]) {
      const financials = await databases.listRows({
        databaseId, tableId,
        queries: [Query.equal("client", id), Query.limit(1)],
      })
      if (financials.rows.length > 0) {
        throw new AppError("invalid", "This client has invoices or quotations. Remove or reassign them before deleting the client.")
      }
    }
    await deleteWithLog(databases, C.clients, id, row => String(row.name), "client", "Client removed", ["/clients", "/dashboard"])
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
    const client = await requireExistingRow(databases, C.clients, clientId, "Client")
    assertAccountEmailVerified(await users.get({ userId: targetUserId }))
    const existing = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId: C.clientUsers, queries: [Query.equal("userId", targetUserId), Query.limit(1)] })
    if (existing.rows.length) throw new AppError("conflict", "This account already has a client link.")
    const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.clientUsers, rowId: targetUserId, data: {
      userId: targetUserId,
      role,
      client: clientId,
    } })
    await logActivity("created", String(client.name ?? clientId), "client", "Portal access granted", clientId)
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
  await users.deleteSessions(String(link.userId)).catch(error => console.error("[auth] session revocation after client removal failed", error))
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
    internalNotes: parsed.internalNotes || null,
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
    await assertUpdateRelation(databases, update, "clientId", C.clients, "Client")
    const payload = relationPayload(update, "clientId", "client")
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
    const databaseId = await workspaceDatabaseId()
    // Project deletion cascades budgets/installments/milestones but leaves
    // invoices/quotations pointing at a dead projectId. Refuse while any
    // billing documents reference it.
    for (const tableId of [C.invoices, C.quotations]) {
      const financials = await databases.listRows({
        databaseId, tableId,
        queries: [Query.equal("projectId", id), Query.limit(1)],
      })
      if (financials.rows.length > 0) {
        throw new AppError("invalid", "This project has invoices or quotations. Remove or reassign them before deleting the project.")
      }
    }
    await deleteWithLog(databases, C.projects, id, row => String(row.name), "project", "Project removed", ["/projects", "/dashboard"], () => id)
  })
}

// ============================================================================
// MILESTONES
// ============================================================================

export async function getMilestones(projectId: string): Promise<Milestone[]> {
  try {
    assertInput(idSchema, projectId)
    const { databases } = await createStaffClient()
    return await listByRelation<Milestone>(databases, C.milestones, [Query.equal("project", projectId)], [Query.orderAsc("sortOrder"), Query.orderAsc("$id")])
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
    if (update.projectId === null) throw new AppError("invalid", "Project is required.")
    const { databases } = await createStaffClient()
    await assertUpdateRelation(databases, update, "projectId", C.projects, "Project")
    const payload = relationPayload(update, "projectId", "project")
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
    return await listByRelation<Task>(databases, C.tasks, [Query.equal("projectId", projectId)], [Query.orderAsc("sortOrder"), Query.orderAsc("$id")])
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
  const { databases, users } = await createStaffClient()
  await requireExistingRow(databases, C.projects, parsed.projectId, "Project")
  if (parsed.assigneeId) {
    await users.get({ userId: parsed.assigneeId }).catch(() => {
      throw new AppError("invalid", "The assignee account does not exist.")
    })
  }
  if (parsed.milestoneId) {
    const milestone = await requireExistingRow(databases, C.milestones, parsed.milestoneId, "Milestone")
    assertBelongsTo(milestone.project, parsed.projectId, "Milestone does not belong to this project.")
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
    return await listByRelation<TaskDependency>(databases, C.taskDependencies, [Query.equal("taskId", taskId)], [Query.orderAsc("$id")])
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
    assertBelongsTo(task.projectId, String(dependsOnTask.projectId ?? ""), "Dependencies must belong to the same project.")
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
    return await listByRelation<TaskComment>(databases, C.taskComments, [Query.equal("taskId", taskId)], [Query.orderAsc("$createdAt"), Query.orderAsc("$id")])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function addTaskComment(taskId: string, content: string) {
  return mutate("add task comment", async () => {
  const user = await requireStaff()
  assertInput(idSchema, taskId)
  const parsed = assertInput(taskCommentSchema, { taskId, content })
  const { databases } = await createStaffClient()
  await requireExistingRow(databases, C.tasks, taskId, "Task")

  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.taskComments, rowId: ID.unique(), data: {
    taskId,
    userId: user.$id,
    userName: user.name,
    content: parsed.content,
  } })

  await logActivity("commented", parsed.content.substring(0, 50), "task", "Comment added", taskId)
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
    if (params?.taskId) assertInput(idSchema, params.taskId)
    if (params?.userId) assertInput(idSchema, params.userId)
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
    if (new Date(endDate).getTime() - new Date(startDate).getTime() > 366 * 24 * 60 * 60 * 1000) {
      throw new AppError("invalid", "Time log ranges are limited to one year. Narrow the range and try again.")
    }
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
  billable?: boolean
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
    billable: parsed.billable ?? true,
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
    await deleteWithLog(databases, C.timeLogs, id, row => `${row.hours}h`, "time_log", "Time log removed", ["/tasks", "/reports"])
  })
}

// ============================================================================
// BUDGETS & INSTALLMENTS
// ============================================================================

export async function getBudgets(projectId: string): Promise<Budget[]> {
  try {
    assertInput(idSchema, projectId)
    const { databases } = await createStaffClient()
    return await listByRelation<Budget>(databases, C.budgets, [Query.equal("project", projectId)], [Query.orderAsc("$id")])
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
    if (update.totalAmount === null) throw new AppError("invalid", "Total amount is required.")
    if (update.currency === null) update.currency = "INR"
    const payload = relationPayload(update, "projectId", "project")
    const doc = await withTransaction(databases, async transactionId => {
      await assertUpdateRelation(databases, update, "projectId", C.projects, "Project", { transactionId, requiredMessage: "Project is required." })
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
    // Check-then-delete inside one transaction so an installment cannot flip
    // to paid between the check and the cascading delete.
    const budget = await withTransaction(databases, async transactionId => {
      const current = await databases.getRow({ databaseId, tableId: C.budgets, rowId: id, transactionId })
      const installments = await listAllDocuments<BudgetInstallment>(databases, C.budgetInstallments, [
        Query.equal("budget", id), Query.orderAsc("$id"),
      ], transactionId)
      if (installments.some(installment => installment.status === "paid")) {
        throw new AppError("invalid", "Reverse the paid installments before deleting this budget.")
      }
      await databases.deleteRow({ databaseId, tableId: C.budgets, rowId: id, transactionId })
      return current
    })
    await logActivity("deleted", rupeeLabel(Number(budget.totalAmount)), "budget", "Budget removed", id, relationId(budget.project))
    revalidatePath("/projects")
  })
}

// ── Installments ─────────────────────────────────────────────────────────

export async function getInstallments(budgetId: string): Promise<BudgetInstallment[]> {
  try {
    assertInput(idSchema, budgetId)
    const { databases } = await createStaffClient()
    return await listByRelation<BudgetInstallment>(databases, C.budgetInstallments, [Query.equal("budget", budgetId)], [Query.orderAsc("dueDate"), Query.orderAsc("$id")])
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
    const { budgetId } = update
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
      const payload: Record<string, unknown> = relationPayload(update, "budgetId", "budget")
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
    const databaseId = await workspaceDatabaseId()
    const installment = await withTransaction(databases, async transactionId => {
      const current = await databases.getRow({ databaseId, tableId: C.budgetInstallments, rowId: id, transactionId })
      if (current.status === "paid") {
        throw new AppError("invalid", "Reverse this paid installment (mark it pending) before deleting it.")
      }
      await databases.deleteRow({ databaseId, tableId: C.budgetInstallments, rowId: id, transactionId })
      return current
    })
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
    return await listByRelation<Expense>(databases, C.expenses, [Query.equal("projectId", projectId)], [Query.orderDesc("$createdAt"), Query.orderDesc("$id")])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function createExpense(data: {
  projectId: string
  taskId?: string
  category: string
  amount: number
  gstAmount?: number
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
    assertBelongsTo(task.projectId, parsed.projectId, "Task does not belong to this project.")
  }
  if (parsed.receiptFileId) {
    const receipt = await databases.listRows({
      databaseId: await workspaceDatabaseId(), tableId: C.documents,
      queries: [Query.equal("fileId", parsed.receiptFileId), Query.limit(1)],
    })
    if (receipt.rows.length === 0) throw new AppError("invalid", "The receipt file does not exist.")
  }

  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.expenses, rowId: ID.unique(), data: {
    projectId: parsed.projectId,
    taskId: parsed.taskId || null,
    category: parsed.category,
    amount: parsed.amount,
    gstAmount: parsed.gstAmount ?? null,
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


export async function updateExpense(id: string, data: Record<string, unknown>) {
  return mutate("update expense", async () => {
    await requireStaff()
    assertInput(idSchema, id)
    // Project linkage is immutable (it is the P&L history key); the cost
    // details themselves are editable. Delete stays admin-only.
    const update = assertUpdate(expenseSchema.omit({ projectId: true }), data)
    if (Object.keys(update).length === 0) return
    const { databases } = await createStaffClient()
    const existing = await requireExistingRow(databases, C.expenses, id, "Expense") as unknown as Expense
    if (typeof update.taskId === "string" && update.taskId) {
      const task = await requireExistingRow(databases, C.tasks, update.taskId, "Task") as unknown as Task
      assertBelongsTo(task.projectId, existing.projectId, "Task does not belong to this expense's project.")
    }
    await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.expenses, rowId: id, data: update })
    await logActivity("updated", rupeeLabel(Number(update.amount ?? existing.amount)), "expense", String(update.category ?? existing.category), id)
    revalidatePath("/expenses")
    revalidatePath("/projects")
    revalidatePath("/dashboard")
  })
}

export async function deleteExpense(id: string) {
  return mutate("delete expense", async () => {
    await requireAdmin()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    await deleteWithLog(databases, C.expenses, id, row => rupeeLabel(Number(row.amount)), "expense", "Expense removed", ["/expenses", "/projects"], row => typeof row.projectId === "string" ? row.projectId : null)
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
  const { databases } = await createStaffClient()
  return getRowOrNull<Quotation>(databases, C.quotations, id)
}

// ── Document items ──────────────────────────────────────────────────────
// Shared skeleton for quotation/invoice line items. The divergent rules stay
// explicit at the call sites: quotations carry serviceId and freeze on
// accept/reject; invoices recalculate through the payment-aware path.

type DocumentItemInput = { description: string; quantity: number; unitPrice: number; serviceId?: string }

async function insertDocumentItems(databases: StaffDatabases, itemsTableId: string, parentField: string, parentId: string, items: DocumentItemInput[], transactionId: string) {
  const databaseId = await workspaceDatabaseId()
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    await databases.createRow({ databaseId, tableId: itemsTableId, rowId: ID.unique(), data: {
      [parentField]: parentId,
      ...("serviceId" in item ? { serviceId: item.serviceId || null } : {}),
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      amount: lineAmount(item.quantity, item.unitPrice),
      sortOrder: i,
    }, permissions: undefined, transactionId })
  }
}

async function insertDocumentItem(databases: StaffDatabases, itemsTableId: string, parentField: string, parentId: string, item: DocumentItemInput & { sortOrder?: number }, transactionId: string) {
  const databaseId = await workspaceDatabaseId()
  return databases.createRow({ databaseId, tableId: itemsTableId, rowId: ID.unique(), data: {
    [parentField]: parentId,
    ...("serviceId" in item ? { serviceId: item.serviceId || null } : {}),
    description: item.description,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    amount: lineAmount(item.quantity, item.unitPrice),
    sortOrder: item.sortOrder ?? 0,
  }, permissions: undefined, transactionId })
}

async function removeDocumentItem(databases: StaffDatabases, itemsTableId: string, id: string, parentField: string, hooks: {
  beforeDelete?: (parentId: string, transactionId: string) => Promise<void>
  afterDelete?: (parentId: string, transactionId: string) => Promise<void>
}) {
  const databaseId = await workspaceDatabaseId()
  await withTransaction(databases, async transactionId => {
    const item = await databases.getRow({ databaseId, tableId: itemsTableId, rowId: id, transactionId }) as unknown as Record<string, unknown>
    const parentId = relationId(item[parentField])
    if (parentId && hooks.beforeDelete) await hooks.beforeDelete(parentId, transactionId)
    await databases.deleteRow({ databaseId, tableId: itemsTableId, rowId: id, transactionId })
    if (parentId && hooks.afterDelete) await hooks.afterDelete(parentId, transactionId)
  })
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
  internalNotes?: string
}) {
  const user = await requireFinanceWrite()
  const parsed = assertInput(quotationSchema, data)
  const { databases } = await createStaffClient()
  const databaseId = await workspaceDatabaseId()
  await requireExistingRow(databases, C.clients, parsed.clientId, "Client")
  if (parsed.projectId) {
    const project = await requireExistingRow(databases, C.projects, parsed.projectId, "Project")
    assertBelongsTo(project.client, parsed.clientId, "Project does not belong to this client.")
  }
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
      internalNotes: parsed.internalNotes || null,
      createdBy: user.$id,
    }, permissions: undefined, transactionId })

    await insertDocumentItems(databases, C.quotationItems, "quotation", quotation.$id, parsed.items, transactionId)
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
  if (update.clientId === null) throw new AppError("invalid", "Client is required.")
  const { databases } = await createStaffClient()
  const databaseId = await workspaceDatabaseId()
  const doc = await withTransaction(databases, async transactionId => {
    const { clientId } = update
    const current = await databases.getRow({ databaseId, tableId: C.quotations, rowId: id, transactionId })
    const touchesAmounts = clientId !== undefined || update.projectId !== undefined || update.quotationNumber !== undefined
      || update.taxRate !== undefined || update.discount !== undefined || update.validUntil !== undefined
    if (touchesAmounts) assertQuotationEditable(String(current.status))
    await assertUpdateRelation(databases, update, "clientId", C.clients, "Client", { transactionId })
    await assertUpdateRelation(databases, update, "projectId", C.projects, "Project", { transactionId })
    if (clientId !== undefined || update.projectId !== undefined) {
      const effectiveClientId = typeof clientId === "string" && clientId ? clientId : relationId(current.client)
      const effectiveProjectId = typeof update.projectId === "string" && update.projectId
        ? update.projectId
        : update.projectId === null
          ? null
          : (typeof current.projectId === "string" ? current.projectId : null)
      if (effectiveClientId && effectiveProjectId) {
        const project = await databases.getRow({ databaseId, tableId: C.projects, rowId: effectiveProjectId, transactionId })
        assertBelongsTo(project.client, effectiveClientId, "Project does not belong to this client.")
      }
    }
    let payload = relationPayload(update, "clientId", "client")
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
    await deleteWithLog(databases, C.quotations, id, row => String(row.quotationNumber), "quotation", "Quotation removed", ["/quotes"], row => typeof row.projectId === "string" ? row.projectId : null)
  })
}

// ── Quotation Items ─────────────────────────────────────────────────────

export async function getQuotationItems(quotationId: string): Promise<QuotationItem[]> {
  try {
    assertInput(idSchema, quotationId)
    const { databases } = await createStaffClient()
    return await listByRelation<QuotationItem>(databases, C.quotationItems, [Query.equal("quotation", quotationId)], [Query.orderAsc("sortOrder"), Query.orderAsc("$id")])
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
    const parsed = assertInput(quotationItemSchema, data)
    assertInput(idSchema, quotationId)
    if (data.sortOrder !== undefined && (!Number.isInteger(data.sortOrder) || data.sortOrder < 0)) throw new AppError("invalid", "Sort order must be a nonnegative integer.")
    const { databases } = await createStaffClient()
    if (parsed.serviceId) await requireExistingRow(databases, C.services, parsed.serviceId, "Service")
    const databaseId = await workspaceDatabaseId()
    const doc = await withTransaction(databases, async transactionId => {
      const quotation = await databases.getRow({ databaseId, tableId: C.quotations, rowId: quotationId, transactionId })
      assertQuotationEditable(String(quotation.status))
      const item = await insertDocumentItem(databases, C.quotationItems, "quotation", quotationId, { ...parsed, sortOrder: data.sortOrder }, transactionId)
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
  await removeDocumentItem(databases, C.quotationItems, id, "quotation", {
    beforeDelete: async (quotationId, transactionId) => {
      const quotation = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.quotations, rowId: quotationId, transactionId })
      assertQuotationEditable(String(quotation.status))
    },
    afterDelete: async (quotationId, transactionId) => { await recalculateQuotationTotals(databases, quotationId, transactionId) },
  })
  revalidatePath("/quotes")
}

// ============================================================================
// INVOICES
// ============================================================================

export async function getInvoices(params?: ListParams & { status?: string; clientId?: string }): Promise<Invoice[]> {
  try {
    const { databases } = await createStaffClient()
    if (params?.status) assertInput(invoiceStatusSchema, params.status)
    if (params?.clientId) assertInput(idSchema, params.clientId)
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
    const [invoices, payments, credits] = await Promise.all([
      listAllDocuments<Invoice>(databases, C.invoices, [
        Query.select(["status", "total", "dueDate", "currency"]), Query.orderAsc("$id"),
      ]),
      // No Query.select here: "invoice" is a relationship column and
      // TablesDB rejects selecting relationship attributes (400).
      listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
        Query.orderAsc("$id"),
      ]),
      listAllDocuments<CreditNote>(databases, C.creditNotes, [
        Query.orderAsc("$id"),
      ]),
    ])
    const collections = summarizeCollections(invoices, payments, credits)
    return { total: invoices.length, totalInvoiced: collections.invoiced, collected: collections.collected, outstanding: collections.outstanding, overdue: collections.overdue }
  } catch (error) {
    throw toActionError(error, "invoice stats")
  }
}

export async function getInvoice(id: string): Promise<Invoice | null> {
  const { databases } = await createStaffClient()
  return getRowOrNull<Invoice>(databases, C.invoices, id)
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
  items: Array<{ serviceId?: string; description: string; quantity: number; unitPrice: number }>
  taxRate?: number
  discount?: number
  currency?: string
  issueDate: string
  dueDate: string
  notes?: string
  internalNotes?: string
}) {
  const user = await requireFinanceWrite()
  const parsed = assertInput(createInvoiceSchema, data)
  const { databases } = await createStaffClient()
  const databaseId = await workspaceDatabaseId()
  await requireExistingRow(databases, C.clients, parsed.clientId, "Client")
  if (parsed.projectId) {
    const project = await requireExistingRow(databases, C.projects, parsed.projectId, "Project")
    assertBelongsTo(project.client, parsed.clientId, "Project does not belong to this client.")
  }
  if (parsed.installmentId) {
    const installment = await requireExistingRow(databases, C.budgetInstallments, parsed.installmentId, "Installment")
    const budgetId = relationId(installment.budget)
    if (budgetId) {
      const budget = await requireExistingRow(databases, C.budgets, budgetId, "Budget")
      const budgetProjectId = relationId(budget.project)
      if (parsed.projectId && budgetProjectId && budgetProjectId !== parsed.projectId) {
        throw new AppError("invalid", "This installment belongs to a different project.")
      }
    }
    const alreadyInvoiced = await databases.listRows({
      databaseId, tableId: C.invoices,
      queries: [Query.equal("installmentId", parsed.installmentId), Query.limit(1)],
    })
    if (alreadyInvoiced.rows.length > 0) {
      throw new AppError("invalid", "This installment has already been invoiced.")
    }
  }
  for (const serviceId of new Set(parsed.items.map(item => item.serviceId).filter((id): id is string => !!id))) {
    await requireExistingRow(databases, C.services, serviceId, "Service")
  }
  if (parsed.quotationId) {
    const quotation = await requireExistingRow(databases, C.quotations, parsed.quotationId, "Quotation")
    assertBelongsTo(quotation.client, parsed.clientId, "Quotation does not belong to this client.")
    const quotationProjectId = typeof quotation.projectId === "string" ? quotation.projectId : null
    if (parsed.projectId && quotationProjectId && quotationProjectId !== parsed.projectId) {
      throw new AppError("invalid", "Quotation belongs to a different project.")
    }
  }
  const totals = calculateDocumentTotals(parsed.items, parsed.taxRate, parsed.discount)
  const taxSplit = await invoiceTaxSplit(databases, parsed.clientId, totals.taxAmount)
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
      cgstAmount: taxSplit.cgstAmount,
      sgstAmount: taxSplit.sgstAmount,
      igstAmount: taxSplit.igstAmount,
      discount: parsed.discount,
      total: totals.total,
      currency: parsed.currency,
      issueDate: parsed.issueDate,
      dueDate: parsed.dueDate,
      notes: parsed.notes || null,
      internalNotes: parsed.internalNotes || null,
      createdBy: user.$id,
    }, permissions: undefined, transactionId })

    await insertDocumentItems(databases, C.invoiceItems, "invoice", invoice.$id, parsed.items, transactionId)
    return invoice
  })

  await logActivity("created", invoiceNumber, "invoice", `${rupeeLabel(totals.total)} invoice created`, doc.$id)
  revalidatePath("/invoices")
  revalidatePath("/dashboard")
  return plainAppwriteData(doc as unknown as Invoice)
}

/** Field-picked quotation data used to prefill a new invoice draft. */
export async function getQuotationDraftSource(quotationId: string) {
  try {
    await requireStaff()
    assertInput(idSchema, quotationId)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const quotation = plainAppwriteData((await databases.getRow({ databaseId, tableId: C.quotations, rowId: quotationId })) as unknown as Quotation)
    const items = await listByRelation<QuotationItem>(databases, C.quotationItems, [Query.equal("quotation", quotationId)], [Query.orderAsc("sortOrder"), Query.orderAsc("$id")])
    return {
      clientId: relationId(quotation.client),
      projectId: typeof quotation.projectId === "string" && quotation.projectId ? quotation.projectId : null,
      quotationNumber: quotation.quotationNumber,
      taxRate: quotation.taxRate ?? 0,
      discount: quotation.discount ?? 0,
      notes: quotation.notes ?? null,
      items: items.map(item => ({
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
    }
  } catch (error) {
    throw toActionError(error)
  }
}

/** Field-picked installment data used to prefill a new invoice draft. */
export async function getInstallmentDraftSource(installmentId: string) {
  try {
    await requireStaff()
    assertInput(idSchema, installmentId)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const installment = plainAppwriteData((await databases.getRow({ databaseId, tableId: C.budgetInstallments, rowId: installmentId })) as unknown as BudgetInstallment)

    const alreadyInvoiced = await databases.listRows({
      databaseId, tableId: C.invoices,
      queries: [Query.equal("installmentId", installmentId), Query.limit(1)],
    })
    if (alreadyInvoiced.rows.length > 0) {
      throw new AppError("invalid", "This installment has already been invoiced.")
    }

    const budgetId = relationId(installment.budget)
    if (!budgetId) throw new AppError("invalid", "This installment is not linked to a budget.")
    const budget = plainAppwriteData((await databases.getRow({ databaseId, tableId: C.budgets, rowId: budgetId })) as unknown as Budget)

    const projectId = relationId(budget.project)
    if (!projectId) throw new AppError("invalid", "This installment's budget is not linked to a project.")
    const project = plainAppwriteData((await databases.getRow({ databaseId, tableId: C.projects, rowId: projectId })) as unknown as Project)

    const clientId = relationId(project.client)
    if (!clientId) throw new AppError("invalid", "This installment's project is not linked to a client.")

    const projectName = typeof project.name === "string" && project.name ? project.name : null
    return {
      clientId,
      projectId,
      installmentId,
      amount: installment.amount,
      dueDate: installment.dueDate,
      itemDescription: projectName ? `Installment toward ${projectName}` : "Installment payment",
    }
  } catch (error) {
    throw toActionError(error)
  }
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
    // Create enforces due >= issue; updates must not be able to break it.
    const effectiveDue = typeof payload.dueDate === "string" && payload.dueDate ? payload.dueDate : invoice.dueDate
    const effectiveIssue = invoice.issueDate
    if (effectiveDue && effectiveIssue && effectiveDue.slice(0, 10) < effectiveIssue.slice(0, 10)) {
      throw new AppError("invalid", "Due date must be on or after the issue date.")
    }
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
    const paidTotal = settledCents(payments) + (needsPaymentCheck ? await creditCentsForInvoice(databases, id, transactionId) : 0)
    const total = toCents(currentInvoice.total)
    if (targetStatus) {
      assertStatusTransition({ currentStatus: sourceStatus, targetStatus: targetStatus as Invoice["status"], paid: paidTotal, total })
    } else {
      assertTotalCoversPayments({ paid: paidTotal, total })
    }
    return currentInvoice
  })
  await logActivity("updated", doc.invoiceNumber, "invoice", update.status ? `Status → ${update.status}` : "Invoice updated", id)
  // Totals or cancellation changed the payable amount: stale links die here.
  if (update.status === "cancelled" || update.taxRate !== undefined || update.discount !== undefined) {
    await revokeActivePaymentLinks(databases, id).catch(() => undefined)
  }
  revalidatePath("/invoices")
  revalidatePath("/dashboard")
  return plainAppwriteData(doc as unknown as Invoice)
}

export async function deleteInvoice(id: string) {
  return mutate("delete invoice", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    // Deleting cascades to items and payments, so a paid invoice must never
    // be deletable: reverse its payments (or cancel it) first instead.
    const payments = await databases.listRows({
      databaseId: await workspaceDatabaseId(), tableId: C.invoicePayments,
      queries: [Query.equal("invoice", id), Query.limit(1)],
    })
    if (payments.rows.length > 0) {
      throw new AppError("invalid", "This invoice has recorded payments. Reverse the payments before deleting it — deleting would erase the payment history.")
    }
    // Credit notes are plain-string FKs (no cascade): deleting would orphan
    // them, and a credit-only invoice must not vanish either.
    const credits = await databases.listRows({
      databaseId: await workspaceDatabaseId(), tableId: C.creditNotes,
      queries: [Query.equal("invoiceId", id), Query.limit(1)],
    })
    if (credits.rows.length > 0) {
      throw new AppError("invalid", "This invoice has credit notes. Remove the credit notes before deleting it — deleting would corrupt the receivable history.")
    }
    await deleteWithLog(databases, C.invoices, id, row => String(row.invoiceNumber), "invoice", "Invoice removed", ["/invoices"], row => typeof row.projectId === "string" ? row.projectId : null)
  })
}

// ── Invoice Items ─────────────────────────────────────────────────────────

export async function getInvoiceItems(invoiceId: string): Promise<InvoiceItem[]> {
  try {
    assertInput(idSchema, invoiceId)
    const { databases } = await createStaffClient()
    return await listByRelation<InvoiceItem>(databases, C.invoiceItems, [Query.equal("invoice", invoiceId)], [Query.orderAsc("sortOrder"), Query.orderAsc("$id")])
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
  const creditsCents = await creditCentsForInvoice(databases, id, transactionId)
  assertTotalCoversPayments({ paid: settledCents(payments) + creditsCents, total: toCents(totals.total) })
  const taxSplit = await invoiceTaxSplit(databases, relationId(invoice.client), totals.taxAmount, transactionId)
  const updated = await databases.updateRow({ databaseId, tableId: C.invoices, rowId: id, data: { ...totals, ...taxSplit }, permissions: undefined, transactionId }) as unknown as Invoice
  await syncInvoicePaymentStatus(databases, { ...invoice, ...totals, ...taxSplit, ...updated, total: totals.total }, transactionId)
  return updated
}

export async function addInvoiceItem(invoiceId: string, data: {
  description: string
  quantity: number
  unitPrice: number
  sortOrder?: number
  serviceId?: string
}) {
  try {
    await requireFinanceWrite()
    const parsed = assertInput(invoiceItemSchema, data)
    assertInput(idSchema, invoiceId)
    if (data.sortOrder !== undefined && (!Number.isInteger(data.sortOrder) || data.sortOrder < 0)) throw new AppError("invalid", "Sort order must be a nonnegative integer.")
    const { databases } = await createStaffClient()
    if (parsed.serviceId) await requireExistingRow(databases, C.services, parsed.serviceId, "Service")
    const doc = await withTransaction(databases, async transactionId => {
      const item = await insertDocumentItem(databases, C.invoiceItems, "invoice", invoiceId, { ...parsed, sortOrder: data.sortOrder }, transactionId)
      await recalculateInvoiceTotals(databases, invoiceId, transactionId)
      return item
    })
    await revokeActivePaymentLinks(databases, invoiceId).catch(() => undefined)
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
  let affectedInvoiceId: string | null = null
  await removeDocumentItem(databases, C.invoiceItems, id, "invoice", {
    afterDelete: async (invoiceId, transactionId) => {
      affectedInvoiceId = invoiceId
      await recalculateInvoiceTotals(databases, invoiceId, transactionId)
    },
  })
  if (affectedInvoiceId) await revokeActivePaymentLinks(databases, affectedInvoiceId).catch(() => undefined)
  revalidatePath("/invoices")
}

// ── Invoice Payments ──────────────────────────────────────────────────────

export async function getWorkspacePayments() {
  try {
    const { databases } = await createStaffClient()
    const [payments, credits] = await Promise.all([
      listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
        Query.orderAsc("$id"),
      ]),
      listAllDocuments<CreditNote>(databases, C.creditNotes, [
        Query.orderAsc("$id"),
      ]),
    ])
    return {
      payments: payments.flatMap(({ $id, amount, tdsAmount, paymentDate, paymentMethod, reference, gatewayReference, invoice }) => {
        const invoiceId = relationId(invoice)
        return invoiceId ? [{ $id, amount, tdsAmount: tdsAmount ?? 0, paymentDate, paymentMethod, reference: reference ?? null, gatewayReference: gatewayReference ?? null, invoice: invoiceId }] : []
      }),
      credits: credits.map(({ $id, invoiceId, amount }) => ({ $id, invoiceId, amount })),
    }
  } catch (error) {
    throw toActionError(error, "workspace payments")
  }
}


const gatewayProviderSchema = z.literal("razorpay")

/**
 * Supersede every still-active link for an invoice: cancel at the provider
 * (best-effort) and mark locally, so at most one live link per invoice can
 * collect. Without this, staff + portal links could both be paid and the
 * second collection would have no ledger home.
 */
async function revokeActivePaymentLinks(databases: StaffDatabases, invoiceId: string) {
  const active = await listAllDocuments<{ $id: string; referenceId: string }>(databases, C.paymentLinks, [
    Query.equal("invoiceId", invoiceId), Query.equal("status", "active"), Query.orderAsc("$id"),
  ])
  for (const link of active) {
    await cancelPaymentLink(link.referenceId)
    await databases.updateRow({
      databaseId: await workspaceDatabaseId(), tableId: C.paymentLinks, rowId: link.$id,
      data: { status: "cancelled" },
    }).catch(error => console.error("[payments] failed to mark superseded link cancelled in DB", { invoiceId, linkId: link.$id, error: error instanceof Error ? error.message : "unknown" }))
  }
}

async function persistPaymentLink(databases: StaffDatabases, invoiceId: string, amount: number, channel: string, link: Awaited<ReturnType<typeof createPaymentLink>>) {
  if (!link.referenceId) return
  try {
    const rowId = ID.unique()
    await databases.createRow({
      databaseId: await workspaceDatabaseId(), tableId: C.paymentLinks, rowId,
      data: {
        invoiceId,
        provider: link.provider,
        referenceId: link.referenceId,
        amount,
        status: "active",
        channel,
        expiresAt: link.expiresAt ?? new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
        url: link.url,
      },
    })
    // Race sweep: two concurrent creates can both pass the pre-create revoke
    // (the provider call cannot join a transaction). Cancel every other
    // active row so at most one link per invoice stays collectable; the
    // webhook's balance cap remains the money-safety backstop.
    const others = await listAllDocuments<PaymentLink>(databases, C.paymentLinks, [
      Query.equal("invoiceId", invoiceId), Query.equal("status", "active"), Query.orderAsc("$id"),
    ]).catch(() => [] as PaymentLink[])
    for (const other of others) {
      if (other.$id === rowId) continue
      await cancelPaymentLink(other.referenceId)
      await databases.updateRow({
        databaseId: await workspaceDatabaseId(), tableId: C.paymentLinks, rowId: other.$id,
        data: { status: "cancelled" },
      }).catch(error => console.error("[payments] race sweep failed to cancel superseded link in DB", { invoiceId, linkId: other.$id, error: error instanceof Error ? error.message : "unknown" }))
    }
  } catch (error) {
    // The link already exists at the provider and is returned to the user;
    // a persistence failure degrades tracking, it must not lose the link.
    console.error("[payments] payment link persistence failed", { invoiceId, error: error instanceof Error ? error.message : "unknown" })
  }
}

// batchActivePaymentLinks lives in lib/payments/record.ts (shared with cron).

async function payableInvoiceBalance(databases: StaffDatabases, invoiceId: string) {
  const invoice = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.invoices, rowId: invoiceId }) as unknown as Invoice
  if (invoice.status === "draft") throw new AppError("invalid", "Send the invoice before creating a payment link.")
  if (invoice.status === "cancelled") throw new AppError("invalid", "A cancelled invoice cannot be paid.")
  if (invoice.status === "paid") throw new AppError("invalid", "This invoice is already paid.")
  const payments = await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
    Query.equal("invoice", invoiceId), Query.orderAsc("$id"),
  ])
  const remaining = remainingCents(invoice.total, payments) - await creditCentsForInvoice(databases, invoiceId)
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
    if (invoice.currency && invoice.currency !== "INR") {
      throw new AppError("invalid", "Online payments are currently INR-only. Record this payment manually or issue the invoice in INR.")
    }
    const clientId = relationId(invoice.client)
    const client = clientId
      ? await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.clients, rowId: clientId }).catch(() => null)
      : null
    await revokeActivePaymentLinks(databases, invoiceId)
    // Align link expiry to the invoice due date, capped at 30 days and
    // floored at 48h so a link minted just before the due date stays usable.
    const nowMs = Date.now()
    const dueMs = new Date(invoice.dueDate).getTime()
    const expiryMs = Math.max(
      Math.min(Number.isFinite(dueMs) ? dueMs : nowMs + 48 * 60 * 60 * 1000, nowMs + 30 * 24 * 60 * 60 * 1000),
      nowMs + 48 * 60 * 60 * 1000,
    )
    const expiresAt = new Date(expiryMs).toISOString()
    const link = await createPaymentLink(
      {
        invoiceId,
        invoiceNumber: invoice.invoiceNumber,
        amount,
        expiresAt,
        customerName: typeof client?.name === "string" ? client.name : undefined,
        customerEmail: typeof client?.email === "string" && client.email ? client.email : undefined,
        customerPhone: typeof client?.phone === "string" && client.phone ? client.phone : undefined,
        notifyCustomer: true,
      },
      `${await siteOrigin()}/invoices`,
    )
    await persistPaymentLink(databases, invoiceId, amount, "staff", link)
    await logActivity("created", invoice.invoiceNumber, "invoice", "Payment link created", invoiceId)
    return link
  })
}

const paymentLinkMediumSchema = z.enum(["sms", "email"])

/** Ask Razorpay to resend the live link notification for an invoice. */
export async function resendStaffPaymentLinkNotification(invoiceId: string, medium: "sms" | "email") {
  return mutate("resend payment link notification", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, invoiceId)
    assertInput(paymentLinkMediumSchema, medium)
    const { databases } = await createStaffClient()
    const links = await batchActivePaymentLinks(databases, [invoiceId])
    if (!links.has(invoiceId)) {
      throw new AppError("invalid", "No active payment link for this invoice. Issue one first.")
    }
    const rows = await listAllDocuments<PaymentLink>(databases, C.paymentLinks, [
      Query.equal("invoiceId", invoiceId), Query.equal("status", "active"),
      Query.orderDesc("$createdAt"), Query.orderDesc("$id"),
    ])
    const active = rows.find(row => row.url && (!row.expiresAt || new Date(row.expiresAt).getTime() > Date.now()))
    if (!active) throw new AppError("invalid", "No active payment link for this invoice. Issue one first.")
    const sent = await notifyPaymentLink(active.referenceId, medium)
    if (!sent) {
      throw new AppError("unavailable", `Razorpay could not send the ${medium === "sms" ? "SMS" : "email"} right now. Try again in a moment.`)
    }
    await logActivity("updated", active.referenceId, "invoice", `Payment link ${medium} resent`, invoiceId)
    return { sent: true, medium }
  })
}

/** Staff-initiated invoice email to the client (Razorpay already notifies via its own link SMS/email). */
export async function sendInvoiceEmail(invoiceId: string) {
  return mutate("email invoice", async () => {
    const user = await requireFinanceWrite()
    assertInput(idSchema, invoiceId)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const invoice = await databases.getRow({ databaseId, tableId: C.invoices, rowId: invoiceId }) as unknown as Invoice
    if (invoice.status === "paid" || invoice.status === "cancelled") {
      throw new AppError("invalid", invoice.status === "paid" ? "This invoice is already paid — the client has the payment receipt instead." : "A cancelled invoice cannot be emailed.")
    }
    const clientId = relationId(invoice.client)
    const client = clientId
      ? await databases.getRow({ databaseId, tableId: C.clients, rowId: clientId }).catch(() => null)
      : null
    const clientEmail = typeof client?.email === "string" && client.email.trim() ? client.email.trim() : null
    if (!clientEmail) throw new AppError("invalid", "This client has no email on record.")
    const clientName = typeof client?.name === "string" && client.name ? client.name : "there"
    const [items, payments, links] = await Promise.all([
      listAllDocuments<InvoiceItem>(databases, C.invoiceItems, [
        Query.equal("invoice", invoiceId), Query.orderAsc("sortOrder"), Query.orderAsc("$id"),
      ]),
      listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
        Query.equal("invoice", invoiceId), Query.orderAsc("$id"),
      ]),
      batchActivePaymentLinks(databases, [invoiceId]),
    ])
    const agencyName = (await workspaceResources()).name
    const creditsCents = await creditCentsForInvoice(databases, invoiceId)
    const email = buildInvoiceEmail({
      invoiceNumber: invoice.invoiceNumber,
      clientName,
      items: items.map(item => ({
        description: item.description,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
        amount: typeof item.amount === "number" ? item.amount : null,
      })),
      subtotal: Number(invoice.subtotal),
      taxRate: invoice.taxRate ?? null,
      taxAmount: invoice.taxAmount ?? null,
      cgstAmount: invoice.cgstAmount ?? null,
      sgstAmount: invoice.sgstAmount ?? null,
      igstAmount: invoice.igstAmount ?? null,
      discount: invoice.discount ?? null,
      total: Number(invoice.total),
      paid: (settledCents(payments) + creditsCents) / 100,
      balance: Math.max(0, remainingCents(Number(invoice.total), payments) - creditsCents) / 100,
      dueDate: invoice.dueDate ?? null,
      issueDate: invoice.issueDate ?? null,
      paymentLinkUrl: links.get(invoiceId)?.url ?? null,
      agencyName,
    })
    const sent = await sendEmail({ to: clientEmail, subject: email.subject, html: email.html, text: email.text, replyTo: user.email })
    if (!sent.sent) {
      throw new AppError("unavailable", "The invoice email could not be sent right now. Try again in a moment.")
    }
    await logActivity("created", invoice.invoiceNumber, "invoice", "Invoice emailed to client", invoiceId)
    return { sent: true }
  })
}

/**
 * Automatic payment receipt to the client after a manually recorded payment.
 * Best-effort only: the payment is already booked, so a missing email or a
 * mail failure must never fail `recordPayment`.
 */
async function sendPaymentReceiptBestEffort(databases: StaffDatabases, invoiceId: string, values: {
  amount: number
  tdsAmount?: number | null
  paymentDate: string
  paymentMethod: string
  reference?: string | null
}) {
  try {
    const databaseId = await workspaceDatabaseId()
    const invoice = await databases.getRow({ databaseId, tableId: C.invoices, rowId: invoiceId }).catch(() => null) as unknown as Invoice | null
    if (!invoice) return
    const clientId = relationId(invoice.client)
    const client = clientId
      ? await databases.getRow({ databaseId, tableId: C.clients, rowId: clientId }).catch(() => null)
      : null
    const clientEmail = typeof client?.email === "string" && client.email.trim() ? client.email.trim() : null
    if (!clientEmail) return
    const clientName = typeof client?.name === "string" && client.name ? client.name : "there"
    const payments = await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
      Query.equal("invoice", invoiceId), Query.orderAsc("$id"),
    ])
    const creditsCents = await creditCentsForInvoice(databases, invoiceId)
    const balanceAfter = Math.max(0, remainingCents(Number(invoice.total), payments) - creditsCents) / 100
    const statusLabel = balanceAfter <= 0 ? "paid" : settledCents(payments) + creditsCents > 0 ? "partially_paid" : invoice.status
    const email = buildPaymentReceiptEmail({
      invoiceNumber: invoice.invoiceNumber,
      clientName,
      amount: values.amount,
      tdsAmount: typeof values.tdsAmount === "number" && values.tdsAmount > 0 ? values.tdsAmount : null,
      paymentDate: values.paymentDate,
      paymentMethod: values.paymentMethod,
      reference: values.reference ?? null,
      balanceAfter,
      statusLabel,
    })
    const sent = await sendEmail({ to: clientEmail, subject: email.subject, html: email.html, text: email.text })
    if (!sent.sent) {
      console.error("[payments] client receipt email not sent", { invoiceId, reason: sent.reason })
    }
  } catch (error) {
    console.error("[payments] client receipt email failed", { invoiceId, error: error instanceof Error ? error.message : "unknown" })
  }
}

export async function recordPayment(data: {
  invoiceId: string
  amount: number
  tdsAmount?: number
  paymentDate: string
  paymentMethod: string
  reference?: string
  notes?: string
  idempotencyKey?: string
}) {
  return recordAction("record_payment", async () => {
    await requireFinanceWrite()
    const parsed = assertInput(paymentSchema, data)
    if (parsed.paymentDate.slice(0, 10) > new Date().toISOString().slice(0, 10)) {
      throw new AppError("invalid", "Payment date cannot be in the future.")
    }
    const { databases } = await createStaffClient()
    let replayedExisting = false

    const doc = await withTransaction(databases, async (transactionId) => {
      const databaseId = await workspaceDatabaseId()
      const invoice = await stageInvoiceForPayment(databases, parsed.invoiceId, transactionId)
      if (invoice.status === "cancelled") throw new AppError("invalid", "Cannot record payment on a cancelled invoice.")
      if (invoice.status === "draft") throw new AppError("invalid", "Mark the invoice as sent before recording payment.")
      const payments = await listAllDocuments<InvoicePayment>(
        databases, C.invoicePayments, [Query.equal("invoice", parsed.invoiceId), Query.orderAsc("$id")], transactionId,
      )
      // Lost-response retry of the same dialog submission: return the
      // original payment instead of booking a second one.
      const existing = parsed.idempotencyKey
        ? payments.find(payment => payment.idempotencyKey === parsed.idempotencyKey)
        : undefined
      if (existing) {
        replayedExisting = true
        return existing
      }
      const creditsCents = await creditCentsForInvoice(databases, parsed.invoiceId, transactionId)
      assertPaymentWithinBalance({ paid: settledCents(payments) + creditsCents, total: toCents(invoice.total), amount: parsed.amount + (parsed.tdsAmount ?? 0) })
      const payment = await databases.createRow({ databaseId, tableId: C.invoicePayments, rowId: ID.unique(), data: {
        invoice: parsed.invoiceId,
        amount: parsed.amount,
        tdsAmount: parsed.tdsAmount || null,
        paymentDate: parsed.paymentDate,
        paymentMethod: parsed.paymentMethod,
        reference: parsed.reference || null,
        notes: parsed.notes || null,
        idempotencyKey: parsed.idempotencyKey || null,
      }, permissions: undefined, transactionId })
      await syncInvoicePaymentStatus(databases, invoice, transactionId)
      return payment
    })

    if (!replayedExisting) {
      await logActivity("created", rupeeLabel(parsed.amount), "invoice", "Payment recorded", parsed.invoiceId)
      // Balance changed: any live link now carries a stale amount.
      await revokeActivePaymentLinks(databases, parsed.invoiceId).catch(() => undefined)
    }
    if (!replayedExisting) {
      await sendPaymentReceiptBestEffort(databases, parsed.invoiceId, {
        amount: parsed.amount,
        tdsAmount: parsed.tdsAmount ?? null,
        paymentDate: parsed.paymentDate,
        paymentMethod: parsed.paymentMethod,
        reference: parsed.reference || null,
      })
    }
    revalidatePath("/invoices")
    revalidatePath("/dashboard")
    revalidatePath("/reports")
    return plainAppwriteData(doc as unknown as InvoicePayment)
  })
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
    if (invoiceId) await revokeActivePaymentLinks(databases, invoiceId).catch(() => undefined)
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
    const rawHash = formData.get("contentHash")
    const contentHash = typeof rawHash === "string" && /^[a-f0-9]{64}$/.test(rawHash) ? rawHash : null
    const rawReplacesId = formData.get("replacesId")
    const replacesId = typeof rawReplacesId === "string" && rawReplacesId.trim() ? assertInput(idSchema, rawReplacesId.trim()) : null
    if (replacesId === id) throw new AppError("invalid", "A document cannot replace itself.")

    const { databases, storage } = await createStaffClient()
    if (replacesId) await requireExistingRow(databases, C.documents, replacesId, "Document")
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
      // Same upload id + name + size but different bytes (a corrected export
      // re-selected under a reused id) must not silently return the old file.
      if (contentHash && existing.contentHash && existing.contentHash !== contentHash) {
        throw new AppError("conflict", "This file's contents changed since the first upload attempt. Select it again to start a new upload.")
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
        contentHash,
        versionOf: replacesId,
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
    const isShared = shared.rows.some(row => row.$id !== id)
    // Row first, file second: a crash after the row delete leaves an orphan
    // blob (cheap, retry-safe), whereas file-first leaves a dangling row
    // pointing at a missing file.
    try {
      await databases.deleteRow({ databaseId, tableId, rowId: id })
    } catch (error) {
      if (isNotFoundError(error)) return
      throw error
    }
    if (!isShared) {
      try {
        await storage.deleteFile({ bucketId: await workspaceBucket(logicalBucket), fileId })
      } catch (error) {
        if (!isNotFoundError(error)) {
          console.error("[documents] orphaned file after row delete", { id, fileId, error: error instanceof Error ? error.message : "unknown" })
        }
      }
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
    return await listByRelation<DocumentLink>(databases, C.documentLinks, [Query.equal("entityType", entityType), Query.equal("entityId", entityId)], [Query.orderAsc("$id")])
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
    await deleteWithLog(databases, C.services, id, row => String(row.name), "service", "Service removed", ["/dashboard", "/services"])
  })
}

// ── Deliverables ─────────────────────────────────────────────────────────

export async function getDeliverables(serviceId: string): Promise<Deliverable[]> {
  try {
    assertInput(idSchema, serviceId)
    const { databases } = await createStaffClient()
    return await listByRelation<Deliverable>(databases, C.deliverables, [Query.equal("service", serviceId)], [Query.orderAsc("$id")])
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
  const parsed = assertInput(deliverableSchema, data)
  const { databases } = await createStaffClient()
  await requireExistingRow(databases, C.services, parsed.serviceId, "Service")
  const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.deliverables, rowId: ID.unique(), data: {
    service: parsed.serviceId,
    name: parsed.name,
    description: parsed.description || null,
    estimatedHours: parsed.estimatedHours ?? null,
  } })
  revalidatePath("/dashboard")
  revalidatePath("/services")
  return plainAppwriteData(doc)
  })
}

export async function updateDeliverable(id: string, data: Record<string, unknown>) {
  return mutate("update deliverable", async () => {
    await requireStaff()
    assertInput(idSchema, id)
    // Service linkage is immutable here: edits cover name/description/hours.
    const update = assertUpdate(deliverableSchema.omit({ serviceId: true }), data)
    if (Object.keys(update).length === 0) return
    const { databases } = await createStaffClient()
    await requireExistingRow(databases, C.deliverables, id, "Deliverable")
    await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.deliverables, rowId: id, data: update })
    revalidatePath("/dashboard")
    revalidatePath("/services")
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
  if (parsed.featuredImageId) {
    const image = await databases.listRows({
      databaseId: await workspaceDatabaseId(), tableId: C.documents,
      queries: [Query.equal("fileId", parsed.featuredImageId), Query.limit(1)],
    })
    if (image.rows.length === 0) throw new AppError("invalid", "The featured image file does not exist.")
  }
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
    await assertUpdateRelation(databases, update, "projectId", C.projects, "Project")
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
    await deleteWithLog(databases, C.caseStudies, id, row => String(row.title), "case_study", "Case study removed", ["/dashboard", "/case-studies"])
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
      listAllDocuments<Task>(databases, C.tasks, [Query.select(["status", "dueDate", "assigneeId", "projectId"]), Query.orderDesc("$createdAt"), Query.orderDesc("$id")]),
      listAllDocuments<Client>(databases, C.clients, [
        Query.select(["name"]), Query.orderAsc("$id"),
      ]),
      listAllDocuments<Expense>(databases, C.expenses, [Query.select(["amount", "projectId"]), Query.orderDesc("$createdAt"), Query.orderDesc("$id")]),
      listAllDocuments<Invoice>(databases, C.invoices, [Query.select(["status", "total", "issueDate", "dueDate", "projectId", "currency"]), Query.orderDesc("$createdAt"), Query.orderDesc("$id")]),
      listAllDocuments<Quotation>(databases, C.quotations, [Query.select(["status"]), Query.orderDesc("$createdAt"), Query.orderDesc("$id")]),
      // No Query.select here: "project" is a relationship column and
      // TablesDB rejects selecting relationship attributes (400).
      listAllDocuments<Budget>(databases, C.budgets, [
        Query.orderAsc("$id"),
      ]),
      getWorkspaceStaff(),
      listAllDocuments<ClientUser>(databases, C.clientUsers, [
        Query.select(["userId"]), Query.orderAsc("$id"),
      ]),
      paymentsAttempt,
    ])

    const openInvoiceIds = invoices
      .filter(invoice => invoice.status === "sent" || invoice.status === "partially_paid" || invoice.status === "overdue")
      .map(invoice => invoice.$id);
    const dashboardCredits = openInvoiceIds.length === 0 ? [] : await listAllDocuments<CreditNote>(databases, C.creditNotes, [
      Query.equal("invoiceId", openInvoiceIds), Query.orderAsc("$id"),
    ]);

    return buildDashboardOverview({
      projects,
      tasks,
      clients: clients.map(client => ({ $id: client.$id, name: client.name })),
      expenses,
      invoices,
      quotations,
      budgets,
      staff,
      payments: paymentsResult.payments.map(({ $id, amount, tdsAmount, paymentDate, invoice }) => ({ $id, amount, tdsAmount: tdsAmount ?? 0, paymentDate, invoice })),
      credits: dashboardCredits.map(({ $id, invoiceId, amount }) => ({ $id, invoiceId, amount })),
      paymentsAvailable: paymentsResult.available,
      portalClients: clientUsers.length,
    })
  } catch (error) {
    throw toActionError(error, "dashboard overview")
  }
}

/**
 * Operational exceptions needing a human: gateway money that could not be
 * booked (dead-lettered webhook events), agency payment links that expired
 * while still unpaid, and overdue open invoices. Data already exists in
 * `gateway_events` / `payment_links` / invoices — this surfaces it on the
 * dashboard instead of leaving it in tables and logs.
 */
export async function getAttentionItems() {
  try {
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const today = utcTodayKey()
    const nowIso = new Date().toISOString()

    const [eventsResult, expiredResult, openResult] = await Promise.all([
      databases.listRows({
        databaseId, tableId: C.gatewayEvents,
        queries: [Query.orderDesc("$createdAt"), Query.orderDesc("$id"), Query.limit(10)],
      }),
      databases.listRows({
        databaseId, tableId: C.paymentLinks,
        queries: [
          Query.equal("status", "active"),
          Query.lessThan("expiresAt", nowIso),
          Query.orderDesc("expiresAt"), Query.orderDesc("$id"), Query.limit(10),
        ],
      }),
      databases.listRows({
        databaseId, tableId: C.invoices,
        queries: [
          Query.equal("status", ["sent", "partially_paid", "overdue"]),
          Query.select(["invoiceNumber", "status", "total", "dueDate"]),
          Query.orderAsc("dueDate"), Query.orderAsc("$id"), Query.limit(100),
        ],
      }),
    ])

    const openInvoices = openResult.rows as unknown as Pick<Invoice, "$id" | "invoiceNumber" | "status" | "total" | "dueDate">[]
    const openPayments = openInvoices.length === 0 ? [] : await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
      Query.equal("invoice", openInvoices.map(invoice => invoice.$id)), Query.orderAsc("$id"),
    ])
    const openCredits = openInvoices.length === 0 ? [] : await listAllDocuments<CreditNote>(databases, C.creditNotes, [
      Query.equal("invoiceId", openInvoices.map(invoice => invoice.$id)), Query.orderAsc("$id"),
    ])
    const overdue = openInvoices
      .filter(invoice => isPastDue(invoice.dueDate, today))
      .map(invoice => ({
        invoiceId: invoice.$id,
        invoiceNumber: invoice.invoiceNumber,
        status: invoice.status,
        dueDate: invoice.dueDate,
        balance: Math.max(0, remainingCents(Number(invoice.total), openPayments.filter(p => relationId(p.invoice) === invoice.$id))
          - openCredits.filter(c => c.invoiceId === invoice.$id).reduce((sum, c) => sum + toCents(Number(c.amount ?? 0)), 0)) / 100,
      }))
      .filter(row => row.balance > 0)
      .slice(0, 10)

    const referencedIds = new Set<string>()
    for (const row of eventsResult.rows) {
      const event = row as unknown as GatewayEvent
      if (event.invoiceId) referencedIds.add(event.invoiceId)
    }
    for (const row of expiredResult.rows) {
      const link = row as unknown as PaymentLink
      if (link.invoiceId) referencedIds.add(link.invoiceId)
    }
    const numberById = new Map<string, string>()
    if (referencedIds.size > 0) {
      const referenced = await listAllDocuments<Pick<Invoice, "$id" | "invoiceNumber">>(databases, C.invoices, [
        Query.equal("$id", [...referencedIds]), Query.select(["invoiceNumber"]),
      ])
      for (const invoice of referenced) numberById.set(invoice.$id, invoice.invoiceNumber)
    }

    return {
      gatewayEvents: (eventsResult.rows as unknown as GatewayEvent[]).map(event => ({
        id: event.$id,
        eventType: event.eventType,
        reason: event.reason,
        amountCents: event.amountCents,
        invoiceId: event.invoiceId,
        invoiceNumber: event.invoiceId ? (numberById.get(event.invoiceId) ?? null) : null,
        createdAt: event.$createdAt,
      })),
      expiredLinks: (expiredResult.rows as unknown as PaymentLink[]).map(link => ({
        id: link.$id,
        invoiceId: link.invoiceId,
        invoiceNumber: numberById.get(link.invoiceId) ?? null,
        amount: link.amount,
        expiredAt: link.expiresAt,
      })),
      overdue,
    }
  } catch (error) {
    throw toActionError(error, "attention items")
  }
}

const reportsRangeSchema = z.enum(["7d", "30d", "90d", "365d", "all"])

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
    const [projects, clients, staff, expenses, invoices, quotations, tasks, paymentsResult, timeLogs] = await Promise.all([
      // No Query.select here: "client" is a relationship column (400 if selected).
      listAllDocuments<Project>(databases, C.projects, [
        Query.orderAsc("$id"),
      ]),
      listAllDocuments<Client>(databases, C.clients, [
        Query.select(["name"]), Query.orderAsc("$id"),
      ]),
      getWorkspaceStaff(),
      listAllDocuments<Expense>(databases, C.expenses, [Query.orderDesc("$createdAt"), Query.orderDesc("$id")]),
      // No Query.select here: "client" is a relationship column (400 if selected).
      listAllDocuments<Invoice>(databases, C.invoices, [
        Query.orderAsc("$id"),
      ]),
      listAllDocuments<Quotation>(databases, C.quotations, [
        Query.select(["status", "total"]), Query.orderAsc("$id"),
      ]),
      listAllDocuments<Task>(databases, C.tasks, [
        Query.select(["status", "dueDate", "assigneeId"]), Query.orderAsc("$id"),
      ]),
      paymentsAttempt,
      listAllDocuments<TimeLog>(databases, C.timeLogs, [
        Query.select(["hours", "billable", "logDate"]), Query.orderAsc("$id"),
      ]),
    ])

    const openInvoiceIds = invoices
      .filter(invoice => invoice.status === "sent" || invoice.status === "partially_paid" || invoice.status === "overdue")
      .map(invoice => invoice.$id);
    const reportCredits = openInvoiceIds.length === 0 ? [] : await listAllDocuments<CreditNote>(databases, C.creditNotes, [
      Query.equal("invoiceId", openInvoiceIds), Query.orderAsc("$id"),
    ]);

    return buildReportsOverview({
      projects,
      clients: clients.map(client => ({ $id: client.$id, name: client.name })),
      staff,
      expenses,
      invoices,
      quotations,
      tasks,
      payments: paymentsResult.payments.map(({ $id, amount, tdsAmount, paymentDate, invoice }) => ({ $id, amount, tdsAmount: tdsAmount ?? 0, paymentDate, invoice })),
      timeLogs: timeLogs.map(({ $id, hours, billable, logDate }) => ({ $id, hours, billable, logDate })),
      credits: reportCredits.map(({ $id, invoiceId, amount }) => ({ $id, invoiceId, amount })),
      paymentsAvailable: paymentsResult.available,
    }, range)
  } catch (error) {
    throw toActionError(error, "reports overview")
  }
}

type TimelineEventKind = "milestone" | "task" | "invoice" | "installment";

type TimelineEvent = {
  date: string;
  kind: TimelineEventKind;
  label: string;
  refId: string;
};

/**
 * Due-date events between two instants for the staff timeline/calendar:
 * open milestones and tasks, unpaid invoices, and pending/overdue budget
 * installments. Each collection is queried by its own dueDate column with
 * only the fields the calendar renders; finished rows are dropped here so
 * the client only groups and sorts.
 */
export async function getTimelineEvents(monthStartIso: string, monthEndIso: string): Promise<TimelineEvent[]> {
  try {
    assertInput(dateTimeSchema, monthStartIso);
    assertInput(dateTimeSchema, monthEndIso);
    const startMs = new Date(monthStartIso).getTime();
    const endMs = new Date(monthEndIso).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs >= endMs) {
      throw new AppError("invalid", "Timeline end date must be after the start date.");
    }
    if (endMs - startMs > 366 * 24 * 60 * 60 * 1000) {
      throw new AppError("invalid", "Timeline ranges are limited to one year. Narrow the range and try again.");
    }
    const { databases } = await createStaffClient();
    const [milestones, tasks, invoices, installments] = await Promise.all([
      listAllDocuments<Milestone>(databases, C.milestones, [
        Query.between("dueDate", monthStartIso, monthEndIso),
        Query.select(["name", "dueDate", "status"]),
        Query.orderAsc("dueDate"), Query.orderAsc("$id"),
      ]),
      listAllDocuments<Task>(databases, C.tasks, [
        Query.between("dueDate", monthStartIso, monthEndIso),
        Query.select(["name", "dueDate", "status"]),
        Query.orderAsc("dueDate"), Query.orderAsc("$id"),
      ]),
      listAllDocuments<Invoice>(databases, C.invoices, [
        Query.between("dueDate", monthStartIso, monthEndIso),
        Query.equal("status", ["sent", "partially_paid", "overdue"]),
        Query.select(["invoiceNumber", "dueDate", "status"]),
        Query.orderAsc("dueDate"), Query.orderAsc("$id"),
      ]),
      listAllDocuments<BudgetInstallment>(databases, C.budgetInstallments, [
        Query.between("dueDate", monthStartIso, monthEndIso),
        Query.equal("status", ["pending", "overdue"]),
        Query.select(["amount", "dueDate", "status"]),
        Query.orderAsc("dueDate"), Query.orderAsc("$id"),
      ]),
    ]);

    const events: TimelineEvent[] = [];
    for (const milestone of milestones) {
      if (!milestone.dueDate || milestone.status === "completed") continue;
      events.push({ date: milestone.dueDate.slice(0, 10), kind: "milestone", label: milestone.name, refId: milestone.$id });
    }
    for (const task of tasks) {
      if (!task.dueDate || task.status === "done" || task.status === "cancelled") continue;
      events.push({ date: task.dueDate.slice(0, 10), kind: "task", label: task.name, refId: task.$id });
    }
    for (const invoice of invoices) {
      if (!invoice.dueDate) continue;
      events.push({ date: invoice.dueDate.slice(0, 10), kind: "invoice", label: invoice.invoiceNumber, refId: invoice.$id });
    }
    for (const installment of installments) {
      if (!installment.dueDate) continue;
      events.push({ date: installment.dueDate.slice(0, 10), kind: "installment", label: `Installment ${rupeeLabel(Number(installment.amount ?? 0))}`, refId: installment.$id });
    }
    return events.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind) || a.label.localeCompare(b.label));
  } catch (error) {
    throw toActionError(error, "timeline events");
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
    await assertTermsAccepted(client)
    const { databases } = await createAdminClient()
    const rows = await listForPortalClient<Pick<Project, "$id" | "name" | "status" | "priority" | "description" | "expectedEndDate">>(databases, client.$id, C.projects, ["name", "status", "priority", "description", "expectedEndDate"], [Query.orderDesc("$createdAt"), Query.orderDesc("$id")])
    return rows.map(({ $id, name, status, priority, description, expectedEndDate }) => ({ $id, name, status, priority, description, expectedEndDate }))
  } catch (error) {
    throw toActionError(error)
  }
}

/** Invoices for this client, with the agency-issued payment link when one is live (`paymentUrl`). */
export async function getPortalInvoices() {
  try {
    const client = await getMyClient()
    if (!client) return []
    await assertTermsAccepted(client)
    const { databases } = await createAdminClient()
    const rows = await listForPortalClient<Pick<Invoice, "$id" | "invoiceNumber" | "status" | "total" | "issueDate" | "dueDate" | "currency">>(databases, client.$id, C.invoices, ["invoiceNumber", "status", "total", "issueDate", "dueDate", "currency"], [Query.orderDesc("$createdAt"), Query.orderDesc("$id")])
    const links = await batchActivePaymentLinks(databases as StaffDatabases, rows.map(row => row.$id))
    const rowIds = rows.map(row => row.$id)
    const [rowPayments, rowCredits] = rowIds.length === 0 ? [[], []] : await Promise.all([
      listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
        Query.equal("invoice", rowIds), Query.orderAsc("$id"),
      ]),
      listAllDocuments<CreditNote>(databases, C.creditNotes, [
        Query.equal("invoiceId", rowIds), Query.orderAsc("$id"),
      ]),
    ])
    return rows.map(({ $id, invoiceNumber, status, total, issueDate, dueDate, currency }) => {
      const link = links.get($id)
      const remaining = remainingCents(Number(total), rowPayments.filter(p => relationId(p.invoice) === $id))
        - rowCredits.filter(c => c.invoiceId === $id).reduce((sum, c) => sum + toCents(Number(c.amount ?? 0)), 0)
      return {
        $id, invoiceNumber, status, total, issueDate, dueDate, currency: currencyOrInr(currency),
        // Stale links (amount no longer equals the live balance) stay hidden.
        paymentUrl: link && remaining > 0 && toCents(link.amount) === remaining ? link.url : null,
      }
    })
  } catch (error) {
    throw toActionError(error)
  }
}

/**
 * Terms acceptance is enforced HERE, in the shared portal choke point, not
 * just in the layout gate: server actions are public endpoints, so a client
 * who never accepted must not reach portal data by calling actions directly.
 * (getMyPortalTermsStatus/acceptMyTerms deliberately bypass this — they are
 * how acceptance happens.)
 */
async function assertTermsAccepted(client: { $id: string }): Promise<void> {
  const user = await requireUser()
  const existing = await findMyTermsAcceptance(client.$id, user.$id)
  if (!existing) {
    throw new AppError("forbidden", "Please accept the current terms in the portal to continue.")
  }
}

async function requirePortalClient() {
  const client = await getMyClient()
  if (!client) throw new AppError("forbidden", "This account is not linked to a client.")
  await assertTermsAccepted(client)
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

/** Own-client rows only: linked client, never drafts. Fields empty = full rows. */
async function listForPortalClient<T>(databases: StaffDatabases, clientId: string, tableId: string, fields: string[], orders: string[]): Promise<T[]> {
  return listAllDocuments<T>(databases, tableId, [
    Query.equal("client", clientId), Query.notEqual("status", "draft"),
    ...(fields.length ? [Query.select(fields)] : []), ...orders,
  ])
}

/** Fetch an invoice the signed-in client may see (or pay), else not_found — no existence leak. */
async function requirePortalInvoice(invoiceId: string, write = false) {
  const client = write ? await requirePortalClientWrite() : await requirePortalClient()
  const { databases } = await createAdminClient()
  const invoice = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.invoices, rowId: invoiceId }) as unknown as Invoice
  if (relationId(invoice.client) !== client.$id || invoice.status === "draft") throw new AppError("not_found")
  return { invoice, databases }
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
    await assertTermsAccepted(client)
    const { databases } = await createAdminClient()
    const [projects, invoices, quotations] = await Promise.all([
      listForPortalClient<Project>(databases, client.$id, C.projects, [], [Query.orderDesc("$createdAt"), Query.orderDesc("$id")]),
      listForPortalClient<Invoice>(databases, client.$id, C.invoices, [], [Query.orderDesc("$id")]),
      listForPortalClient<Quotation>(databases, client.$id, C.quotations, [], [Query.orderDesc("$id")]),
    ])
    const invoiceIds = invoices.map(invoice => invoice.$id)
    const [payments, credits] = invoiceIds.length === 0 ? [[], []] : await Promise.all([
      listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
        Query.equal("invoice", invoiceIds), Query.orderAsc("$id"),
      ]),
      listAllDocuments<CreditNote>(databases, C.creditNotes, [
        Query.equal("invoiceId", invoiceIds), Query.orderAsc("$id"),
      ]),
    ])
    const collections = summarizeCollections(invoices, payments, credits)
    const links = await batchActivePaymentLinks(databases as StaffDatabases, invoiceIds)
    // A stored link whose amount no longer matches the live balance is
    // stale (a payment/credit landed after issuance): never surface it.
    const liveLinkFor = (invoice: Invoice) => {
      const link = links.get(invoice.$id)
      if (!link) return null
      const remaining = remainingCents(Number(invoice.total), payments.filter(p => relationId(p.invoice) === invoice.$id))
        - credits.filter(c => c.invoiceId === invoice.$id).reduce((sum, c) => sum + toCents(Number(c.amount ?? 0)), 0)
      return toCents(link.amount) === remaining && remaining > 0 ? link.url : null
    }
    return {
      client,
      projects: projects.map(({ $id, name, status, priority, description, expectedEndDate }) => ({ $id, name, status, priority, description, expectedEndDate })),
      invoices: invoices.map(invoice => ({
        $id: invoice.$id, invoiceNumber: invoice.invoiceNumber, status: invoice.status, total: invoice.total, issueDate: invoice.issueDate, dueDate: invoice.dueDate,
        paymentUrl: liveLinkFor(invoice),
      })),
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
    const { invoice, databases } = await requirePortalInvoice(invoiceId)
    const items = await listAllDocuments<InvoiceItem>(databases, C.invoiceItems, [
      Query.equal("invoice", invoiceId), Query.orderAsc("sortOrder"), Query.orderAsc("$id"),
    ])
    const payments = await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
      Query.equal("invoice", invoiceId), Query.orderAsc("$id"),
    ])
    const links = await batchActivePaymentLinks(databases as StaffDatabases, [invoiceId])
    const credits = await listAllDocuments<CreditNote>(databases, C.creditNotes, [
      Query.equal("invoiceId", invoiceId), Query.orderAsc("$createdAt"), Query.orderAsc("$id"),
    ])
    const creditsCents = creditsTotalCents(credits)
    const balance = Math.max(0, remainingCents(Number(invoice.total), payments) - creditsCents) / 100
    const totalTds = payments.reduce((sum, payment) => {
      const tds = Number(payment.tdsAmount ?? 0)
      return sum + toCents(Number.isFinite(tds) ? tds : 0)
    }, 0)
    // Field-pick the invoice: the portal must never receive the raw row
    // (creator id, internal relations, permissions). Paid/balance ride
    // along so the client pays the remainder, not the full total. The
    // payment link is the agency-issued one (null until the agency sends it).
    return {
      paymentLink: balance > 0 && invoice.status !== "cancelled" && links.get(invoiceId) && toCents(links.get(invoiceId)!.amount) === toCents(balance)
        ? links.get(invoiceId)!
        : null,
      invoice: {
        $id: invoice.$id,
        invoiceNumber: invoice.invoiceNumber,
        status: invoice.status,
        subtotal: invoice.subtotal,
        taxRate: invoice.taxRate,
        taxAmount: invoice.taxAmount,
        cgstAmount: invoice.cgstAmount,
        sgstAmount: invoice.sgstAmount,
        igstAmount: invoice.igstAmount,
        discount: invoice.discount,
        total: invoice.total,
        currency: invoice.currency ?? null,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        notes: invoice.notes,
      },
      items: items.map(({ description, quantity, unitPrice, amount }) => ({ description, quantity, unitPrice, amount })),
      payments: [...payments]
        .sort((a, b) => b.$createdAt.localeCompare(a.$createdAt) || b.$id.localeCompare(a.$id))
        .map(({ $id, amount, tdsAmount, paymentDate, paymentMethod, reference }) => ({ $id, amount, tdsAmount, paymentDate, paymentMethod, reference })),
      paid: sumPaidCents(payments) / 100,
      tds: totalTds / 100,
      creditsTotal: creditsCents / 100,
      balance,
    }
  } catch (error) {
    throw toActionError(error, "portal invoice")
  }
}

/** Agency display block for client-facing sheets: legal name (env fallback) + GST/contact lines from the workspace profile. */
async function loadAgencyDisplay(databases: Awaited<ReturnType<typeof createAdminClient>>["databases"]) {
  const profile = await databases.getRow({
    databaseId: await workspaceDatabaseId(), tableId: C.workspaceProfile, rowId: WORKSPACE_PROFILE_ID,
  }).catch(() => null) as unknown as WorkspaceProfile | null
  const agencyName = (typeof profile?.legalName === "string" && profile.legalName.trim())
    || process.env.ZOS_WORKSPACE_NAME?.trim()
    || "Zocav"
  return {
    agencyName,
    agency: {
      gstin: profile?.gstin ?? null,
      address: profile?.address ?? null,
      email: profile?.email ?? null,
      phone: profile?.phone ?? null,
    },
  }
}

/** Everything the portal printable invoice sheet renders, scoped to the client's own invoice. */
export async function getPortalInvoicePrintData(invoiceId: string) {
  try {
    await requireUser()
    assertInput(idSchema, invoiceId)
    const { invoice, databases } = await requirePortalInvoice(invoiceId)
    const databaseId = await workspaceDatabaseId()
    // requirePortalInvoice already proved relationId(invoice.client) is the
    // signed-in client's id, so this cast cannot be null in practice.
    const clientId = relationId(invoice.client) as string
    const [clientRow, items, payments, credits, links] = await Promise.all([
      databases.getRow({ databaseId, tableId: C.clients, rowId: clientId }).catch(() => null) as Promise<Client | null>,
      listAllDocuments<InvoiceItem>(databases, C.invoiceItems, [
        Query.equal("invoice", invoiceId), Query.orderAsc("sortOrder"), Query.orderAsc("$id"),
      ]),
      listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
        Query.equal("invoice", invoiceId), Query.orderAsc("$id"),
      ]),
      listAllDocuments<CreditNote>(databases, C.creditNotes, [
        Query.equal("invoiceId", invoiceId), Query.orderAsc("$createdAt"), Query.orderAsc("$id"),
      ]),
      batchActivePaymentLinks(databases as StaffDatabases, [invoiceId]),
    ])
    const creditsCents = creditsTotalCents(credits)
    const balance = Math.max(0, remainingCents(Number(invoice.total), payments) - creditsCents) / 100
    const paid = (settledCents(payments) + creditsCents) / 100
    const { agencyName, agency } = await loadAgencyDisplay(databases)
    const link = links.get(invoiceId)
    return {
      agencyName,
      agency,
      client: {
        name: clientRow?.name ?? "",
        address: clientRow?.address ?? null,
        email: clientRow?.email ?? null,
        phone: clientRow?.phone ?? null,
        gstin: clientRow?.gstin ?? null,
      },
      invoice: {
        $id: invoice.$id,
        invoiceNumber: invoice.invoiceNumber,
        status: invoice.status,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        subtotal: invoice.subtotal,
        taxRate: invoice.taxRate,
        taxAmount: invoice.taxAmount,
        cgstAmount: invoice.cgstAmount,
        sgstAmount: invoice.sgstAmount,
        igstAmount: invoice.igstAmount,
        discount: invoice.discount,
        total: invoice.total,
        currency: invoice.currency ?? null,
        notes: invoice.notes,
      },
      items: items.map(({ description, quantity, unitPrice, amount }) => ({ description, quantity, unitPrice, amount })),
      paid,
      balance,
      paymentLinkUrl: balance > 0 && invoice.status !== "cancelled" && link && toCents(link.amount) === toCents(balance) ? link.url : null,
    }
  } catch (error) {
    throw toActionError(error, "portal invoice print")
  }
}

/** One payment's receipt data for the portal printable receipt, scoped to the client's own invoice. */
export async function getPortalPaymentReceipt(paymentId: string) {
  try {
    await requireUser()
    assertInput(idSchema, paymentId)
    const client = await requirePortalClient()
    const { databases } = await createAdminClient()
    const databaseId = await workspaceDatabaseId()
    let payment: InvoicePayment
    try {
      payment = await databases.getRow({ databaseId, tableId: C.invoicePayments, rowId: paymentId }) as unknown as InvoicePayment
    } catch (error) {
      if (isNotFoundError(error)) throw new AppError("not_found")
      throw error
    }
    const invoiceId = relationId(payment.invoice)
    if (!invoiceId) throw new AppError("not_found")
    const { invoice } = await requirePortalInvoice(invoiceId)
    const clientId = relationId(invoice.client) as string
    const [clientRow, credits] = await Promise.all([
      databases.getRow({ databaseId, tableId: C.clients, rowId: clientId }).catch(() => null) as Promise<Client | null>,
      listAllDocuments<CreditNote>(databases, C.creditNotes, [
        Query.equal("invoiceId", invoiceId), Query.orderAsc("$createdAt"), Query.orderAsc("$id"),
      ]),
    ])
    // Current balance across the whole invoice (all payments + credits) —
    // labelled as current balance, not a backdated running balance.
    const allPayments = await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
      Query.equal("invoice", invoiceId), Query.orderAsc("$id"),
    ])
    const creditsCents = creditsTotalCents(credits)
    const balance = Math.max(0, remainingCents(Number(invoice.total), allPayments) - creditsCents) / 100
    const { agencyName, agency } = await loadAgencyDisplay(databases)
    return {
      agencyName,
      agency,
      client: {
        name: clientRow?.name ?? client.name,
        email: clientRow?.email ?? null,
      },
      invoice: {
        $id: invoice.$id,
        invoiceNumber: invoice.invoiceNumber,
        status: invoice.status,
        total: invoice.total,
        currency: invoice.currency ?? null,
      },
      payment: {
        $id: payment.$id,
        amount: payment.amount,
        tdsAmount: payment.tdsAmount ?? null,
        paymentDate: payment.paymentDate,
        paymentMethod: payment.paymentMethod,
        reference: payment.reference ?? null,
      },
      balance,
      clientId: client.$id,
    }
  } catch (error) {
    throw toActionError(error, "portal payment receipt")
  }
}

/**
 * Payment initiation is agency-controlled: the portal never mints a link.
 * This returns the agency-issued active link for the client's own invoice
 * (staff create it when sending the invoice), or explains that the agency
 * has not issued one yet. Kept under its historical name for callers.
 */
export async function createPortalPaymentLink(invoiceId: string, provider: GatewayProviderId) {
  try {
    await requireUser()
    assertInput(idSchema, invoiceId)
    assertInput(gatewayProviderSchema, provider)
    await requirePortalInvoice(invoiceId, true)
    const { databases } = await createAdminClient()
    await payableInvoiceBalance(databases as StaffDatabases, invoiceId)
    const links = await batchActivePaymentLinks(databases as StaffDatabases, [invoiceId])
    const active = links.get(invoiceId)
    if (!active) {
      throw new AppError("invalid", "Your agency has not issued a payment link for this invoice yet. Payment links are sent by your agency — contact them if you would like to pay now.")
    }
    return { provider: "razorpay" as const, url: active.url, referenceId: "", expiresAt: active.expiresAt }
  } catch (error) {
    throw toActionError(error, "portal payment link")
  }
}

/** Existing acceptance row for the current terms version, if any. */
async function findMyTermsAcceptance(clientId: string, userId: string): Promise<TermsAcceptance | null> {
  const { databases } = await createAdminClient()
  const rows = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId: C.termsAcceptances, queries: [
    Query.equal("clientId", clientId),
    Query.equal("userId", userId),
    Query.equal("termsVersion", TERMS_VERSION),
    Query.limit(1),
  ] })
  return rows.rows.length ? (rows.rows[0] as unknown as TermsAcceptance) : null
}

/** Whether the signed-in portal user has accepted the current terms version. */
export async function getMyPortalTermsStatus() {
  try {
    const user = await requireUser()
    const client = await getMyClient()
    if (!client) return { accepted: true }
    const existing = await findMyTermsAcceptance(client.$id, user.$id)
    return { accepted: existing !== null, version: TERMS_VERSION }
  } catch (error) {
    throw toActionError(error, "portal terms status")
  }
}

/** Record the signed-in portal user's acceptance of the current terms version. */
export async function acceptMyTerms() {
  try {
    const user = await requireUser()
    const client = await getMyClient()
    if (!client) throw new AppError("forbidden", "This account is not linked to a client.")
    if (await findMyTermsAcceptance(client.$id, user.$id)) return { success: true }
    const acceptedAt = new Date().toISOString()
    const requestHeaders = await headers()
    const ipAddress = (requestHeaders.get("x-real-ip") || requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || null)?.slice(0, 45) ?? null
    const userAgent = requestHeaders.get("user-agent")?.slice(0, 500) ?? null
    const { databases } = await createAdminClient()
    await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.termsAcceptances, rowId: ID.unique(), data: {
      clientId: client.$id,
      userId: user.$id,
      userEmail: user.email,
      termsVersion: TERMS_VERSION,
      ipAddress,
      userAgent,
      acceptedAt,
    } })
    try {
      const acceptedDate = formatLongDate(acceptedAt)
      const text = `You accepted ZOS Terms v${TERMS_VERSION} on ${acceptedDate}.`
      await sendEmail({
        to: user.email,
        subject: text,
        text,
        html: `<p style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;line-height:1.6">${text}</p>`,
      })
    } catch (error) {
      console.error("[portal] terms acceptance email could not be sent", error)
    }
    return { success: true }
  } catch (error) {
    throw toActionError(error, "accept portal terms")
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
    // Read-check-write inside one transaction: two client contacts responding
    // at once must not both succeed with contradictory outcomes.
    const quotation = await withTransaction(databases, async transactionId => {
      const current = await databases.getRow({ databaseId, tableId: C.quotations, rowId: quotationId, transactionId })
      if (relationId(current.client) !== client.$id) throw new AppError("not_found")
      if (current.status !== "sent") {
        throw new AppError("invalid", "This quotation is no longer open for a response.")
      }
      if (current.validUntil && new Date(current.validUntil).getTime() < Date.now()) {
        throw new AppError("invalid", "This quotation has expired. Contact your agency for a fresh quotation.")
      }
      await databases.updateRow({ databaseId, tableId: C.quotations, rowId: quotationId, data: { status: decision }, transactionId })
      return current
    })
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
    await assertTermsAccepted(client)
    const { databases } = await createAdminClient()
    const rows = await listForPortalClient<Pick<Quotation, "$id" | "quotationNumber" | "status" | "total" | "validUntil">>(databases, client.$id, C.quotations, ["quotationNumber", "status", "total", "validUntil"], [Query.orderDesc("$createdAt"), Query.orderDesc("$id")])
    return rows.map(({ $id, quotationNumber, status, total, validUntil }) => ({ $id, quotationNumber, status, total, validUntil }))
  } catch (error) {
    throw toActionError(error)
  }
}

// ============================================================================
// TEMPLATES
// ============================================================================

// activities.targetType has no "template" value yet; logActivity swallows the
// rejected write, so template activity logging starts working as soon as the
// enum gains it (schema.ts activities + types.ts ActivityTargetType).
const templateActivityTargetType = "template" as ActivityTargetType

export async function getTemplates(kind?: TemplateKind): Promise<DocumentTemplate[]> {
  try {
    await requireStaff()
    if (kind !== undefined) assertInput(templateKindSchema, kind)
    const { databases } = await createStaffClient()
    const constraints = kind ? [Query.equal("kind", kind)] : []
    return await listByRelation<DocumentTemplate>(databases, C.templates, constraints, [Query.orderAsc("kind"), Query.orderAsc("name")])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function createTemplate(data: TemplateInput) {
  return mutate("create template", async () => {
    await requireAdmin()
    const parsed = assertInput(templateSchema, data)
    const { databases } = await createStaffClient()
    const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.templates, rowId: ID.unique(), data: {
      kind: parsed.kind,
      name: parsed.name,
      description: parsed.description || null,
      body: parsed.body,
    } })
    await logActivity("created", parsed.name, templateActivityTargetType, "Template created", doc.$id)
    revalidatePath("/templates")
    return plainAppwriteData(doc as unknown as DocumentTemplate)
  })
}

export async function updateTemplate(id: string, data: Record<string, unknown>) {
  return mutate("update template", async () => {
    await requireAdmin()
    assertInput(idSchema, id)
    const update = assertUpdate(templateUpdateSchema, data)
    const { databases } = await createStaffClient()
    const doc = await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.templates, rowId: id, data: update })
    await logActivity("updated", String(doc.name), templateActivityTargetType, "Template updated", id)
    revalidatePath("/templates")
    return plainAppwriteData(doc as unknown as DocumentTemplate)
  })
}

export async function deleteTemplate(id: string) {
  return mutate("delete template", async () => {
    await requireAdmin()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    await deleteWithLog(databases, C.templates, id, row => String(row.name), templateActivityTargetType, "Template deleted", ["/templates"])
  })
}

// ============================================================================
// PORTAL PROJECT DETAIL, DOCUMENTS, MILESTONE APPROVAL & COMMENTS
// ============================================================================

type PortalCommentRow = {
  $id: string
  $createdAt: string
  projectId: string
  clientId: string
  userId: string
  userName: string
  authorType: "client" | "staff"
  body: string
}

const portalCommentBodySchema = z.string().trim().min(1).max(2000)

/** Portal project the signed-in client owns, else not_found (no existence leak). */
async function requirePortalProjectRow(projectId: string, write = false) {
  const client = write ? await requirePortalClientWrite() : await requirePortalClient()
  const { databases } = await createAdminClient()
  let project: Project
  try {
    project = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.projects, rowId: projectId }) as unknown as Project
  } catch (error) {
    if (isNotFoundError(error)) throw new AppError("not_found")
    throw error
  }
  if (relationId(project.client) !== client.$id) throw new AppError("not_found")
  return { client, project, databases: databases as StaffDatabases }
}

function pickPortalDocument(doc: AMSDocument) {
  return { $id: doc.$id, name: doc.name, mimeType: doc.mimeType ?? null, size: doc.size ?? null, $createdAt: doc.$createdAt }
}

async function fetchDocumentsById(databases: StaffDatabases, ids: string[]) {
  const databaseId = await workspaceDatabaseId()
  const rows = await Promise.all(ids.map(async id => {
    try {
      const row = await databases.getRow({ databaseId, tableId: C.documents, rowId: id })
      return plainAppwriteData(row as unknown as AMSDocument)
    } catch (error) {
      if (isNotFoundError(error)) return null
      throw error
    }
  }))
  return rows.filter((row): row is AMSDocument => row !== null)
    .sort((a, b) => a.$createdAt.localeCompare(b.$createdAt) || a.$id.localeCompare(b.$id))
}

/** Documents linked to this project or directly to its client, deduped. */
async function fetchPortalProjectDocuments(databases: StaffDatabases, projectId: string, clientId: string) {
  const [projectLinks, clientLinks] = await Promise.all([
    listAllDocuments<DocumentLink>(databases, C.documentLinks, [
      Query.equal("entityType", "project"), Query.equal("entityId", projectId), Query.orderAsc("$id"),
    ]),
    listAllDocuments<DocumentLink>(databases, C.documentLinks, [
      Query.equal("entityType", "client"), Query.equal("entityId", clientId), Query.orderAsc("$id"),
    ]),
  ])
  const ids = [...new Set(
    [...projectLinks, ...clientLinks]
      .map(link => relationId(link.document))
      .filter((id): id is string => id !== null),
  )]
  const docs = ids.length ? await fetchDocumentsById(databases, ids) : []
  return docs.map(pickPortalDocument)
}

function pickPortalComment(row: PortalCommentRow) {
  return {
    $id: row.$id,
    $createdAt: row.$createdAt,
    projectId: row.projectId,
    userName: row.userName,
    authorType: row.authorType,
    body: row.body,
  }
}

function pickStaffComment(row: PortalCommentRow) {
  return {
    $id: row.$id,
    $createdAt: row.$createdAt,
    projectId: row.projectId,
    clientId: row.clientId,
    userId: row.userId,
    userName: row.userName,
    authorType: row.authorType,
    body: row.body,
  }
}

export async function getPortalProjectDetail(projectId: string) {
  try {
    await requireUser()
    assertInput(idSchema, projectId)
    const { client, project, databases } = await requirePortalProjectRow(projectId)
    const [milestones, documents, tasks] = await Promise.all([
      listAllDocuments<Milestone>(databases, C.milestones, [
        Query.equal("project", projectId), Query.orderAsc("sortOrder"), Query.orderAsc("$id"),
      ]),
      fetchPortalProjectDocuments(databases, projectId, client.$id),
      // Client-visible progress only: name/status/due date/assignee — task
      // descriptions and internal fields never leave the staff side.
      listAllDocuments<Task>(databases, C.tasks, [
        Query.equal("projectId", projectId), Query.notEqual("status", "cancelled"),
        Query.orderAsc("dueDate"), Query.orderAsc("$id"),
      ]),
    ])
    const assigneeIds = [...new Set(tasks.map(task => task.assigneeId).filter((id): id is string => !!id))]
    const assigneeNameById = new Map<string, string>()
    if (assigneeIds.length > 0) {
      try {
        const { users } = await createAdminClient()
        const found = await users.list({ queries: [Query.equal("$id", assigneeIds), Query.limit(100)] })
        for (const user of found.users) assigneeNameById.set(user.$id, user.name || user.email)
      } catch {
        // Assignee names are best-effort decoration; tasks still list without them.
      }
    }
    const done = milestones.filter(milestone => milestone.status === "completed").length
    return {
      project: {
        $id: project.$id,
        name: project.name,
        status: project.status,
        priority: project.priority,
        description: project.description ?? null,
        expectedEndDate: project.expectedEndDate ?? null,
      },
      milestones: milestones.map(milestone => ({
        $id: milestone.$id,
        name: milestone.name,
        status: milestone.status,
        dueDate: milestone.dueDate ?? null,
        sortOrder: milestone.sortOrder,
        clientApprovedAt: milestone.clientApprovedAt ?? null,
      })),
      documents,
      tasks: tasks.map(task => ({
        $id: task.$id,
        name: task.name,
        status: task.status,
        dueDate: task.dueDate ?? null,
        milestoneId: task.milestoneId ?? null,
        assigneeName: task.assigneeId ? (assigneeNameById.get(task.assigneeId) ?? null) : null,
      })),
      progress: { done, total: milestones.length },
    }
  } catch (error) {
    throw toActionError(error, "portal project detail")
  }
}

export async function approvePortalMilestone(milestoneId: string) {
  try {
    const user = await requireUser()
    assertInput(idSchema, milestoneId)
    const client = await requirePortalClientWrite()
    const { databases } = await createAdminClient()
    const databaseId = await workspaceDatabaseId()
    let milestone: Milestone
    try {
      milestone = await databases.getRow({ databaseId, tableId: C.milestones, rowId: milestoneId }) as unknown as Milestone
    } catch (error) {
      if (isNotFoundError(error)) throw new AppError("not_found")
      throw error
    }
    const projectId = relationId(milestone.project)
    if (!projectId) throw new AppError("not_found")
    let project: Project
    try {
      project = await databases.getRow({ databaseId, tableId: C.projects, rowId: projectId }) as unknown as Project
    } catch (error) {
      if (isNotFoundError(error)) throw new AppError("not_found")
      throw error
    }
    if (relationId(project.client) !== client.$id) throw new AppError("not_found")
    if (milestone.clientApprovedAt) return { approved: true }
    await databases.updateRow({
      databaseId, tableId: C.milestones, rowId: milestoneId,
      data: { clientApprovedAt: new Date().toISOString(), clientApprovedBy: user.$id },
    })
    await logActivity("updated", milestone.name, "milestone", "Client approved milestone", milestoneId, projectId)
    revalidatePath("/portal/projects")
    revalidatePath("/projects")
    revalidatePath("/milestones")
    return { approved: true }
  } catch (error) {
    throw toActionError(error, "approve portal milestone")
  }
}

export async function getPortalProjectDocuments(projectId: string) {
  try {
    await requireUser()
    assertInput(idSchema, projectId)
    const { client, databases } = await requirePortalProjectRow(projectId)
    return await fetchPortalProjectDocuments(databases, projectId, client.$id)
  } catch (error) {
    throw toActionError(error, "portal project documents")
  }
}

export async function createPortalDocumentDownloadUrl(documentId: string) {
  try {
    await requireUser()
    assertInput(idSchema, documentId)
    const client = await requirePortalClient()
    const { databases, tokens } = await createAdminClient()
    const databaseId = await workspaceDatabaseId()
    const links = await listAllDocuments<DocumentLink>(databases as StaffDatabases, C.documentLinks, [
      Query.equal("document", documentId), Query.orderAsc("$id"),
    ])
    let allowed = links.some(link => link.entityType === "client" && link.entityId === client.$id)
    if (!allowed && links.some(link => link.entityType === "project")) {
      for (const link of links.filter(item => item.entityType === "project")) {
        try {
          const project = await databases.getRow({ databaseId, tableId: C.projects, rowId: link.entityId }) as unknown as Project
          if (relationId(project.client) === client.$id) {
            allowed = true
            break
          }
        } catch (error) {
          if (!isNotFoundError(error)) throw error
        }
      }
    }
    if (!allowed) throw new AppError("not_found")
    let doc: AMSDocument
    try {
      doc = await databases.getRow({ databaseId, tableId: C.documents, rowId: documentId }) as unknown as AMSDocument
    } catch (error) {
      if (isNotFoundError(error)) throw new AppError("not_found")
      throw error
    }
    // Mirrors buildFileUrl in storage-actions.ts (duplicated: that file cannot
    // be imported from an action file without crossing "use server" boundary).
    if (!Object.values(appwriteConfig.buckets).includes(doc.bucketId as typeof appwriteConfig.buckets[keyof typeof appwriteConfig.buckets])) return null
    const bucketId = await workspaceBucket(doc.bucketId)
    const token = await tokens.createFileToken({ bucketId, fileId: doc.fileId, expire: new Date(Date.now() + 300_000).toISOString() })
    return `${appwriteConfig.endpoint}/storage/buckets/${bucketId}/files/${doc.fileId}/download?project=${appwriteConfig.projectId}&token=${encodeURIComponent(token.secret)}`
  } catch (error) {
    throw toActionError(error, "portal document download")
  }
}

export async function uploadPortalDocument(formData: FormData) {
  try {
    const user = await requireUser()
    const client = await requirePortalClientWrite()
    const file = formData.get("file")
    const id = formData.get("uploadId")
    const rawProjectId = formData.get("entityProjectId") ?? formData.get("projectId")
    if (!(file instanceof File) || typeof id !== "string" || !uuidSchema.safeParse(id).success) {
      throw new AppError("invalid", "Choose a file to upload.")
    }
    if (typeof rawProjectId !== "string") throw new AppError("invalid", "Choose a project.")
    assertInput(idSchema, rawProjectId)
    const issue = documentUploadError(file)
    if (issue) throw new AppError("invalid", issue)
    const rawHash = formData.get("contentHash")
    const contentHash = typeof rawHash === "string" && /^[a-f0-9]{64}$/.test(rawHash) ? rawHash : null

    const { databases, storage } = await createAdminClient()
    const databaseId = await workspaceDatabaseId()
    let project: Project
    try {
      project = await databases.getRow({ databaseId, tableId: C.projects, rowId: rawProjectId }) as unknown as Project
    } catch (error) {
      if (isNotFoundError(error)) throw new AppError("not_found")
      throw error
    }
    if (relationId(project.client) !== client.$id) throw new AppError("not_found")

    const ensureLink = async (documentId: string) => {
      const existing = await listAllDocuments<DocumentLink>(databases as StaffDatabases, C.documentLinks, [
        Query.equal("document", documentId), Query.orderAsc("$id"),
      ])
      if (existing.some(link => link.entityType === "project" && link.entityId === rawProjectId)) return
      await databases.createRow({ databaseId, tableId: C.documentLinks, rowId: ID.unique(), data: {
        document: documentId,
        entityType: "project",
        entityId: rawProjectId,
      } })
    }

    const bucketId = await workspaceBucket(appwriteConfig.buckets.documents)
    const findDocument = async () => {
      try {
        const row = await databases.getRow({ databaseId, tableId: C.documents, rowId: id })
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
      if (contentHash && existing.contentHash && existing.contentHash !== contentHash) {
        throw new AppError("conflict", "This file's contents changed since the first upload attempt. Select it again to start a new upload.")
      }
      await ensureLink(id)
      return pickPortalDocument(existing)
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
    let doc: AMSDocument
    try {
      const created = await databases.createRow({ databaseId, tableId: C.documents, rowId: id, data: {
        name: uploaded.name,
        fileId: uploaded.$id,
        bucketId: appwriteConfig.buckets.documents,
        mimeType: uploaded.mimeType?.slice(0, 100) || null,
        size: uploaded.sizeOriginal,
        uploadedBy: user.$id,
        contentHash,
      } })
      doc = plainAppwriteData(created as unknown as AMSDocument)
    } catch (error) {
      const saved = await findDocument()
      if (saved?.uploadedBy === user.$id && saved.fileId === id) {
        await ensureLink(id)
        return pickPortalDocument(saved)
      }
      const code = (error as { code?: number }).code
      if (!saved && code && [400, 401, 403, 404, 422].includes(code)) {
        try {
          await storage.deleteFile({ bucketId, fileId: id })
        } catch (cleanupError) {
          if (!isNotFoundError(cleanupError)) console.error("[portal documents] upload cleanup failed", { fileId: id })
        }
      }
      throw error
    }
    await ensureLink(id)
    await logActivity("uploaded", uploaded.name, "document", "Document uploaded by client", id, rawProjectId)
    revalidatePath("/portal/projects")
    revalidatePath(`/portal/projects/${rawProjectId}`)
    revalidatePath("/documents")
    revalidatePath("/projects")
    return pickPortalDocument(doc)
  } catch (error) {
    throw toActionError(error, "upload portal document")
  }
}

export async function getProjectComments(projectId: string) {
  try {
    await requireStaff()
    assertInput(idSchema, projectId)
    const { databases } = await createStaffClient()
    const rows = await listAllDocuments<PortalCommentRow>(databases, C.clientComments, [
      Query.equal("projectId", projectId), Query.orderAsc("$createdAt"), Query.orderAsc("$id"),
    ])
    return rows.map(pickStaffComment)
  } catch (error) {
    throw toActionError(error, "project comments")
  }
}

export async function addProjectComment(projectId: string, body: string) {
  return mutate("add project comment", async () => {
    const user = await requireStaff()
    assertInput(idSchema, projectId)
    const parsed = assertInput(portalCommentBodySchema, body)
    const { databases } = await createStaffClient()
    const project = await requireExistingRow(databases, C.projects, projectId, "Project") as unknown as Project
    const clientId = relationId(project.client)
    if (!clientId) throw new AppError("invalid", "This project has no client linked, so portal comments are not available on it.")
    const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.clientComments, rowId: ID.unique(), data: {
      projectId,
      clientId,
      userId: user.$id,
      userName: (user.name || user.email).slice(0, 100),
      authorType: "staff",
      body: parsed,
    } })
    await logActivity("commented", parsed.substring(0, 50), "project", "Staff replied on project", projectId, projectId)
    revalidatePath("/projects")
    revalidatePath(`/portal/projects/${projectId}`)
    return pickStaffComment(plainAppwriteData(doc as unknown as PortalCommentRow))
  })
}

export async function getPortalProjectComments(projectId: string) {
  try {
    await requireUser()
    assertInput(idSchema, projectId)
    const { databases } = await requirePortalProjectRow(projectId)
    const rows = await listAllDocuments<PortalCommentRow>(databases, C.clientComments, [
      Query.equal("projectId", projectId), Query.orderAsc("$createdAt"), Query.orderAsc("$id"),
    ])
    return rows.map(pickPortalComment)
  } catch (error) {
    throw toActionError(error, "portal project comments")
  }
}

export async function addPortalProjectComment(projectId: string, body: string) {
  return mutate("add portal project comment", async () => {
    const user = await requireUser()
    assertInput(idSchema, projectId)
    const parsed = assertInput(portalCommentBodySchema, body)
    const { client, databases } = await requirePortalProjectRow(projectId, true)
    const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.clientComments, rowId: ID.unique(), data: {
      projectId,
      clientId: client.$id,
      userId: user.$id,
      userName: (user.name || user.email).slice(0, 100),
      authorType: "client",
      body: parsed,
    } })
    await logActivity("commented", parsed.substring(0, 50), "project", "Client commented on project", projectId, projectId)
    revalidatePath("/portal/projects")
    revalidatePath(`/portal/projects/${projectId}`)
    revalidatePath("/projects")
    return pickPortalComment(plainAppwriteData(doc as unknown as PortalCommentRow))
  })
}

// ============================================================================
// CONTRACTS
// ============================================================================

// activities.targetType has no "contract" value yet; logActivity swallows the
// rejected write, so contract activity logging starts working as soon as the
// enum gains it (same approach as templates above).
const contractActivityTargetType = "contract" as ActivityTargetType

function escapeContractHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] as string)
}

async function findContractAcceptance(databases: StaffDatabases, contractId: string, transactionId?: string): Promise<ContractAcceptance | null> {
  const rows = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId: C.contractAcceptances, queries: [
    Query.equal("contractId", contractId), Query.orderAsc("$createdAt"), Query.orderAsc("$id"), Query.limit(1),
  ], transactionId })
  return rows.rows.length ? plainAppwriteData(rows.rows[0] as unknown as ContractAcceptance) : null
}

function pickContractAcceptance(acceptance: ContractAcceptance) {
  return {
    signerName: acceptance.signerName,
    signerDesignation: acceptance.signerDesignation ?? null,
    signerCompany: acceptance.signerCompany ?? null,
    signerEmail: acceptance.signerEmail,
    signerPhone: acceptance.signerPhone ?? null,
    signatureText: acceptance.signatureText,
    ipAddress: acceptance.ipAddress ?? null,
    userAgent: acceptance.userAgent ?? null,
    bodyHash: acceptance.bodyHash,
    acceptedAt: acceptance.acceptedAt,
    signedCopyDocumentId: acceptance.signedCopyDocumentId ?? null,
  }
}

/** Best-effort signature-request email to the client contact on record. */
async function emailContractForSignature(databases: StaffDatabases, contract: Contract): Promise<boolean> {
  try {
    const client = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.clients, rowId: contract.clientId }).catch(() => null) as unknown as Client | null
    const clientEmail = typeof client?.email === "string" && client.email.trim() ? client.email.trim() : null
    if (!clientEmail) return false
    const clientName = typeof client?.name === "string" && client.name ? client.name : "there"
    const link = `${await siteOrigin()}/portal/contracts`
    const subject = `Contract awaiting your signature: ${contract.title}`
    const text = [
      `Hello ${clientName},`,
      "",
      `A contract is ready for your signature: ${contract.title}.`,
      "",
      `Review and sign it in your client portal: ${link}`,
      "",
      "Thank you.",
    ].join("\n")
    const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;line-height:1.6;max-width:640px">
  <p>Hello ${escapeContractHtml(clientName)},</p>
  <p>A contract is ready for your signature: <strong>${escapeContractHtml(contract.title)}</strong>.</p>
  <p style="margin-top:20px"><a href="${escapeContractHtml(link)}" style="display:inline-block;padding:10px 18px;background:#111;color:#fff;border-radius:6px;text-decoration:none">Review and sign</a></p><p style="color:#666;font-size:14px">Or paste this link into your browser:<br><span style="word-break:break-all">${escapeContractHtml(link)}</span></p>
  <p style="color:#666;font-size:14px;margin-top:20px">Thank you.</p>
</div>`
    const sent = await sendEmail({ to: clientEmail, subject, html, text })
    if (!sent.sent) console.error("[contracts] signature email not sent", { contractId: contract.$id, reason: sent.reason })
    return sent.sent
  } catch (error) {
    console.error("[contracts] signature email failed", { contractId: contract.$id, error: error instanceof Error ? error.message : "unknown" })
    return false
  }
}

export async function getContracts() {
  try {
    await requireStaff()
    const { databases } = await createStaffClient()
    const [contracts, clients, acceptances] = await Promise.all([
      listAllDocuments<Contract>(databases, C.contracts, [Query.orderDesc("$createdAt"), Query.orderDesc("$id")]),
      listAllDocuments<Pick<Client, "$id" | "name">>(databases, C.clients, [Query.select(["name"]), Query.orderAsc("$id")]),
      listAllDocuments<ContractAcceptance>(databases, C.contractAcceptances, [Query.orderAsc("$createdAt"), Query.orderAsc("$id")]),
    ])
    const clientNames = new Map(clients.map(client => [client.$id, client.name]))
    const acceptanceByContract = new Map<string, ContractAcceptance>()
    for (const acceptance of acceptances) {
      if (!acceptanceByContract.has(acceptance.contractId)) acceptanceByContract.set(acceptance.contractId, acceptance)
    }
    return contracts.map(contract => {
      const acceptance = acceptanceByContract.get(contract.$id)
      return {
        $id: contract.$id,
        $createdAt: contract.$createdAt,
        templateId: contract.templateId ?? null,
        clientId: contract.clientId,
        clientName: clientNames.get(contract.clientId) ?? "Unknown client",
        title: contract.title,
        status: contract.status,
        amount: contract.amount ?? null,
        sentAt: contract.sentAt ?? null,
        acceptedAt: acceptance?.acceptedAt ?? null,
        signerName: acceptance?.signerName ?? null,
      }
    })
  } catch (error) {
    throw toActionError(error, "contracts")
  }
}

export async function createContractDraft(data: ContractDraftInput) {
  return mutate("create contract draft", async () => {
    const user = await requireFinanceWrite()
    const parsed = assertInput(contractDraftSchema, data)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const template = await requireExistingRow(databases, C.templates, parsed.templateId, "Template") as unknown as DocumentTemplate
    if (template.kind !== "contract") throw new AppError("invalid", "Choose a contract template.")
    const client = await requireExistingRow(databases, C.clients, parsed.clientId, "Client") as unknown as Client
    const values: Record<string, string> = {}
    for (const name of extractTemplateVariables(template.body)) {
      const value = parsed.variables[name]
      if (value !== undefined) values[name] = value
    }
    const body = renderTemplateText(template.body, values)
    if (body.length > 10000) {
      throw new AppError("invalid", "The filled-in contract is longer than 10,000 characters. Shorten the template values and try again.")
    }
    const title = (parsed.title?.trim() || `${template.name} — ${client.name}`).slice(0, 200)
    const doc = await databases.createRow({ databaseId, tableId: C.contracts, rowId: ID.unique(), data: {
      templateId: parsed.templateId,
      clientId: parsed.clientId,
      title,
      body,
      status: "draft",
      amount: parsed.amount ?? null,
      sentAt: null,
      createdBy: user.$id,
    } })
    await logActivity("created", title, contractActivityTargetType, "Contract draft created", doc.$id)
    revalidatePath("/contracts")
    return plainAppwriteData(doc as unknown as Contract)
  })
}

export async function sendContractForSignature(contractId: string) {
  return mutate("send contract for signature", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, contractId)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const contract = await requireExistingRow(databases, C.contracts, contractId, "Contract") as unknown as Contract
    if (contract.status === "accepted") throw new AppError("invalid", "This contract has already been signed.")
    if (contract.status === "declined") throw new AppError("invalid", "This contract was declined and cannot be sent again.")
    // Never send a contract still containing template placeholders: the
    // client would be asked to sign text with {{amount}} literals in it.
    const unresolved = [...contract.body.matchAll(/{{\s*([a-z_][a-z0-9_]*)\s*}}/g)].map(match => match[1])
    if (unresolved.length > 0) {
      throw new AppError("invalid", `Fill in these contract fields before sending: ${[...new Set(unresolved)].join(", ")}.`)
    }
    const wasDraft = contract.status === "draft"
    if (wasDraft) {
      await databases.updateRow({ databaseId, tableId: C.contracts, rowId: contractId, data: { status: "sent", sentAt: new Date().toISOString() } })
    }
    const emailed = await emailContractForSignature(databases, contract)
    await logActivity("updated", contract.title, contractActivityTargetType, wasDraft ? "Contract sent for signature" : "Signature reminder sent", contractId)
    revalidatePath("/contracts")
    revalidatePath("/portal/contracts")
    return { sent: true, emailed }
  })
}

export async function resendContractNotification(contractId: string) {
  return mutate("resend contract notification", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, contractId)
    const { databases } = await createStaffClient()
    const contract = await requireExistingRow(databases, C.contracts, contractId, "Contract") as unknown as Contract
    if (contract.status !== "sent") throw new AppError("invalid", "Only a contract awaiting signature can have its notification resent.")
    const emailed = await emailContractForSignature(databases, contract)
    await logActivity("updated", contract.title, contractActivityTargetType, "Signature reminder sent", contractId)
    revalidatePath("/contracts")
    return { sent: true, emailed }
  })
}

export async function getContractDetail(contractId: string) {
  try {
    await requireStaff()
    assertInput(idSchema, contractId)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const contract = await requireExistingRow(databases, C.contracts, contractId, "Contract") as unknown as Contract
    const [acceptance, client] = await Promise.all([
      findContractAcceptance(databases, contractId),
      databases.getRow({ databaseId, tableId: C.clients, rowId: contract.clientId, queries: [Query.select(["name"])] }).catch(() => null),
    ])
    const clientName = typeof client?.name === "string" && client.name ? client.name : "Unknown client"
    return {
      contract: {
        $id: contract.$id,
        $createdAt: contract.$createdAt,
        templateId: contract.templateId ?? null,
        clientId: contract.clientId,
        title: contract.title,
        body: contract.body,
        status: contract.status,
        amount: contract.amount ?? null,
        sentAt: contract.sentAt ?? null,
        createdBy: contract.createdBy ?? null,
      },
      clientName,
      acceptance: acceptance ? pickContractAcceptance(acceptance) : null,
    }
  } catch (error) {
    throw toActionError(error, "contract detail")
  }
}

export async function deleteContract(contractId: string) {
  return mutate("delete contract", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, contractId)
    const { databases } = await createStaffClient()
    const contract = await requireExistingRow(databases, C.contracts, contractId, "Contract") as unknown as Contract
    if (contract.status !== "draft") throw new AppError("invalid", "Only draft contracts can be deleted. Sent or signed contracts are kept as records.")
    await deleteWithLog(databases, C.contracts, contractId, row => String(row.title), contractActivityTargetType, "Contract draft deleted", ["/contracts"])
  })
}

export async function getPortalContracts() {
  try {
    const client = await requirePortalClient()
    const { databases } = await createAdminClient()
    const contracts = await listAllDocuments<Contract>(databases, C.contracts, [
      Query.equal("clientId", client.$id), Query.notEqual("status", "draft"),
      Query.orderDesc("$createdAt"), Query.orderDesc("$id"),
    ])
    const acceptedIds = contracts.filter(contract => contract.status === "accepted").map(contract => contract.$id)
    const acceptances = acceptedIds.length === 0 ? [] : await listAllDocuments<ContractAcceptance>(databases, C.contractAcceptances, [
      Query.equal("contractId", acceptedIds), Query.orderAsc("$createdAt"), Query.orderAsc("$id"),
    ])
    const acceptanceByContract = new Map<string, ContractAcceptance>()
    for (const acceptance of acceptances) {
      if (!acceptanceByContract.has(acceptance.contractId)) acceptanceByContract.set(acceptance.contractId, acceptance)
    }
    const pick = (contract: Contract) => ({
      $id: contract.$id,
      $createdAt: contract.$createdAt,
      title: contract.title,
      status: contract.status,
      amount: contract.amount ?? null,
      sentAt: contract.sentAt ?? null,
    })
    return {
      awaiting: contracts.filter(contract => contract.status === "sent").map(pick),
      signed: contracts.filter(contract => contract.status === "accepted").map(contract => {
        const acceptance = acceptanceByContract.get(contract.$id)
        return {
          ...pick(contract),
          acceptedAt: acceptance?.acceptedAt ?? null,
          signerName: acceptance?.signerName ?? null,
        }
      }),
    }
  } catch (error) {
    throw toActionError(error, "portal contracts")
  }
}

export async function getPortalContractDetail(contractId: string) {
  try {
    await requireUser()
    assertInput(idSchema, contractId)
    const client = await requirePortalClient()
    const { databases } = await createAdminClient()
    const databaseId = await workspaceDatabaseId()
    let contract: Contract
    try {
      contract = await databases.getRow({ databaseId, tableId: C.contracts, rowId: contractId }) as unknown as Contract
    } catch (error) {
      if (isNotFoundError(error)) throw new AppError("not_found")
      throw error
    }
    if (contract.clientId !== client.$id || contract.status === "draft") throw new AppError("not_found")
    const acceptance = contract.status === "accepted" ? await findContractAcceptance(databases as StaffDatabases, contractId) : null
    return {
      contract: {
        $id: contract.$id,
        $createdAt: contract.$createdAt,
        title: contract.title,
        body: contract.body,
        amount: contract.amount ?? null,
        status: contract.status,
        sentAt: contract.sentAt ?? null,
      },
      acceptance: acceptance ? pickContractAcceptance(acceptance) : null,
      canSign: client.role !== "viewer",
    }
  } catch (error) {
    throw toActionError(error, "portal contract detail")
  }
}

export async function acceptPortalContract(contractId: string, signer: ContractSignerInput) {
  try {
    const user = await requireUser()
    assertInput(idSchema, contractId)
    const parsed = assertInput(contractSignerSchema, signer)
    // The signer email is part of the legal record, so it must be the
    // authenticated account's own email — not free text anyone can type.
    if (parsed.signerEmail.toLowerCase() !== user.email.toLowerCase()) {
      throw new AppError("invalid", "Sign with the email address of your signed-in account.")
    }
    const client = await requirePortalClientWrite()
    const { databases, storage } = await createAdminClient()
    const databaseId = await workspaceDatabaseId()
    const requestHeaders = await headers()
    const ipAddress = (requestHeaders.get("x-real-ip") || requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || null)?.slice(0, 45) ?? null
    const userAgent = requestHeaders.get("user-agent")?.slice(0, 500) ?? null
    const acceptedAt = new Date().toISOString()
    let bodyHash = ""
    let acceptanceId = ""
    const contract = await withTransaction(databases, async transactionId => {
      let current: Contract
      try {
        current = await databases.getRow({ databaseId, tableId: C.contracts, rowId: contractId, transactionId }) as unknown as Contract
      } catch (error) {
        if (isNotFoundError(error)) throw new AppError("not_found")
        throw error
      }
      if (current.clientId !== client.$id) throw new AppError("not_found")
      if (current.status !== "sent") throw new AppError("invalid", "This contract is no longer open for signature.")
      // Versioned, length-prefixed preimage: fields cannot bleed into each
      // other at separator boundaries, and the hash binds contract+client+
      // signer+title+amount, not just body text.
      const hashFields = [
        "zos-contract-v1", contractId, client.$id, user.$id, current.title,
        String(current.amount ?? ""), current.body, parsed.signerName, parsed.signerEmail,
        parsed.signerDesignation ?? "", parsed.signerCompany ?? "", parsed.signerPhone ?? "",
        parsed.signatureText, acceptedAt,
      ].map(field => String(field).replaceAll("\0", ""))
      bodyHash = createHash("sha256").update(hashFields.map(field => `${field.length}:${field}`).join("\0")).digest("hex")
      const acceptance = await databases.createRow({ databaseId, tableId: C.contractAcceptances, rowId: ID.unique(), transactionId, data: {
        contractId,
        clientId: client.$id,
        userId: user.$id,
        signerName: parsed.signerName,
        signerDesignation: parsed.signerDesignation || null,
        signerCompany: parsed.signerCompany || null,
        signerEmail: parsed.signerEmail,
        signerPhone: parsed.signerPhone || null,
        signatureText: parsed.signatureText,
        ipAddress,
        userAgent,
        bodyHash,
        acceptedAt,
      } })
      acceptanceId = acceptance.$id
      await databases.updateRow({ databaseId, tableId: C.contracts, rowId: contractId, data: { status: "accepted" }, transactionId })
      return current
    })
    // Best-effort signed copy: the acceptance row + status flip above are
    // the legal record; a storage failure must not fail the signature.
    try {
      const footer = [
        `Signed by: ${parsed.signerName}`,
        ...(parsed.signerDesignation ? [`Designation: ${parsed.signerDesignation}`] : []),
        ...(parsed.signerCompany ? [`Company: ${parsed.signerCompany}`] : []),
        `Email: ${parsed.signerEmail}`,
        ...(parsed.signerPhone ? [`Phone: ${parsed.signerPhone}`] : []),
        `Signature: ${parsed.signatureText}`,
        `Signed at: ${acceptedAt}`,
        `IP address: ${ipAddress ?? "unknown"}`,
        `User agent: ${userAgent ?? "unknown"}`,
        `Body hash (SHA-256): ${bodyHash}`,
      ].join("\n")
      const content = `${contract.body}\n\n---\n${footer}\n`
      const buffer = Buffer.from(content, "utf8")
      const safeTitle = contract.title.replace(/[\\/:*?"<>|]/g, "-").trim().slice(0, 170) || "contract"
      const fileName = `${safeTitle} - signed copy.txt`
      const bucketId = await workspaceBucket(appwriteConfig.buckets.documents)
      const fileId = ID.unique()
      const uploaded = await storage.createFile({ bucketId, fileId, file: InputFile.fromBuffer(buffer, fileName) })
      let doc: { $id: string } | null = null
      try {
        // Cast via unknown: assigning straight into the narrowly-typed `doc`
        // would make createRow infer Row={$id} and reject the data payload.
        doc = await databases.createRow({ databaseId, tableId: C.documents, rowId: fileId, data: {
          name: fileName.slice(0, 200),
          fileId: uploaded.$id,
          bucketId: appwriteConfig.buckets.documents,
          mimeType: "text/plain",
          size: uploaded.sizeOriginal ?? buffer.length,
          uploadedBy: user.$id,
          // Hash of the actual file bytes (verifiable), not the contract bodyHash.
          contentHash: createHash("sha256").update(buffer).digest("hex"),
        } }) as unknown as { $id: string }
        await databases.createRow({ databaseId, tableId: C.documentLinks, rowId: ID.unique(), data: {
          document: doc.$id,
          entityType: "client",
          entityId: client.$id,
        } })
      } catch (copyError) {
        // No orphan storage objects: remove what this attempt created.
        if (doc) await databases.deleteRow({ databaseId, tableId: C.documents, rowId: doc.$id }).catch(() => undefined)
        await storage.deleteFile({ bucketId, fileId: uploaded.$id }).catch(() => undefined)
        throw copyError
      }
      if (acceptanceId) {
        await databases.updateRow({
          databaseId, tableId: C.contractAcceptances, rowId: acceptanceId,
          data: { signedCopyDocumentId: doc.$id },
        }).catch(() => undefined)
      }
    } catch (error) {
      console.error("[contracts] signed copy generation failed", { contractId, error: error instanceof Error ? error.message : "unknown" })
    }
    await logActivity("updated", contract.title, contractActivityTargetType, `Contract signed by ${parsed.signerName}`, contractId)
    revalidatePath("/portal/contracts")
    revalidatePath("/contracts")
    revalidatePath("/documents")
    return { accepted: true, acceptedAt, bodyHash }
  } catch (error) {
    throw toActionError(error, "accept portal contract")
  }
}

// ============================================================================
// RECURRING BILLING (schedules consumed by lib/cron/reminders.ts)
// ============================================================================

import { recurringExpenseSchema, recurringExpenseUpdateSchema, recurringInvoiceSchema, recurringInvoiceUpdateSchema } from "@/lib/validations/recurring"
import type { RecurringExpense, RecurringInvoice } from "./types"

export async function getRecurringInvoices(): Promise<RecurringInvoice[]> {
  try {
    const { databases } = await createStaffClient()
    return await listByRelation<RecurringInvoice>(databases, C.recurringInvoices, [], [Query.orderAsc("nextDate"), Query.orderAsc("$id")])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function createRecurringInvoice(data: {
  clientId: string
  projectId?: string
  description?: string
  amount: number
  intervalMonths?: number
  nextDate: string
  active?: boolean
  notes?: string
}) {
  return mutate("create recurring invoice", async () => {
    await requireFinanceWrite()
    const parsed = assertInput(recurringInvoiceSchema, data)
    const { databases } = await createStaffClient()
    await requireExistingRow(databases, C.clients, parsed.clientId, "Client")
    if (parsed.projectId) {
      const project = await requireExistingRow(databases, C.projects, parsed.projectId, "Project")
      assertBelongsTo(project.client, parsed.clientId, "Project does not belong to this client.")
    }
    const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.recurringInvoices, rowId: ID.unique(), data: {
      clientId: parsed.clientId,
      projectId: parsed.projectId || null,
      description: parsed.description || null,
      amount: parsed.amount,
      intervalMonths: parsed.intervalMonths,
      nextDate: parsed.nextDate,
      active: parsed.active,
      notes: parsed.notes || null,
    } })
    await logActivity("created", rupeeLabel(parsed.amount), "invoice", "Recurring invoice schedule created", doc.$id, parsed.projectId || null)
    revalidatePath("/invoices")
    return plainAppwriteData(doc as unknown as RecurringInvoice)
  })
}

export async function updateRecurringInvoice(id: string, data: Record<string, unknown>) {
  return mutate("update recurring invoice", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, id)
    const update = assertUpdate(recurringInvoiceUpdateSchema, data)
    for (const field of ["clientId", "amount", "intervalMonths", "nextDate", "active"]) {
      if (update[field] === null) throw new AppError("invalid", `${field === "clientId" ? "Client" : field} is required.`)
    }
    const { databases } = await createStaffClient()
    const current = await requireExistingRow(databases, C.recurringInvoices, id, "Recurring invoice") as unknown as RecurringInvoice
    const effectiveClientId = typeof update.clientId === "string" && update.clientId ? update.clientId : current.clientId
    if (typeof update.clientId === "string" && update.clientId) {
      await requireExistingRow(databases, C.clients, update.clientId, "Client")
    }
    // Reassigning the client while keeping the old project would link the
    // schedule to another client's project: drop the project instead.
    if (update.clientId && update.clientId !== current.clientId && current.projectId && update.projectId === undefined) {
      const project = await requireExistingRow(databases, C.projects, current.projectId, "Project")
      if (relationId(project.client) !== effectiveClientId) update.projectId = null
    }
    if (typeof update.projectId === "string" && update.projectId) {
      const project = await requireExistingRow(databases, C.projects, update.projectId, "Project")
      assertBelongsTo(project.client, effectiveClientId, "Project does not belong to this client.")
    }
    const payload = { ...update }
    if (payload.projectId === "") payload.projectId = null
    if (payload.description === "") payload.description = null
    if (payload.notes === "") payload.notes = null
    const doc = await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.recurringInvoices, rowId: id, data: payload })
    await logActivity("updated", rupeeLabel(Number(doc.amount ?? current.amount)), "invoice", "Recurring invoice schedule updated", id, typeof doc.projectId === "string" ? doc.projectId : null)
    revalidatePath("/invoices")
    return plainAppwriteData(doc as unknown as RecurringInvoice)
  })
}

export async function deleteRecurringInvoice(id: string) {
  return mutate("delete recurring invoice", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    await deleteWithLog(databases, C.recurringInvoices, id, row => rupeeLabel(Number(row.amount)), "invoice", "Recurring invoice schedule deleted", ["/invoices"], row => typeof row.projectId === "string" ? row.projectId : null)
  })
}

export async function getRecurringExpenses(): Promise<RecurringExpense[]> {
  try {
    const { databases } = await createStaffClient()
    return await listByRelation<RecurringExpense>(databases, C.recurringExpenses, [], [Query.orderAsc("nextDate"), Query.orderAsc("$id")])
  } catch (error) {
    throw toActionError(error)
  }
}

export async function createRecurringExpense(data: {
  projectId: string
  category: string
  amount: number
  description?: string
  intervalMonths?: number
  nextDate: string
  active?: boolean
}) {
  return mutate("create recurring expense", async () => {
    await requireFinanceWrite()
    const parsed = assertInput(recurringExpenseSchema, data)
    const { databases } = await createStaffClient()
    await requireExistingRow(databases, C.projects, parsed.projectId, "Project")
    const doc = await databases.createRow({ databaseId: await workspaceDatabaseId(), tableId: C.recurringExpenses, rowId: ID.unique(), data: {
      projectId: parsed.projectId,
      category: parsed.category,
      amount: parsed.amount,
      description: parsed.description || null,
      intervalMonths: parsed.intervalMonths,
      nextDate: parsed.nextDate,
      active: parsed.active,
    } })
    await logActivity("created", rupeeLabel(parsed.amount), "expense", `Recurring expense schedule created (${parsed.category})`, doc.$id, parsed.projectId)
    revalidatePath("/budgets")
    revalidatePath("/projects")
    return plainAppwriteData(doc as unknown as RecurringExpense)
  })
}

export async function updateRecurringExpense(id: string, data: Record<string, unknown>) {
  return mutate("update recurring expense", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, id)
    const update = assertUpdate(recurringExpenseUpdateSchema, data)
    for (const field of ["projectId", "category", "amount", "intervalMonths", "nextDate", "active"]) {
      if (update[field] === null) throw new AppError("invalid", `${field} is required.`)
    }
    const { databases } = await createStaffClient()
    await requireExistingRow(databases, C.recurringExpenses, id, "Recurring expense")
    if (typeof update.projectId === "string" && update.projectId) {
      await requireExistingRow(databases, C.projects, update.projectId, "Project")
    }
    const payload = { ...update }
    if (payload.description === "") payload.description = null
    const doc = await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.recurringExpenses, rowId: id, data: payload })
    await logActivity("updated", rupeeLabel(Number(doc.amount ?? 0)), "expense", "Recurring expense schedule updated", id, typeof doc.projectId === "string" ? doc.projectId : null)
    revalidatePath("/budgets")
    revalidatePath("/projects")
    return plainAppwriteData(doc as unknown as RecurringExpense)
  })
}

export async function deleteRecurringExpense(id: string) {
  return mutate("delete recurring expense", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    await deleteWithLog(databases, C.recurringExpenses, id, row => rupeeLabel(Number(row.amount)), "expense", "Recurring expense schedule deleted", ["/budgets", "/projects"], row => typeof row.projectId === "string" ? row.projectId : null)
  })
}

// ============================================================================
// WORKSPACE PROFILE (SETTINGS) & CREDIT NOTES
// ============================================================================

/** Singleton row id for the workspace profile in C.workspaceProfile. */
const WORKSPACE_PROFILE_ID = "default"

function emptyWorkspaceProfile(): WorkspaceProfile {
  return {
    $id: WORKSPACE_PROFILE_ID,
    $createdAt: "",
    $updatedAt: "",
    $permissions: [],
    $sequence: 0,
    legalName: null,
    gstin: null,
    state: null,
    address: null,
    email: null,
    phone: null,
    bankName: null,
    accountName: null,
    accountNumber: null,
    ifsc: null,
    pan: null,
  } as unknown as WorkspaceProfile
}

/** Agency state/GSTIN for the GST split; a missing profile (pre-setup-db) reads as unknown. */
async function loadWorkspaceProfileState(databases: StaffDatabases): Promise<{ state: string | null; gstin: string | null }> {
  try {
    const row = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.workspaceProfile, rowId: WORKSPACE_PROFILE_ID }) as unknown as WorkspaceProfile
    return {
      state: typeof row.state === "string" && row.state ? row.state : null,
      gstin: typeof row.gstin === "string" && row.gstin ? row.gstin : null,
    }
  } catch {
    return { state: null, gstin: null }
  }
}

/**
 * GST split for an invoice tax amount. Effective state = the free-text state
 * when present, else the state code embedded in the party's GSTIN — a
 * missing-state client/agency is common, and both sides usually have GSTINs.
 */
async function invoiceTaxSplit(databases: StaffDatabases, clientId: string | null, taxAmount: number, transactionId?: string) {
  const agency = await loadWorkspaceProfileState(databases)
  const agencyState = agency.state ?? stateFromGstin(agency.gstin)
  let clientState: string | null = null
  if (clientId) {
    try {
      const client = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.clients, rowId: clientId, transactionId }) as unknown as Client
      clientState = (typeof client.state === "string" && client.state ? client.state : null) ?? stateFromGstin(client.gstin)
    } catch {
      clientState = null
    }
  }
  return splitTax(taxAmount, agencyState, clientState)
}

/** Credit notes issued against one invoice, oldest first. */
async function creditNotesForInvoice(databases: StaffDatabases, invoiceId: string, transactionId?: string): Promise<CreditNote[]> {
  return listAllDocuments<CreditNote>(databases, C.creditNotes, [
    Query.equal("invoiceId", invoiceId), Query.orderAsc("$createdAt"), Query.orderAsc("$id"),
  ], transactionId)
}

/** Cents credited against an invoice: credits settle the balance like payments, without pretending money arrived. */
async function creditCentsForInvoice(databases: StaffDatabases, invoiceId: string, transactionId?: string): Promise<number> {
  const notes = await creditNotesForInvoice(databases, invoiceId, transactionId)
  return notes.reduce((sum, note) => sum + toCents(Number(note.amount)), 0)
}

/** The singleton workspace profile, or all-null defaults before settings are ever saved. */
export async function getWorkspaceProfile(): Promise<WorkspaceProfile> {
  return mutate("get workspace profile", async () => {
    await requireAdmin()
    const { databases } = await createStaffClient()
    try {
      const row = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.workspaceProfile, rowId: WORKSPACE_PROFILE_ID })
      return plainAppwriteData(row as unknown as WorkspaceProfile)
    } catch (error) {
      if (isNotFoundError(error)) return emptyWorkspaceProfile()
      throw error
    }
  })
}

/** Create-or-update the singleton workspace profile (GST identity + bank details). */
export async function updateWorkspaceProfile(data: Record<string, unknown>) {
  return mutate("update workspace profile", async () => {
    await requireAdmin()
    const update = assertUpdate(workspaceProfileSchema, data)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const defaults = {
      legalName: null,
      gstin: null,
      state: null,
      address: null,
      email: null,
      phone: null,
      bankName: null,
      accountName: null,
      accountNumber: null,
      ifsc: null,
      pan: null,
    }
    const save = async () => {
      try {
        await databases.getRow({ databaseId, tableId: C.workspaceProfile, rowId: WORKSPACE_PROFILE_ID })
        return await databases.updateRow({ databaseId, tableId: C.workspaceProfile, rowId: WORKSPACE_PROFILE_ID, data: update })
      } catch (error) {
        if (!isNotFoundError(error)) throw error
        try {
          return await databases.createRow({ databaseId, tableId: C.workspaceProfile, rowId: WORKSPACE_PROFILE_ID, data: { ...defaults, ...update } })
        } catch (createError) {
          // A concurrent first save won the race for the singleton row.
          if ((createError as { code?: unknown }).code !== 409) throw createError
          return await databases.updateRow({ databaseId, tableId: C.workspaceProfile, rowId: WORKSPACE_PROFILE_ID, data: update })
        }
      }
    }
    const doc = await save()
    revalidatePath("/settings")
    revalidatePath("/invoices")
    return plainAppwriteData(doc as unknown as WorkspaceProfile)
  })
}

/** Credit notes issued against one invoice. */
export async function getCreditNotes(invoiceId: string): Promise<CreditNote[]> {
  try {
    assertInput(idSchema, invoiceId)
    const { databases } = await createStaffClient()
    return await creditNotesForInvoice(databases, invoiceId)
  } catch (error) {
    throw toActionError(error, "credit notes")
  }
}

/**
 * Issue a credit note: reduces the amount receivable on the invoice like a
 * settled payment, capped at what is still owed after payments and earlier
 * credits. Fully covered invoices flip straight to paid inside the same
 * transaction that stages the invoice against competing payment writes.
 */
export async function createCreditNote(invoiceId: string, amount: number, reason?: string, notes?: string, idempotencyKey?: string) {
  return mutate("create credit note", async () => {
    const user = await requireFinanceWrite()
    const parsed = assertInput(creditNoteSchema, { invoiceId, amount, reason, notes, idempotencyKey })
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const invoice = await requireExistingRow(databases, C.invoices, parsed.invoiceId, "Invoice") as unknown as Invoice
    if (invoice.status === "cancelled") throw new AppError("invalid", "A cancelled invoice cannot receive a credit note.")
    if (invoice.status === "draft") throw new AppError("invalid", "Send the invoice before issuing a credit note against it.")
    let replayedExisting = false
    const doc = await withTransaction(databases, async transactionId => {
      const staged = await stageInvoiceForPayment(databases, parsed.invoiceId, transactionId)
      if (staged.status === "cancelled") throw new AppError("invalid", "A cancelled invoice cannot receive a credit note.")
      if (staged.status === "draft") throw new AppError("invalid", "Send the invoice before issuing a credit note against it.")
      const [payments, existingCredits] = await Promise.all([
        listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [Query.equal("invoice", parsed.invoiceId), Query.orderAsc("$id")], transactionId),
        creditNotesForInvoice(databases, parsed.invoiceId, transactionId),
      ])
      // Lost-response retry of the same dialog submission: return the
      // original credit instead of issuing a second one.
      const existing = parsed.idempotencyKey
        ? existingCredits.find(credit => credit.idempotencyKey === parsed.idempotencyKey)
        : undefined
      if (existing) {
        replayedExisting = true
        return existing
      }
      const existingCreditCents = creditsTotalCents(existingCredits)
      const remaining = remainingCents(staged.total, payments) - existingCreditCents
      const amountCents = toCents(parsed.amount)
      if (amountCents > remaining) throw new AppError("invalid", "Credit note exceeds the remaining invoice balance.")
      const created = await databases.createRow({
        databaseId, tableId: C.creditNotes, rowId: ID.unique(),
        data: {
          invoiceId: parsed.invoiceId,
          amount: parsed.amount,
          reason: parsed.reason || null,
          notes: parsed.notes || null,
          createdBy: user.$id,
          idempotencyKey: parsed.idempotencyKey || null,
        },
        permissions: undefined, transactionId,
      })
      const covered = settledCents(payments) + existingCreditCents + amountCents
      if (covered >= toCents(staged.total)) {
        await databases.updateRow({ databaseId, tableId: C.invoices, rowId: parsed.invoiceId, data: { status: "paid" }, permissions: undefined, transactionId })
      } else {
        await syncInvoicePaymentStatus(databases, staged, transactionId)
      }
      return created
    })
    if (!replayedExisting) {
      await logActivity("created", invoice.invoiceNumber, "invoice", `Credit note ${rupeeLabel(parsed.amount)} issued`, parsed.invoiceId)
      await revokeActivePaymentLinks(databases, parsed.invoiceId).catch(() => undefined)
    }
    revalidatePath("/invoices")
    revalidatePath("/dashboard")
    revalidatePath("/portal/invoices")
    return plainAppwriteData(doc as unknown as CreditNote)
  })
}

/** Reverse a credit note and re-derive the invoice status from its payments. */
export async function deleteCreditNote(id: string) {
  return mutate("delete credit note", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const credit = await databases.getRow({ databaseId, tableId: C.creditNotes, rowId: id }) as unknown as CreditNote
    const invoice = await getRowOrNull<Invoice>(databases, C.invoices, credit.invoiceId)
    if (invoice) {
      await withTransaction(databases, async transactionId => {
        const staged = await stageInvoiceForPayment(databases, credit.invoiceId, transactionId)
        await databases.deleteRow({ databaseId, tableId: C.creditNotes, rowId: id, transactionId })
        await syncInvoicePaymentStatus(databases, staged, transactionId)
      })
    } else {
      await databases.deleteRow({ databaseId, tableId: C.creditNotes, rowId: id })
    }
    await logActivity("deleted", rupeeLabel(Number(credit.amount)), "invoice", "Credit note removed", credit.invoiceId)
    await revokeActivePaymentLinks(databases, credit.invoiceId).catch(() => undefined)
    revalidatePath("/invoices")
    revalidatePath("/dashboard")
    revalidatePath("/portal/invoices")
  })
}

/**
 * Refund a Razorpay gateway payment in full and reverse its ledger booking.
 *
 * Order matters: the provider refund runs FIRST (outside any transaction),
 * because Razorpay cannot join the Appwrite transaction. Only after the
 * refund succeeds is the payment row deleted inside a transaction that
 * mirrors deletePayment (stage → delete → syncInvoicePaymentStatus). If that
 * local reversal fails after money has moved, the failure is logged for
 * manual reconciliation and the refund info is still returned — reporting
 * an error would invite a retry that refunds twice. The inverse risk (two
 * concurrent calls both reading the row before either refunds) is bounded by
 * Razorpay rejecting a second refund above the captured amount.
 */
export async function refundGatewayPayment(invoiceId: string, paymentRecordId: string) {
  return mutate("refund gateway payment", async () => {
    await requireFinanceWrite()
    assertInput(idSchema, invoiceId)
    assertInput(idSchema, paymentRecordId)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const payment = await databases.getRow({ databaseId, tableId: C.invoicePayments, rowId: paymentRecordId }) as unknown as InvoicePayment
    if (relationId(payment.invoice) !== invoiceId) {
      throw new AppError("invalid", "That payment does not belong to this invoice.")
    }
    // Only rows the gateway itself booked (gatewayReference set by the
    // webhook recorder) are refundable here. The free-text `reference` on
    // manual payments is staff-typed and must never direct a cash refund.
    if (!payment.gatewayReference?.startsWith("razorpay:")) {
      throw new AppError("invalid", "Only Razorpay payments can be refunded here")
    }
    const providerPaymentId = payment.gatewayReference.slice("razorpay:".length)
    const amountPaise = toCents(Number(payment.amount))
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
      throw new AppError("invalid", "This payment has no refundable amount.")
    }
    const refund = await initiateGatewayRefund(providerPaymentId, amountPaise)
    const deadLetterRefund = async (reason: string) => {
      await databases.createRow({
        databaseId, tableId: C.gatewayEvents, rowId: ID.unique(),
        data: {
          eventType: "refund.reconciliation",
          invoiceId,
          providerPaymentId,
          amountCents: amountPaise,
          reason: reason.slice(0, 200),
        },
      }).catch(() => undefined)
    }
    // Verify the provider actually refunded the amount we booked. A
    // mismatch (e.g. a partial refund done in the dashboard) must NOT
    // reverse the full ledger row.
    if (Number.isFinite(refund.amount) && refund.amount !== amountPaise) {
      console.error("[payments] refund amount mismatch; local reversal skipped", {
        invoiceId, paymentRecordId, refundId: refund.id, requestedPaise: amountPaise, refundedPaise: refund.amount,
      })
      await deadLetterRefund("refund_amount_mismatch")
      await logActivity("updated", rupeeLabel(Number(payment.amount)), "invoice", `Razorpay refund amount mismatch (${refund.id}) — needs reconciliation`, invoiceId)
      revalidatePath("/invoices")
      return { refundId: refund.id, status: refund.status, reconciled: false }
    }
    let localReversalFailed = false
    try {
      await withTransaction(databases, async (transactionId) => {
        const invoice = await stageInvoiceForPayment(databases, invoiceId, transactionId)
        await databases.deleteRow({ databaseId, tableId: C.invoicePayments, rowId: paymentRecordId, transactionId })
        await syncInvoicePaymentStatus(databases, invoice, transactionId)
      })
    } catch (error) {
      localReversalFailed = true
      console.error("[payments] refund initiated but local payment reversal failed", {
        invoiceId,
        paymentRecordId,
        refundId: refund.id,
        refundStatus: refund.status,
        error: error instanceof Error ? error.message : "unknown",
      })
      await deadLetterRefund("refund_needs_reconciliation")
    }
    await logActivity(
      "updated",
      rupeeLabel(Number(payment.amount)),
      "invoice",
      localReversalFailed
        ? `Razorpay refund initiated (${refund.id}, ${refund.status}) — payment reversal needs manual reconciliation`
        : `Razorpay refund initiated (${refund.id}, ${refund.status})`,
      invoiceId,
    )
    revalidatePath("/invoices")
    revalidatePath("/dashboard")
    revalidatePath("/reports")
    revalidatePath("/portal/invoices")
    return { refundId: refund.id, status: refund.status, reconciled: !localReversalFailed }
  })
}

/** Field-picked time-log data used to prefill a new invoice draft, grouped per task. */
export async function getTimeLogsDraftSource(ids: string[], rate: number) {
  try {
    await requireStaff()
    const parsedIds = assertInput(z.array(idSchema).min(1).max(50), ids)
    const parsedRate = assertInput(z.coerce.number().finite().positive().max(1_000_000), rate)
    const { databases } = await createStaffClient()
    const databaseId = await workspaceDatabaseId()
    const uniqueIds = Array.from(new Set(parsedIds))
    const logsResult = await databases.listRows({
      databaseId, tableId: C.timeLogs,
      queries: [Query.equal("$id", uniqueIds), Query.limit(50)],
    })
    const logs = logsResult.rows as unknown as TimeLog[]
    if (logs.length !== uniqueIds.length) {
      throw new AppError("invalid", "One or more selected time logs no longer exist.")
    }
    const taskIds = Array.from(new Set(logs.map(log => log.taskId)))
    const tasksResult = await databases.listRows({
      databaseId, tableId: C.tasks,
      queries: [Query.equal("$id", taskIds), Query.limit(50)],
    })
    const tasks = tasksResult.rows as unknown as Task[]
    const taskById = new Map(tasks.map(task => [task.$id, task]))
    if (taskIds.some(taskId => !taskById.has(taskId))) {
      throw new AppError("invalid", "One or more tasks for the selected time logs no longer exist.")
    }
    const projectIds = Array.from(new Set(tasks.map(task => task.projectId)))
    const projectsResult = await databases.listRows({
      databaseId, tableId: C.projects,
      queries: [Query.equal("$id", projectIds), Query.limit(50)],
    })
    const projects = projectsResult.rows as unknown as Project[]
    const clientIds = new Set(projects.map(project => relationId(project.client)))
    if (clientIds.size !== 1 || Array.from(clientIds).some(clientId => !clientId)) {
      throw new AppError("invalid", "Selected logs belong to multiple clients — invoice one client at a time.")
    }
    const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100
    const hoursByTask = new Map<string, number>()
    for (const log of logs) {
      hoursByTask.set(log.taskId, (hoursByTask.get(log.taskId) ?? 0) + Number(log.hours || 0))
    }
    const items = Array.from(hoursByTask.entries()).map(([taskId, totalHours]) => {
      const hours = round2(totalHours)
      const task = taskById.get(taskId)!
      return {
        description: `Professional services — ${task.name} (${hours}h)`,
        quantity: 1,
        unitPrice: round2(hours * parsedRate),
      }
    })
    const firstTask = taskById.get(logs[0].taskId)!
    return {
      clientId: Array.from(clientIds)[0] as string,
      projectId: firstTask.projectId,
      items,
    }
  } catch (error) {
    throw toActionError(error)
  }
}

// ============================================================================
// WAVE 4-D — LEAD PIPELINE, PROJECT ARCHIVE & PORTAL STATEMENT
// ============================================================================

const leadStageSchema = z.enum(["new", "contacted", "proposal", "negotiation", "won", "lost"])

/** Move a client along the lead pipeline (null clears the stage). */
export async function setClientLeadStage(clientId: string, stage: string | null) {
  return mutate("set client lead stage", async () => {
    await requireStaff()
    assertInput(idSchema, clientId)
    const parsedStage = assertInput(leadStageSchema.nullable(), stage)
    const { databases } = await createStaffClient()
    const doc = await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.clients, rowId: clientId, data: { leadStage: parsedStage } })
    await logActivity("updated", doc.name, "client", parsedStage ? `Lead stage → ${parsedStage}` : "Lead stage cleared", clientId)
    revalidatePath("/clients")
    revalidatePath("/dashboard")
    return plainAppwriteData(doc as unknown as Client)
  })
}

/** Archive a project: stamps archivedAt so list screens can hide it. */
export async function archiveProject(projectId: string) {
  return mutate("archive project", async () => {
    await requireAdmin()
    assertInput(idSchema, projectId)
    const { databases } = await createStaffClient()
    const doc = await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.projects, rowId: projectId, data: { archivedAt: new Date().toISOString() } })
    await logActivity("updated", doc.name, "project", "Project archived", projectId, projectId)
    revalidatePath("/projects")
    revalidatePath("/dashboard")
    return normalizeProject(doc as unknown as Project)
  })
}

/** Restore an archived project by clearing archivedAt. */
export async function restoreProject(projectId: string) {
  return mutate("restore project", async () => {
    await requireAdmin()
    assertInput(idSchema, projectId)
    const { databases } = await createStaffClient()
    const doc = await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.projects, rowId: projectId, data: { archivedAt: null } })
    await logActivity("updated", doc.name, "project", "Project restored", projectId, projectId)
    revalidatePath("/projects")
    revalidatePath("/dashboard")
    return normalizeProject(doc as unknown as Project)
  })
}

/** Own-client statement data for a CSV download: issued invoices + their payments. */
export async function getPortalStatement() {
  try {
    const client = await getMyClient()
    const generatedAt = new Date().toISOString()
    if (!client) return { clientName: "", generatedAt, invoices: [], payments: [], credits: [] }
    await assertTermsAccepted(client)
    const { databases } = await createAdminClient()
    const invoices = await listForPortalClient<Pick<Invoice, "$id" | "invoiceNumber" | "status" | "total" | "issueDate" | "currency">>(
      databases, client.$id, C.invoices, ["invoiceNumber", "status", "total", "issueDate", "currency"], [Query.orderAsc("issueDate"), Query.orderAsc("$id")],
    )
    const invoiceIds = invoices.map(invoice => invoice.$id)
    const [payments, credits] = invoiceIds.length === 0 ? [[], []] : await Promise.all([
      listAllDocuments<Pick<InvoicePayment, "$id" | "amount" | "tdsAmount" | "paymentDate" | "paymentMethod" | "invoice">>(
        databases, C.invoicePayments, [Query.equal("invoice", invoiceIds), Query.orderAsc("paymentDate"), Query.orderAsc("$id")],
      ),
      listAllDocuments<CreditNote>(databases, C.creditNotes, [
        Query.equal("invoiceId", invoiceIds), Query.orderAsc("$createdAt"), Query.orderAsc("$id"),
      ]),
    ])
    const numberByInvoiceId = new Map(invoices.map(invoice => [invoice.$id, invoice.invoiceNumber]))
    return {
      clientName: client.name,
      generatedAt,
      invoices: invoices.map(invoice => ({
        number: invoice.invoiceNumber,
        date: invoice.issueDate,
        total: invoice.total,
        currency: currencyOrInr(invoice.currency),
        status: invoice.status,
      })),
      payments: payments.map(payment => ({
        date: payment.paymentDate,
        amount: payment.amount,
        tdsAmount: payment.tdsAmount ?? 0,
        method: payment.paymentMethod,
        invoiceNumber: numberByInvoiceId.get(relationId(payment.invoice) ?? "") ?? "",
      })),
      credits: credits.map(credit => ({
        date: credit.$createdAt,
        amount: credit.amount,
        reason: credit.reason ?? "",
        invoiceNumber: numberByInvoiceId.get(credit.invoiceId) ?? "",
      })),
    }
  } catch (error) {
    throw toActionError(error, "portal statement")
  }
}

/** Live agency-issued payment link for staff surfaces (print sheet footer). */
export async function getInvoiceActivePaymentLink(invoiceId: string) {
  try {
    await requireStaff()
    assertInput(idSchema, invoiceId)
    const { databases } = await createStaffClient()
    const links = await batchActivePaymentLinks(databases, [invoiceId])
    return links.get(invoiceId) ?? null
  } catch (error) {
    throw toActionError(error, "invoice payment link")
  }
}
