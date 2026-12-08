import assert from "node:assert/strict"
import test from "node:test"
import { buildReportsOverview, type ReportsOverviewInput } from "../lib/reports/overview"

const now = new Date("2026-12-08T12:00:00.000Z")

function baseInput(): ReportsOverviewInput {
  return {
    projects: [
      { $id: "p1", status: "active", client: "c1" },
      { $id: "p2", status: "on_hold", client: "c1" },
      { $id: "p3", status: "completed", client: "c2" },
    ],
    clients: [
      { $id: "c1", name: "Acme" },
      { $id: "c2", name: "Globex" },
    ],
    staff: [
      { userId: "u1", name: "Ada Lovelace", role: "admin" },
      { userId: "u2", name: "Grace", role: "member" },
    ],
    expenses: [
      { $id: "e1", amount: 100, category: "travel", expenseDate: "2026-12-05", $createdAt: "2026-12-05T00:00:00.000Z", $updatedAt: "2026-12-05T00:00:00.000Z" },
      { $id: "e2", amount: 50, category: "software", expenseDate: "2026-10-01", $createdAt: "2026-10-01T00:00:00.000Z", $updatedAt: "2026-10-01T00:00:00.000Z" },
      { $id: "e3", amount: 25, category: "travel", expenseDate: null, $createdAt: "2026-12-01T00:00:00.000Z", $updatedAt: "2026-12-01T00:00:00.000Z" },
    ],
    invoices: [
      { $id: "i1", status: "sent", total: 1000, issueDate: "2026-12-05", client: "c1", $updatedAt: "2026-12-05T00:00:00.000Z" },
      { $id: "i2", status: "paid", total: 500, issueDate: "2026-11-01", client: "c2", $updatedAt: "2026-11-01T00:00:00.000Z" },
    ],
    quotations: [
      { $id: "q1", status: "accepted", total: 2000, $createdAt: "2026-12-02T00:00:00.000Z" },
      { $id: "q2", status: "sent", total: 800, $createdAt: "2026-10-02T00:00:00.000Z" },
    ],
    tasks: [
      { $id: "t1", status: "done", dueDate: "2026-12-01", assigneeId: "u1", $createdAt: "2026-12-01T00:00:00.000Z" },
      { $id: "t2", status: "in_progress", dueDate: "2026-12-01", assigneeId: "u1", $createdAt: "2026-12-02T00:00:00.000Z" },
      { $id: "t3", status: "todo", dueDate: "2027-01-01", assigneeId: "u2", $createdAt: "2026-09-01T00:00:00.000Z" },
    ],
    payments: [
      { $id: "pay1", amount: 400, paymentDate: "2026-12-03", invoice: "i1" },
      { $id: "pay2", amount: 500, paymentDate: "2026-11-15", invoice: "i2" },
      { $id: "pay3", amount: 100, paymentDate: "2026-11-10", invoice: "i2" },
    ],
    paymentsAvailable: true,
  }
}

test("reports metrics filter by the UTC period and compare with the previous period", () => {
  const overview = buildReportsOverview(baseInput(), "30d", now)
  // Period: [2026-11-09, 2026-12-09) UTC; previous: [2026-10-10, 2026-11-09).
  assert.equal(overview.overviewMetrics.totalRevenue, 1000)
  assert.equal(overview.overviewMetrics.revenueTrend, null)
  assert.equal(overview.overviewMetrics.totalExpenses, 125)
  assert.equal(overview.overviewMetrics.netProfit, 875)
  assert.equal(overview.overviewMetrics.quotesValue, 2000)
  assert.equal(overview.overviewMetrics.acceptedQuotesValue, 2000)
  assert.equal(overview.overviewMetrics.conversionRate, 100)
  assert.equal(overview.expenseTransactions, 2)
})

test("active projects count on_hold the same way the dashboard does", () => {
  const overview = buildReportsOverview(baseInput(), "all", now)
  assert.equal(overview.overviewMetrics.activeProjects, 2)
  assert.equal(overview.overviewMetrics.completedProjects, 1)
  assert.equal(overview.overviewMetrics.totalRevenue, 1000)
  assert.equal(overview.overviewMetrics.revenueTrend, null)
  assert.equal(overview.overviewMetrics.totalExpenses, 175)
})

test("expense categories, client revenue, and invoice status come from the filtered rows", () => {
  const overview = buildReportsOverview(baseInput(), "30d", now)
  assert.deepEqual(overview.expensesByCategory, [
    { name: "travel", value: 125 },
  ])
  assert.deepEqual(overview.clientRevenue, [
    { name: "Globex", revenue: 600, projects: 1 },
    { name: "Acme", revenue: 400, projects: 2 },
  ])
  assert.deepEqual(overview.invoiceStatus, [
    { status: "sent", count: 1, total: 1000 },
  ])
})

test("monthly trend always spans the last six UTC months using all payments and expenses", () => {
  const overview = buildReportsOverview(baseInput(), "7d", now)
  assert.equal(overview.monthlyTrend.length, 6)
  const dec = overview.monthlyTrend[5]
  assert.equal(dec.revenue, 400)
  assert.equal(dec.expenses, 125)
  assert.equal(dec.profit, 275)
  const nov = overview.monthlyTrend[4]
  assert.equal(nov.revenue, 600)
  assert.equal(nov.expenses, 0)
})

test("task metrics use the filtered set while team workload uses all tasks", () => {
  const overview = buildReportsOverview(baseInput(), "30d", now)
  assert.deepEqual(overview.taskMetrics, {
    completed: 1, inProgress: 1, todo: 0, overdue: 1, total: 2, completionRate: 50,
  })
  assert.deepEqual(overview.teamWorkload, [
    { name: "Ada", role: "admin", completed: 1, inProgress: 1, total: 2 },
    { name: "Grace", role: "member", completed: 0, inProgress: 1, total: 1 },
  ])
})

test("unavailable payments still aggregates the rest and reports the flag", () => {
  const input = baseInput()
  input.payments = []
  input.paymentsAvailable = false
  const overview = buildReportsOverview(input, "30d", now)
  assert.equal(overview.paymentsAvailable, false)
  assert.equal(overview.overviewMetrics.totalRevenue, 0)
  assert.equal(overview.overviewMetrics.totalExpenses, 125)
})
