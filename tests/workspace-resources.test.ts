import assert from "node:assert/strict"
import test from "node:test"
import { slotResources, workspaceSlot } from "../lib/workspaces/resources"

test("only the exact configured apex selects the legacy database", () => {
  const domain = "agency.example.com"
  assert.equal(workspaceSlot(domain, domain), null)
  assert.equal(workspaceSlot("studio.agency.example.com", domain), "studio")
  for (const host of ["unknown.example.com", "a.b.agency.example.com", "agency.example.com.attacker.test", ""]) {
    assert.throws(() => workspaceSlot(host, domain))
  }
})

test("workspace resources are isolated and valid at the longest supported slot", () => {
  const first = slotResources("first")
  const second = slotResources("second")
  assert.notEqual(first.databaseId, second.databaseId)
  assert.equal(new Set([...Object.values(first.buckets), ...Object.values(second.buckets)]).size, 6)
  for (const id of Object.values(slotResources("a".repeat(19)).buckets)) assert.ok(id.length <= 36)
  assert.throws(() => slotResources("a".repeat(20)))
})
