import test from "node:test"
import assert from "node:assert/strict"
import { AppError } from "../lib/errors"
import { assertInput, assertUpdate, parseInput } from "../lib/validations/validate"
import { clientSchema } from "../lib/validations/client"
import { projectSchema } from "../lib/validations/project"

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
