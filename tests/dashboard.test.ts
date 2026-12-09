import assert from "node:assert/strict"
import test from "node:test"
import { buildDashboardOverview, type DashboardOverviewInput } from "../lib/dashboard/overview"

const now = new Date("2026-12-08T12:00:00.000Z")

function baseInput(): DashboardOverviewInput {
  return {
    projects: [
      { $id: "p1", $createdAt: "2026-12-01T00:00:00.000Z", $updatedAt: "2026-12-07T09:00:00.000Z", name: "Alpha", status: "active", priority: "high", client: "c1", startDate: "2026-12-01", expectedEndDate: "2026-12-20" },
      { $id: "p2", $createdAt: "2026-12-02T00:00:00.000Z", $updatedAt: "2026-12-05T09:00:00.000Z", name: "Beta", status: "completed", priority: "low", client: { $id: "c2" }, startDate: null, expectedEndDate: "2026-12-01" },
      { $id: "p3", $createdAt: "2026-12-03T00:00:00.000Z", $updatedAt: null, name: "Gamma", status: "on_hold", priority: "medium", client: null, startDate: null, expectedEndDate: "2026-12-09" },
    ],
    tasks: [
      { $id: "t1", status: "done", dueDate: "2026-12-01", assigneeId: "u1" },
      { $id: "t2", status: "in_progress", dueDate: "2026-12-07", assigneeId: "u1" },
      { $id: "t3", status: "todo", dueDate: "2026-12-20", assigneeId: "u2" },
      { $id: "t4", status: "cancelled", dueDate: "2026-12-01", assigneeId: "u1" },
      { $id: "t5", status: "backlog", dueDate: null, assigneeId: null },
    ],
    clients: [
      { $id: "c1", name: "Acme" },
      { $id: "c2", name: "Globex" },
    ],
    expenses: [
      { $id: "e1", $updatedAt: "2026-12-08T01:00:00.000Z", amount: 100 },
      { $id: "e2", $updatedAt: "2026-12-03T01:00:00.000Z", amount: 50.25 },
    ],
    invoices: [
      { $id: "i1", status: "sent", total: 1000, issueDate: "2026-12-08", dueDate: "2026-12-20" },
      { $id: "i2", status: "partially_paid", total: 500, issueDate: "2026-12-03", dueDate: "2026-12-05" },
      { $id: "i3", status: "draft", total: 999, issueDate: "2026-12-08", dueDate: "2026-12-20" },
      { $id: "i4", status: "cancelled", total: 888, issueDate: "2026-12-08", dueDate: "2026-12-20" },
      { $id: "i5", status: "sent", total: 700, issueDate: "2026-11-20", dueDate: "2027-01-01" },
    ] as DashboardOverviewInput["invoices"],
    quotations: [
      { $id: "q1", status: "accepted" },
      { $id: "q2", status: "sent" },
      { $id: "q3", status: "rejected" },
    ],
    budgets: [
      { $id: "b1", totalAmount: 2000, project: "p1" },
      { $id: "b2", totalAmount: 500, project: { $id: "p1" } },
      { $id: "b3", totalAmount: 300, project: "p3" },
    ],
    staff: [
      { userId: "u1", name: "Ada", email: "ada@example.com" },
      { userId: "u2", name: "", email: "grace@example.com" },
    ],
    payments: [
      { $id: "pay1", amount: 200, tdsAmount: 0, paymentDate: "2026-12-04", invoice: "i2" },
    ],
    paymentsAvailable: true,
    portalClients: 1,
  }
}

test("dashboard stats mirror the previous client-side definitions", () => {
  const overview = buildDashboardOverview(baseInput(), now)
  assert.deepEqual(overview.counts, { clients: 2, projects: 3, tasks: 5, invoices: 5, staff: 2, portalClients: 1 })
  assert.equal(overview.stats.activeProjects, 2)
  assert.equal(overview.stats.completedProjects, 1)
  assert.equal(overview.stats.overdueTasks, 1)
  assert.equal(overview.stats.completedTasks, 1)
  assert.equal(overview.stats.totalTasks, 5)
  assert.equal(overview.stats.taskCompletion, 20)
  assert.equal(overview.stats.totalRevenue, 200)
  assert.equal(overview.stats.pendingRevenue, 2000)
  assert.equal(overview.stats.totalExpenses, 150.25)
  assert.equal(overview.stats.netProfit, 49.75)
  assert.equal(overview.stats.totalBudget, 2800)
  assert.equal(overview.stats.budgetUtilization, (150.25 / 2800) * 100)
  assert.equal(overview.stats.acceptedQuotes, 1)
  assert.equal(overview.stats.pendingQuotes, 1)
  assert.equal(overview.stats.quoteConversion, (1 / 3) * 100)
  assert.equal(overview.lastUpdated, "2026-12-08T01:00:00.000Z")
})

test("billing trend covers the last seven UTC days and skips draft and cancelled invoices", () => {
  const { billingTrend } = buildDashboardOverview(baseInput(), now)
  assert.equal(billingTrend.length, 7)
  assert.deepEqual(billingTrend[0], { day: "12-02", billed: 0 })
  assert.deepEqual(billingTrend[1], { day: "12-03", billed: 500 })
  assert.deepEqual(billingTrend[6], { day: "12-08", billed: 1000 })
})

test("recent projects carry client names and per-project budget totals", () => {
  const { recentProjects } = buildDashboardOverview(baseInput(), now)
  assert.deepEqual(recentProjects.map(p => [p.name, p.clientName, p.budgetTotal]), [
    ["Alpha", "Acme", 2500],
    ["Beta", "Globex", null],
    ["Gamma", "No Client", 300],
  ])
})

test("upcoming deadlines exclude completed and past projects and count whole days left", () => {
  const { upcomingDeadlines } = buildDashboardOverview(baseInput(), now)
  assert.deepEqual(upcomingDeadlines, [
    { $id: "p3", name: "Gamma", clientName: "No Client", daysLeft: 1 },
    { $id: "p1", name: "Alpha", clientName: "Acme", daysLeft: 12 },
  ])
})

test("team workload counts only active assignments per staff member", () => {
  const { teamWorkload } = buildDashboardOverview(baseInput(), now)
  assert.deepEqual(teamWorkload, [
    { userId: "u1", displayName: "Ada", activeTasks: 1 },
    { userId: "u2", displayName: "grace@example.com", activeTasks: 1 },
  ])
})

test("unavailable payments zeroes collected revenue but keeps the flag for the UI", () => {
  const input = baseInput()
  input.payments = []
  input.paymentsAvailable = false
  const overview = buildDashboardOverview(input, now)
  assert.equal(overview.paymentsAvailable, false)
  assert.equal(overview.stats.totalRevenue, 0)
  assert.equal(overview.stats.pendingRevenue, 2200)
})

test("empty workspace produces zeroed stats and an empty trend skeleton", () => {
  const overview = buildDashboardOverview({
    projects: [], tasks: [], clients: [], expenses: [], invoices: [], quotations: [], budgets: [], staff: [], payments: [], paymentsAvailable: true, portalClients: 0,
  }, now)
  assert.deepEqual(overview.counts, { clients: 0, projects: 0, tasks: 0, invoices: 0, staff: 0, portalClients: 0 })
  assert.equal(overview.lastUpdated, null)
  assert.equal(overview.billingTrend.length, 7)
  assert.ok(overview.billingTrend.every(day => day.billed === 0))
  assert.equal(overview.stats.quoteConversion, 0)
})
