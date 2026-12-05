import test from "node:test"
import assert from "node:assert/strict"
import { canChangeStaffAccess } from "../lib/auth/access-policy"

test("owners can manage administrators and owners cannot remove themselves", () => {
  const actor = { actorId: "owner", actorRole: "super_admin" }
  assert.equal(canChangeStaffAccess({ ...actor, targetId: "admin", currentRole: "admin" }), true)
  assert.equal(canChangeStaffAccess({ ...actor, targetId: "staff", currentRole: "member", nextRole: "admin" }), true)
  assert.equal(canChangeStaffAccess({ ...actor, targetId: "owner", currentRole: "super_admin" }), false)
  assert.equal(canChangeStaffAccess({ ...actor, targetId: "older-owner", currentRole: "super_admin" }), false)
})

test("administrators can manage staff without changing another administrator", () => {
  const actor = { actorId: "admin", actorRole: "admin" }
  assert.equal(canChangeStaffAccess({ ...actor, targetId: "member", currentRole: "member" }), true)
  assert.equal(canChangeStaffAccess({ ...actor, targetId: "new", nextRole: "member" }), true)
  assert.equal(canChangeStaffAccess({ ...actor, targetId: "new", nextRole: "admin" }), false)
  assert.equal(canChangeStaffAccess({ ...actor, targetId: "peer", currentRole: "admin", nextRole: "member" }), false)
  assert.equal(canChangeStaffAccess({ ...actor, targetId: "peer", currentRole: "admin" }), false)
  assert.equal(canChangeStaffAccess({ actorId: "member", actorRole: "member", targetId: "peer" }), false)
})
