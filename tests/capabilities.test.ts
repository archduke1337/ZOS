import assert from "node:assert/strict"
import test from "node:test"
import { canActAsStaff, canManageFinance, isAdminRole, isStaffRole } from "../lib/auth/capabilities"

test("staff roles are member, admin and super_admin only", () => {
  for (const role of ["super_admin", "admin", "member"]) assert.equal(isStaffRole(role), true, role)
  for (const role of ["client", "", null, undefined, "Admin", "owner"]) assert.equal(isStaffRole(role), false, String(role))
})

test("admins are the two administrator roles", () => {
  assert.equal(isAdminRole("super_admin"), true)
  assert.equal(isAdminRole("admin"), true)
  assert.equal(isAdminRole("member"), false)
  assert.equal(isAdminRole("client"), false)
  assert.equal(isAdminRole(null), false)
})

test("a portal link does not let a member reach agency data", () => {
  // The contact has both a staff role and a client_users link.
  assert.equal(canActAsStaff({ roleName: "member", portalLinked: true }), false)
  // Administrators may legitimately hold both.
  assert.equal(canActAsStaff({ roleName: "admin", portalLinked: true }), true)
  assert.equal(canActAsStaff({ roleName: "super_admin", portalLinked: true }), true)
})

test("accounts without a staff role never act as staff", () => {
  assert.equal(canActAsStaff({ roleName: null, portalLinked: false }), false)
  assert.equal(canActAsStaff({ roleName: "client", portalLinked: true }), false)
  assert.equal(canActAsStaff({ roleName: "client", portalLinked: false }), false)
})

test("members and administrators both work on delivery", () => {
  assert.equal(canActAsStaff({ roleName: "member", portalLinked: false }), true)
  assert.equal(canActAsStaff({ roleName: "admin", portalLinked: false }), true)
  assert.equal(canActAsStaff({ roleName: "super_admin", portalLinked: false }), true)
})

test("money documents are administrator work", () => {
  assert.equal(canManageFinance("super_admin"), true)
  assert.equal(canManageFinance("admin"), true)
  assert.equal(canManageFinance("member"), false)
  assert.equal(canManageFinance("client"), false)
  assert.equal(canManageFinance(null), false)
})
