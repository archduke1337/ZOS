/**
 * One-off live probe for the assumption the whole money path rests on:
 * Appwrite TablesDB transactions must (a) conflict when two transactions
 * stage the same invoice row via a changed-value (version++) write, and
 * (b) provide read-your-writes inside the transaction. Creates a disposable
 * client + ₹100 invoice, fires two concurrent ₹100 payment transactions
 * shaped exactly like the production recordPayment flow (stage version →
 * list payments → balance check → insert), then cleans everything up.
 *
 * History: the original same-value staging was proven NOT to conflict
 * (both payments committed); version-increment staging was proven to
 * conflict. This script is the regression check for that fix.
 *
 * Run: npm run verify-transactions (tsx scripts/verify-transactions.ts)
 * Expects: exactly one payment commits. Both committing = FAIL.
 */
import { config } from "dotenv"
config({ path: ".env.local" })

import { Client, TablesDB, ID, Query } from "node-appwrite"

const endpoint = (process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || process.env.APPWRITE_ENDPOINT || "").replace(/\/$/, "")
const projectId = (process.env.NEXT_PUBLIC_APPWRITE_PROJECT || process.env.APPWRITE_PROJECT_ID || "").trim()
const databaseId = (process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || "").trim()
const apiKey = process.env.APPWRITE_API_KEY || ""

if (!endpoint || !projectId || !databaseId || !apiKey) {
  console.error("Missing Appwrite env (endpoint/project/database/API key).")
  process.exit(1)
}

const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey)
const databases = new TablesDB(client)

async function attemptPayment(invoiceId: string, reference: string): Promise<"committed" | "aborted"> {
  let transactionId: string | undefined
  try {
    transactionId = (await databases.createTransaction()).$id
    // Stage: increment the version counter (production pattern since the
    // same-value variant was proven not to conflict — see Variant B).
    const invoice = await databases.getRow({ databaseId, tableId: "invoices", rowId: invoiceId, transactionId })
    const currentVersion = typeof (invoice as unknown as { version?: unknown }).version === "number" ? (invoice as unknown as { version: number }).version : 0
    await databases.updateRow({
      databaseId, tableId: "invoices", rowId: invoiceId,
      data: { status: invoice.status, version: currentVersion + 1 }, permissions: undefined, transactionId,
    })
    const payments = await databases.listRows({
      databaseId, tableId: "invoice_payments", transactionId,
      queries: [Query.equal("invoice", invoiceId), Query.limit(100)],
    })
    const paidCents = payments.rows.reduce((sum, p) => sum + Math.round(Number((p as { amount?: number }).amount ?? 0) * 100), 0)
    if (paidCents >= 10000) throw new Error("balance-exhausted")
    await databases.createRow({
      databaseId, tableId: "invoice_payments", rowId: ID.unique(), transactionId,
      data: {
        invoice: invoiceId,
        amount: 100,
        paymentDate: new Date().toISOString(),
        paymentMethod: "other",
        reference,
        gatewayReference: reference,
      },
    })
    await databases.updateTransaction({ transactionId, commit: true })
    return "committed"
  } catch (error) {
    if (transactionId) {
      await databases.updateTransaction({ transactionId, rollback: true }).catch(() => undefined)
    }
    console.log(`  attempt ${reference}: aborted (${error instanceof Error ? error.message.slice(0, 120) : "unknown"})`)
    return "aborted"
  }
}

async function main() {
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase()
  const clientRow = await databases.createRow({
    databaseId, tableId: "clients", rowId: ID.unique(),
    data: { name: `ZZVERIFY-${suffix}`, status: "lead" },
  })
  const invoice = await databases.createRow({
    databaseId, tableId: "invoices", rowId: ID.unique(),
    data: {
      client: clientRow.$id,
      invoiceNumber: `ZZVERIFY-${suffix}`,
      status: "sent",
      subtotal: 100,
      taxRate: 0,
      taxAmount: 0,
      discount: 0,
      total: 100,
      issueDate: new Date().toISOString(),
      dueDate: new Date(Date.now() + 7 * 86400000).toISOString(),
    },
  })
  console.log(`Disposable invoice ${invoice.$id} (₹100) created; firing two concurrent ₹100 payments...`)

  const results = await Promise.all([
    attemptPayment(invoice.$id, `razorpay:verify-a-${suffix}`),
    attemptPayment(invoice.$id, `razorpay:verify-b-${suffix}`),
  ])
  const committed = results.filter(r => r === "committed").length

  // Unique-index backstop probe: same gatewayReference twice (non-tx).
  let uniqueWorks = false
  try {
    await databases.createRow({
      databaseId, tableId: "invoice_payments", rowId: ID.unique(),
      data: {
        invoice: invoice.$id, amount: 1, paymentDate: new Date().toISOString(),
        paymentMethod: "other", gatewayReference: `razorpay:verify-dup-${suffix}`,
      },
    })
    try {
      await databases.createRow({
        databaseId, tableId: "invoice_payments", rowId: ID.unique(),
        data: {
          invoice: invoice.$id, amount: 1, paymentDate: new Date().toISOString(),
          paymentMethod: "other", gatewayReference: `razorpay:verify-dup-${suffix}`,
        },
      })
    } catch (error) {
      uniqueWorks = (error as { code?: number }).code === 409
    }
  } catch (error) {
    console.log(`  unique probe setup failed: ${error instanceof Error ? error.message.slice(0, 120) : "unknown"}`)
  }

  // Variant B: does OCC conflict when two txs write a CHANGED value?
  // (Uses the invoice `discount` float as the counter for the probe.)
  async function attemptIncrement(tag: string): Promise<"committed" | "aborted"> {
    let transactionId: string | undefined
    try {
      transactionId = (await databases.createTransaction()).$id
      const current = await databases.getRow({ databaseId, tableId: "invoices", rowId: invoice.$id, transactionId })
      const currentDiscount = Number((current as { discount?: number }).discount ?? 0)
      await databases.updateRow({
        databaseId, tableId: "invoices", rowId: invoice.$id, transactionId,
        data: { discount: currentDiscount + 1 },
      })
      await databases.updateTransaction({ transactionId, commit: true })
      return "committed"
    } catch (error) {
      if (transactionId) await databases.updateTransaction({ transactionId, rollback: true }).catch(() => undefined)
      console.log(`  increment ${tag}: aborted (${error instanceof Error ? error.message.slice(0, 100) : "unknown"})`)
      return "aborted"
    }
  }
  // Reset discount (the concurrent probes above may have left payments; discount is untouched by them).
  await databases.updateRow({ databaseId, tableId: "invoices", rowId: invoice.$id, data: { discount: 0 } }).catch(() => undefined)
  const increments = await Promise.all([attemptIncrement("a"), attemptIncrement("b")])
  const incrementsCommitted = increments.filter(r => r === "committed").length
  const finalInvoice = await databases.getRow({ databaseId, tableId: "invoices", rowId: invoice.$id }).catch(() => null)
  const finalDiscount = finalInvoice ? Number((finalInvoice as { discount?: number }).discount ?? 0) : -1
  console.log(`Variant B (changed-value writes): committed=${incrementsCommitted}, final discount=${finalDiscount} (serialised OCC would be committed=1, discount=1)`)

  // Variant C: read-your-writes inside a single transaction.
  let readYourWrites = false
  {
    let transactionId: string | undefined
    try {
      transactionId = (await databases.createTransaction()).$id
      await databases.createRow({
        databaseId, tableId: "invoice_payments", rowId: ID.unique(), transactionId,
        data: { invoice: invoice.$id, amount: 1, paymentDate: new Date().toISOString(), paymentMethod: "other", reference: `verify-ryw-${suffix}` },
      })
      const inside = await databases.listRows({
        databaseId, tableId: "invoice_payments", transactionId,
        queries: [Query.equal("invoice", invoice.$id), Query.equal("reference", `verify-ryw-${suffix}`), Query.limit(5)],
      })
      readYourWrites = inside.rows.length === 1
      await databases.updateTransaction({ transactionId, rollback: true })
    } catch (error) {
      if (transactionId) await databases.updateTransaction({ transactionId, rollback: true }).catch(() => undefined)
      console.log(`  read-your-writes probe errored: ${error instanceof Error ? error.message.slice(0, 120) : "unknown"}`)
    }
  }
  console.log(`Variant C (read-your-writes in one tx): ${readYourWrites ? "WORKS" : "DOES NOT WORK"}`)

  // Cleanup: payments (cascade with invoice), invoice, client.
  await databases.deleteRow({ databaseId, tableId: "invoices", rowId: invoice.$id }).catch(() => undefined)
  await databases.deleteRow({ databaseId, tableId: "clients", rowId: clientRow.$id }).catch(() => undefined)

  console.log("\n=== RESULT ===")
  console.log(`Concurrent payments committed: ${committed} (expected exactly 1)`)
  console.log(`gatewayReference unique index: ${uniqueWorks ? "ENFORCED (409 on duplicate)" : "NOT enforced or probe inconclusive"}`)
  if (committed === 1) {
    console.log("PASS: transaction staging serialises concurrent payments as the money path assumes.")
  } else {
    console.log("FAIL: both payments committed against one ₹100 invoice with same-value staging — see Variant B for whether changed-value (version) staging conflicts.")
    process.exitCode = 1
  }
}

main().catch(error => {
  console.error("Probe failed to run:", error)
  process.exit(1)
})
