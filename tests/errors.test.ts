import test from "node:test"
import assert from "node:assert/strict"
import { AppError, isNotFoundError, toActionError } from "../lib/errors"

test("AppError keeps its code and default message", () => {
  const error = new AppError("forbidden")
  assert.equal(error.code, "forbidden")
  assert.equal(error.message, "You do not have permission to do that.")
})

test("AppError accepts a custom message", () => {
  const error = new AppError("invalid", "name: too short")
  assert.equal(error.message, "name: too short")
})

test("toActionError maps Appwrite status codes", () => {
  assert.equal(toActionError({ code: 401 }).code, "unauthenticated")
  assert.equal(toActionError({ code: 403 }).code, "forbidden")
  assert.equal(toActionError({ code: 404 }).code, "not_found")
  assert.equal(toActionError({ code: 409 }).code, "conflict")
  assert.equal(toActionError(new Error("boom")).code, "unavailable")
})

test("toActionError returns existing AppErrors untouched", () => {
  const original = new AppError("conflict")
  assert.equal(toActionError(original), original)
})

test("isNotFoundError only matches 404", () => {
  assert.equal(isNotFoundError({ code: 404 }), true)
  assert.equal(isNotFoundError({ code: 403 }), false)
  assert.equal(isNotFoundError(null), false)
})
