import assert from "node:assert/strict"
import test from "node:test"
import { actionErrorMessage, isMaskedServerError, isStaleDeploymentError, reloadOnceForStaleDeployment, staleActionKey } from "../lib/ui/action-error"

test("detects stale-deployment server action failures", () => {
  assert.equal(isStaleDeploymentError(new Error('Server Action "40687d" was not found on the server.')), true)
  assert.equal(isStaleDeploymentError(new Error("Failed to find Server Action")), true)
  assert.equal(isStaleDeploymentError(new Error("Payment exceeds the remaining invoice balance.")), false)
  assert.equal(isStaleDeploymentError(undefined), false)
  // No window in the test runtime: never reloads, just reports false.
  assert.equal(reloadOnceForStaleDeployment(new Error('Server Action "x" was not found on the server.')), false)
})

test("masked production server errors fall back instead of showing React #441", () => {
  const masked = new Error("Minified React error #441; visit https://react.dev/errors/441 for the full message")
  const rendered = new Error("An error occurred in the Server Components render. The specific error message is not available in production.")
  assert.equal(isMaskedServerError(masked), true)
  assert.equal(isMaskedServerError(rendered), true)
  assert.equal(actionErrorMessage(masked, "Failed to create invoice"), "Failed to create invoice")
  assert.equal(actionErrorMessage(rendered, "Failed to create invoice"), "Failed to create invoice")
  assert.equal(actionErrorMessage(new Error("dueDate: Must be a valid date"), "Failed to create invoice"), "dueDate: Must be a valid date")
  assert.equal(actionErrorMessage(null, "Failed to create invoice"), "Failed to create invoice")
})

test("stale deployment errors never surface the raw action hash", () => {
  const stale = new Error('Server Action "00017a722cdf3ca64b8868210b65b7215bd5ae7e71" was not found on the server. Read more: https://nextjs.org/docs/messages/failed-to-find-server-action')
  assert.equal(isStaleDeploymentError(stale), true)
  assert.equal(actionErrorMessage(stale, "Failed to save. Try again."), "Failed to save. Try again.")
})

test("stale action identity comes from the quoted action hash", () => {
  assert.equal(staleActionKey(new Error('Server Action "40687d3d8d4221c60634c8950e834e50c72d99e55e" was not found on the server')), "40687d3d8d4221c60634c8950e834e50c72d99e55e")
  assert.equal(staleActionKey(new Error("Failed to find Server Action")), "Failed to find Server Action")
  assert.notEqual(
    staleActionKey(new Error('Server Action "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" was not found')),
    staleActionKey(new Error('Server Action "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" was not found')),
  )
})
