import assert from "node:assert/strict"
import test from "node:test"
import { plainAppwriteData } from "../lib/appwrite/plain-data"

test("converts nested Appwrite relationship objects to plain action results", () => {
  const client = Object.assign(Object.create(null), { $id: "client", name: "Studio Client" })
  const result = plainAppwriteData([{ $id: "invoice", client, lines: [client], amount: 0, notes: null }])
  assert.deepEqual(result, [{
    $id: "invoice",
    client: { $id: "client", name: "Studio Client" },
    lines: [{ $id: "client", name: "Studio Client" }],
    amount: 0,
    notes: null,
  }])
})
