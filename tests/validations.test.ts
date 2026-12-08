import test from "node:test"
import assert from "node:assert/strict"
import { AppError } from "../lib/errors"
import { assertInput, assertUpdate, parseInput } from "../lib/validations/validate"
import { clientSchema } from "../lib/validations/client"
import { milestoneSchema, projectSchema } from "../lib/validations/project"
import { caseStudySchema } from "../lib/validations/service"
import { teamMemberSchema } from "../lib/validations/team"
import { taskSchema } from "../lib/validations/task"
import { budgetSchema } from "../lib/validations/budget"
import { isValidDateTime } from "../lib/validations/dates"
import { createInvoiceSchema, paymentSchema } from "../lib/validations/invoice"
import { loginSchema, signupSchema } from "../lib/validations/auth"

function isInvalid(error: unknown): boolean {
  return error instanceof AppError && error.code === "invalid"
}

test("assertInput accepts a valid payload", () => {
  assert.doesNotThrow(() => assertInput(clientSchema, { name: "Acme" }))
})

test("assertInput rejects invalid payloads with AppError('invalid')", () => {
  assert.throws(() => assertInput(clientSchema, { name: "" }), isInvalid)
  assert.throws(() => assertInput(clientSchema, { name: "Acme", email: "not-an-email" }), isInvalid)
})

test("parseInput returns the parsed output", () => {
  const parsed = parseInput(clientSchema, { name: "Acme" })
  assert.equal(parsed.name, "Acme")
  assert.equal(parsed.status, "active")
})

test("assertUpdate retains explicit clears and drops undeclared fields or defaults", () => {
  assert.deepEqual(assertUpdate(projectSchema, {
    clientId: null,
    actualEndDate: "2026-01-01T00:00:00.000Z",
    status: "active",
  }), { clientId: null, status: "active" })
  assert.deepEqual(assertUpdate(projectSchema, {}), {})
})

test("assertUpdate validates provided known fields", () => {
  assert.throws(() => assertUpdate(projectSchema, { status: "not-a-status" }), isInvalid)
  assert.throws(() => assertUpdate(projectSchema, { priority: "extreme" }), isInvalid)
})

test("sort order rejects fractions and negatives", () => {
  for (const sortOrder of [-1, 1.5]) {
    assert.equal(milestoneSchema.safeParse({ projectId: "project", name: "Milestone", sortOrder }).success, false)
    assert.equal(taskSchema.safeParse({ projectId: "project", name: "Task", sortOrder }).success, false)
  }
})

test("budget currency accepts supported ISO codes and rejects invalid codes", () => {
  const budget = { projectId: "project", totalAmount: 1 }
  assert.equal(budgetSchema.safeParse({ ...budget, currency: "usd" }).success, true)
  assert.equal(budgetSchema.safeParse({ ...budget, currency: "INR" }).success, true)
  for (const currency of ["", "FOO", "US", "USDX", "U SD", "123"]) {
    assert.equal(budgetSchema.safeParse({ ...budget, currency }).success, false)
  }
})

test("assertUpdate rejects non-object payloads with AppError", () => {
  for (const value of [null, undefined, [], "x", 1]) {
    assert.throws(() => assertUpdate(projectSchema, value as unknown as Record<string, unknown>), isInvalid)
  }
})

test("team member role uses observer rather than viewer", () => {
  const member = { teamId: "team", userId: "user", userName: "User", userEmail: "user@example.com" }
  assert.equal(teamMemberSchema.safeParse({ ...member, role: "observer" }).success, true)
  assert.equal(teamMemberSchema.safeParse({ ...member, role: "viewer" }).success, false)
})

test("datetime fields accept bare dates and ISO datetimes but reject impossible dates", () => {
  for (const value of ["2026-12-05", "2026-02-28", "2026-12-05T10:30:00Z", "2026-12-05T10:30:00.000Z", "2026-12-05T10:30:00+05:30", "2026-12-05 10:30"]) {
    assert.equal(isValidDateTime(value), true, value)
  }
  for (const value of ["2026-02-30", "2026-13-01", "2026-00-10", "2026-12-32", "2026-12-05T25:00:00Z", "2026-12-05T10:61:00Z", "banana", "05-12-2026", "2026/12/05", ""]) {
    assert.equal(isValidDateTime(value), false, value)
  }
  assert.equal(milestoneSchema.safeParse({ projectId: "p", name: "Milestone", dueDate: "2026-02-30" }).success, false)
  assert.equal(milestoneSchema.safeParse({ projectId: "p", name: "Milestone", dueDate: "2026-12-05" }).success, true)
  assert.equal(milestoneSchema.safeParse({ projectId: "p", name: "Milestone", dueDate: "" }).success, true)
  const invoice = { clientId: "c", invoiceNumber: "INV-1", items: [{ description: "Work", quantity: 1, unitPrice: 10 }], issueDate: "2026-12-01", dueDate: "2026-12-31" }
  assert.equal(createInvoiceSchema.safeParse(invoice).success, true)
  assert.equal(createInvoiceSchema.safeParse({ ...invoice, dueDate: "not-a-date" }).success, false)
  assert.equal(paymentSchema.safeParse({ invoiceId: "i", amount: 1, paymentDate: "2026-12-01T00:00:00.000Z", paymentMethod: "cash" }).success, true)
  assert.equal(paymentSchema.safeParse({ invoiceId: "i", amount: 1, paymentDate: "2026-02-29", paymentMethod: "cash" }).success, false)
})

test("names and text are trimmed and bounded to the stored sizes", () => {
  assert.equal(clientSchema.safeParse({ name: "   " }).success, false)
  assert.equal(clientSchema.safeParse({ name: "  Acme  " }).success, true)
  assert.equal(parseInput(clientSchema, { name: "  Acme  " }).name, "Acme")
  assert.equal(clientSchema.safeParse({ name: "x".repeat(201) }).success, false)
  assert.equal(clientSchema.safeParse({ name: "Acme", phone: "1".repeat(21) }).success, false)
  assert.equal(taskSchema.safeParse({ projectId: "p", name: "Task", description: "x".repeat(10001) }).success, false)
})

test("reference ids are bounded to 36 characters", () => {
  assert.equal(taskSchema.safeParse({ projectId: "x".repeat(37), name: "Task" }).success, false)
  assert.equal(budgetSchema.safeParse({ projectId: "x".repeat(37), totalAmount: 1 }).success, false)
})

test("auth credentials are normalized before they reach Appwrite", () => {
  assert.equal(parseInput(loginSchema, { email: "  User@Example.com ", password: "secret" }).email, "user@example.com")
  assert.equal(parseInput(signupSchema, { name: "  Ada Lovelace ", email: " ADA@Example.com", password: "password1" }).email, "ada@example.com")
  assert.equal(signupSchema.safeParse({ name: "Ada", email: "ada@example.com", password: "short" }).success, false)
  assert.equal(loginSchema.safeParse({ email: "not-an-email", password: "secret" }).success, false)
})

test("URL fields accept HTTP(S) and reject executable or local schemes", () => {
  assert.equal(caseStudySchema.safeParse({ title: "Test", liveUrl: "https://example.com" }).success, true)
  assert.equal(caseStudySchema.safeParse({ title: "Test", liveUrl: "http://example.com" }).success, true)
  assert.equal(caseStudySchema.safeParse({ title: "Test", liveUrl: "" }).success, true)
  for (const liveUrl of ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "ftp://example.com"]) {
    assert.equal(caseStudySchema.safeParse({ title: "Test", liveUrl }).success, false)
  }
})
