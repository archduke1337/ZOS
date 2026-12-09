import assert from "node:assert/strict"
import test from "node:test"
import { COLLECTIONS, INDEXES } from "../lib/appwrite/schema"
import { createInvoiceSchema } from "../lib/validations/invoice"

function collection(id: string) {
  const found = COLLECTIONS.find(entry => entry.id === id)
  assert.ok(found, `collection ${id} must exist`)
  return found
}

function attribute(collectionId: string, key: string) {
  const found = collection(collectionId).attributes.find(entry => entry.key === key)
  assert.ok(found, `${collectionId}.${key} must exist`)
  return found
}

function hasUniqueIndex(collectionId: string, attributes: string[]): boolean {
  return INDEXES.some(index => index.collection === collectionId && index.type === "unique"
    && index.attributes.length === attributes.length
    && index.attributes.every((attr, i) => attr === attributes[i]))
}

test("schema defaults agree with the app: taxRate defaults to 0 everywhere", () => {
  assert.equal(attribute("invoices", "taxRate").defaultValue, 0)
  assert.equal(attribute("quotations", "taxRate").defaultValue, 0)
  // And the create schema's own default matches (no silent 18% from any layer).
  const parsed = createInvoiceSchema.parse({
    clientId: "client-1",
    invoiceNumber: "INV-1",
    items: [{ description: "Work", quantity: 1, unitPrice: 100 }],
    issueDate: "2026-01-01T00:00:00.000Z",
    dueDate: "2026-01-15T00:00:00.000Z",
  })
  assert.equal(parsed.taxRate, 0)
})

test("optimistic-concurrency version counters exist on invoices and budgets", () => {
  // Same-value staged writes were proven live NOT to conflict in TablesDB;
  // these counters are what serialise concurrent money writes.
  assert.equal(attribute("invoices", "version").type, "integer")
  assert.equal(attribute("budgets", "version").type, "integer")
})

test("idempotency and gateway dedupe columns exist with unique backstops", () => {
  assert.ok(attribute("invoice_payments", "idempotencyKey"))
  assert.ok(attribute("invoice_payments", "gatewayReference"))
  assert.equal(hasUniqueIndex("invoice_payments", ["idempotencyKey"]), true)
  assert.equal(hasUniqueIndex("invoice_payments", ["gatewayReference"]), true)
  assert.equal(hasUniqueIndex("client_users", ["userId"]), true)
  assert.equal(hasUniqueIndex("task_dependencies", ["taskId", "dependsOnTaskId", "type"]), true)
})

test("payment link and gateway event tables back the reconciliation flow", () => {
  for (const key of ["invoiceId", "provider", "referenceId", "amount", "status"]) {
    assert.ok(attribute("payment_links", key), `payment_links.${key}`)
  }
  assert.equal(hasUniqueIndex("payment_links", ["referenceId"]), true)
  for (const key of ["eventType", "invoiceId", "providerPaymentId", "amountCents", "reason"]) {
    assert.ok(attribute("gateway_events", key), `gateway_events.${key}`)
  }
})
