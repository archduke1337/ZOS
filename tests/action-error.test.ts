import assert from "node:assert/strict"
import test from "node:test"
import { actionErrorMessage, isMaskedServerError, isStaleDeploymentError, reloadOnceForStaleDeployment } from "../lib/ui/action-error"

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
