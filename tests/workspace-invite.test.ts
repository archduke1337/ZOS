import assert from "node:assert/strict"
import test from "node:test"
import { hashInvite, invitationMatches, validInviteToken } from "../lib/workspaces/invite-token"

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
