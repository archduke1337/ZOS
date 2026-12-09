import assert from "node:assert/strict"
import test from "node:test"
import { isStaleDeploymentError, reloadOnceForStaleDeployment } from "../lib/ui/action-error"

test("detects stale-deployment server action failures", () => {
  assert.equal(isStaleDeploymentError(new Error('Server Action "40687d" was not found on the server.')), true)
  assert.equal(isStaleDeploymentError(new Error("Failed to find Server Action")), true)
  assert.equal(isStaleDeploymentError(new Error("Payment exceeds the remaining invoice balance.")), false)
  assert.equal(isStaleDeploymentError(undefined), false)
  // No window in the test runtime: never reloads, just reports false.
  assert.equal(reloadOnceForStaleDeployment(new Error('Server Action "x" was not found on the server.')), false)
})
