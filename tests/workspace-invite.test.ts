import assert from "node:assert/strict"
import test from "node:test"
import { hashInvite, invitationMatches, invitationState, isAllowedStaffEmail, validInviteToken } from "../lib/workspaces/invite-token"

test("validates invitation tokens before querying Appwrite", () => {
  const token = "a".repeat(64)
  assert.equal(validInviteToken(token), true)
  assert.equal(validInviteToken(["a"]), false)
  assert.equal(validInviteToken("b".repeat(65)), false)
  assert.match(hashInvite(token), /^[a-f0-9]{64}$/)
  assert.notEqual(hashInvite(token), token)
})

test("matches only the invited email before expiry", () => {
  const expiresAt = "2026-12-10T12:00:00Z"
  const invite = { email: "member@example.com", expiresAt }
  const expiry = Date.parse(expiresAt)
  assert.equal(invitationMatches(invite, " MEMBER@example.com ", expiry - 1), true)
  assert.equal(invitationMatches(invite, "other@example.com", expiry - 1), false)
  assert.equal(invitationMatches(invite, "member@example.com", expiry), false)
})

test("staff invites are restricted to company mailboxes", () => {
  assert.equal(isAllowedStaffEmail("founder@zocav.tech", "zocav.tech"), true)
  assert.equal(isAllowedStaffEmail("Founder@Zocav.Tech", "@zocav.tech"), true)
  assert.equal(isAllowedStaffEmail("someone@gmail.com", "zocav.tech"), false)
  assert.equal(isAllowedStaffEmail("someone@sub.zocav.tech", "zocav.tech"), false)
  assert.equal(isAllowedStaffEmail("someone@gmail.com", ""), true)
  assert.equal(isAllowedStaffEmail(undefined, "zocav.tech"), false)
})

test("classifies invitation display state for the invite page", () => {
  const expiresAt = "2026-12-10T12:00:00Z"
  const invite = { email: "member@example.com", expiresAt }
  const expiry = Date.parse(expiresAt)
  assert.equal(invitationState(invite, "member@example.com", expiry - 1), "valid")
  assert.equal(invitationState(invite, null, expiry - 1), "valid")
  assert.equal(invitationState(invite, "other@example.com", expiry - 1), "email_mismatch")
  assert.equal(invitationState(invite, "member@example.com", expiry), "unavailable")
  assert.equal(invitationState(null, "member@example.com", expiry - 1), "unavailable")
})
