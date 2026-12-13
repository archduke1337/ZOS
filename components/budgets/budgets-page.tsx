"use client"

import { FinanceReadOnlyNotice } from "@/components/finance/finance-readonly-notice"
import { EmptyState } from "@/components/ui/empty-state"
import { actionErrorMessage } from "@/lib/ui/action-error"
import { formatDate, localDateKey, localToday, parseDateValue } from "@/lib/dates"
import { relationId } from "@/lib/appwrite/activity-project"
import { formatCurrency } from "@/lib/finance/money"
import { PageHeading } from "@/components/ui/page-heading"

import { useRouter } from "next/navigation"
import { useState, useTransition, useMemo, type FormEvent } from "react"
import useSWR from "swr"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { DialogTrigger } from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
import { BudgetFormFields, emptyBudgetForm, type BudgetFormData } from "./budget-form-fields"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { RowActionsMenu } from "@/components/ui/row-actions-menu"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useBudgets, useInstallments, useProjects } from "@/hooks/use-data"
import {
  createBudget, updateBudget, deleteBudget,
  createInstallment, updateInstallment, deleteInstallment,
  getRecurringExpenses, createRecurringExpense, updateRecurringExpense, deleteRecurringExpense,
} from "@/lib/appwrite/data-actions"
import type { Budget, BudgetInstallment, Project, RecurringExpense } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import {
  Plus, ChevronRight, Calendar, CheckCircle2, Clock, Receipt, Trash2,
} from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"
import { getStatusMeta, installmentStatusConfig } from "@/lib/ui/status"

interface InstallmentForm {
  amount: string
  dueDate: string
  notes: string
}

const emptyInstallmentForm: InstallmentForm = { amount: "", dueDate: "", notes: "" }

interface RecurringExpenseForm {
  projectId: string
  category: string
  amount: string
  intervalMonths: string
  nextDate: string
  description: string
}

function recurringExpenseStartDate(): string {
  const date = parseDateValue(localToday()) ?? new Date()
  date.setDate(date.getDate() + 30)
  return localDateKey(date)
}

function emptyRecurringExpenseForm(projectId = ""): RecurringExpenseForm {
  return { projectId, category: "other", amount: "", intervalMonths: "1", nextDate: recurringExpenseStartDate(), description: "" }
}

const RECURRING_EXPENSE_CATEGORIES = [
  { value: "travel", label: "Travel" },
  { value: "software", label: "Software" },
  { value: "hardware", label: "Hardware" },
  { value: "contractor", label: "Contractor" },
  { value: "marketing", label: "Marketing" },
  { value: "office", label: "Office" },
  { value: "other", label: "Other" },
]

const RECURRING_INTERVAL_OPTIONS = [
  { value: "1", label: "Every month" },
  { value: "3", label: "Every 3 months" },
  { value: "6", label: "Every 6 months" },
  { value: "12", label: "Every 12 months" },
]

function RecurringExpensesPanel({ projects, defaultProjectId }: { projects: Project[]; defaultProjectId: string }) {
  const { toast } = useToast()
  const { data: recurringExpenses = [], isLoading, error: recurringError, mutate: mutateRecurring } = useSWR<RecurringExpense[]>(
    ["recurringExpenses"],
    () => getRecurringExpenses(),
  )
  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState<RecurringExpenseForm>(() => emptyRecurringExpenseForm(defaultProjectId))
  const patchForm = (patch: Partial<RecurringExpenseForm>) => setForm(current => ({ ...current, ...patch }))
  const [isPending, startTransition] = useTransition()
  const amount = Number(form.amount)
  const canCreate = Boolean(form.projectId && form.category && form.nextDate) && Number.isFinite(amount) && amount > 0

  function openCreate() {
    setForm(current => ({ ...current, projectId: current.projectId || defaultProjectId }))
    setCreateOpen(true)
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canCreate) return
    startTransition(async () => {
      try {
        await createRecurringExpense({
          projectId: form.projectId,
          category: form.category,
          amount,
          intervalMonths: Number(form.intervalMonths),
          nextDate: form.nextDate,
          description: form.description.trim() || undefined,
        })
        toast({ title: "Recurring expense created", description: "The daily cron will record an expense on each due date." })
        setCreateOpen(false)
        setForm(emptyRecurringExpenseForm(defaultProjectId))
        mutateRecurring()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to create the recurring expense"), variant: "destructive" })
      }
    })
  }

  function handleToggle(row: RecurringExpense) {
    startTransition(async () => {
      try {
        await updateRecurringExpense(row.$id, { active: !row.active })
        toast({ title: row.active ? "Recurring expense paused" : "Recurring expense resumed" })
        mutateRecurring()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to update the recurring expense"), variant: "destructive" })
      }
    })
  }

  function handleDelete(row: RecurringExpense) {
    startTransition(async () => {
      if (!(await confirmDelete("this recurring expense schedule", "Future expenses for this schedule will stop being recorded."))) return
      try {
        await deleteRecurringExpense(row.$id)
        toast({ title: "Recurring expense deleted" })
        mutateRecurring()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to delete the recurring expense"), variant: "destructive" })
      }
    })
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold">Recurring expenses</h3>
              <p className="text-sm text-muted-foreground">The daily cron records an expense on each due date.</p>
            </div>
            <Button size="sm" variant="outline" onClick={openCreate}><Plus className="h-4 w-4 mr-1" /> Add schedule</Button>
          </div>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading recurring expenses…</p>
          ) : recurringError ? (
            <p role="alert" className="text-sm text-destructive">Could not load recurring expenses.</p>
          ) : recurringExpenses.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recurring expenses yet.</p>
          ) : (
            <div className="space-y-2">
              {recurringExpenses.map(row => (
                <div key={row.$id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                  <div>
                    <p className="font-medium">{projects.find(project => project.$id === row.projectId)?.name ?? "Unknown project"} · {formatCurrency(row.amount)}</p>
                    <p className="text-xs text-muted-foreground capitalize">
                      {row.category} · {row.intervalMonths === 1 ? "every month" : `every ${row.intervalMonths} months`} · next {formatDate(row.nextDate)}{row.description ? ` · ${row.description}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={row.active ? "default" : "secondary"}>{row.active ? "Active" : "Paused"}</Badge>
                    <Button type="button" size="sm" variant="outline" disabled={isPending} onClick={() => handleToggle(row)}>{row.active ? "Pause" : "Resume"}</Button>
                    <Button type="button" size="icon" variant="ghost" disabled={isPending} aria-label="Delete recurring expense" onClick={() => handleDelete(row)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
      <FormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="New recurring expense"
        description="The daily cron will record this expense on each due date."
        pending={isPending}
        submitDisabled={!canCreate}
        submitLabel="Create"
        pendingLabel="Creating..."
        onSubmit={handleCreate}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="recurring-expense-project">Project *</Label>
              <Select value={form.projectId} onValueChange={value => patchForm({ projectId: value })}>
                <SelectTrigger id="recurring-expense-project" className="w-full"><SelectValue placeholder="Select a project" /></SelectTrigger>
                <SelectContent>
                  {projects.map(project => <SelectItem key={project.$id} value={project.$id}>{project.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="recurring-expense-category">Category *</Label>
              <Select value={form.category} onValueChange={value => patchForm({ category: value })}>
                <SelectTrigger id="recurring-expense-category" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {RECURRING_EXPENSE_CATEGORIES.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="recurring-expense-amount">Amount (₹) *</Label>
              <Input id="recurring-expense-amount" type="number" required min={0.01} step={0.01} value={form.amount} onChange={e => patchForm({ amount: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="recurring-expense-interval">Interval</Label>
              <Select value={form.intervalMonths} onValueChange={value => patchForm({ intervalMonths: value })}>
                <SelectTrigger id="recurring-expense-interval" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {RECURRING_INTERVAL_OPTIONS.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="recurring-expense-next-date">First date *</Label>
              <Input id="recurring-expense-next-date" type="date" required value={form.nextDate} onChange={e => patchForm({ nextDate: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="recurring-expense-description">Description</Label>
              <Input id="recurring-expense-description" value={form.description} maxLength={500} onChange={e => patchForm({ description: e.target.value })} />
            </div>
          </div>
        </div>
      </FormDialog>
    </Card>
  )
}

export function BudgetsPage() {
  const router = useRouter()
  const { projects, isLoading: projectsLoading } = useProjects()
  const [selectedProject, setSelectedProject] = useState<string>("")
  const { budgets, isLoading, mutate } = useBudgets(selectedProject || undefined)
  const { toast } = useToast()

  const [createOpen, setCreateOpen] = useState(false)
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null)
  const [form, setForm] = useState<BudgetFormData>({ ...emptyBudgetForm })
  const [isPending, startTransition] = useTransition()

  // Installments
  const [selectedBudget, setSelectedBudget] = useState<Budget | null>(null)
  const { installments, isLoading: loadingInstallments, mutate: mutateInstallments } = useInstallments(selectedBudget?.$id)
  const [addInstallmentOpen, setAddInstallmentOpen] = useState(false)
  const [installmentForm, setInstallmentForm] = useState<InstallmentForm>({ ...emptyInstallmentForm })

  const stats = useMemo(() => {
    const total = budgets.reduce((s, b) => s + b.totalAmount, 0)
    const paid = installments.filter(i => i.status === "paid").reduce((s, i) => s + i.amount, 0)
    const pending = installments.filter(i => i.status === "pending").reduce((s, i) => s + i.amount, 0)
    return { total, paid, pending }
  }, [budgets, installments])

  const budgetAmount = Number(form.totalAmount)
  const budgetFormValid = Number.isFinite(budgetAmount) && budgetAmount > 0 && /^[A-Z]{3}$/.test(form.currency.trim().toUpperCase())
  const allocatedInstallments = installments.reduce((s, i) => s + i.amount, 0)
  const installmentRemaining = selectedBudget ? selectedBudget.totalAmount - allocatedInstallments : 0
  const installmentAmount = Number(installmentForm.amount)
  const canAddInstallment = Boolean(selectedBudget && installmentForm.dueDate)
    && Number.isFinite(installmentAmount) && installmentAmount > 0 && installmentAmount <= installmentRemaining

  function openEdit(b: Budget) {
    setEditingBudget(b)
    setForm({
      projectId: relationId(b.project) ?? "",
      totalAmount: String(b.totalAmount),
      currency: b.currency,
      notes: b.notes || "",
    })
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedProject) {
      toast({ title: "Validation Error", description: "Select a project first", variant: "destructive" })
      return
    }
    if (!budgetFormValid) {
      toast({ title: "Validation Error", description: "Enter an amount greater than 0 and a three-letter currency code", variant: "destructive" })
      return
    }
    startTransition(async () => {
      try {
        await createBudget({
          projectId: selectedProject,
          totalAmount: budgetAmount,
          currency: form.currency.trim().toUpperCase() || "INR",
          notes: form.notes || undefined,
        })
        toast({ title: "Budget created" })
        setCreateOpen(false)
        setForm({ ...emptyBudgetForm })
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to create budget"), variant: "destructive" })
      }
    })
  }

  function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingBudget || !budgetFormValid) return
    startTransition(async () => {
      try {
        await updateBudget(editingBudget.$id, {
          totalAmount: budgetAmount,
          currency: form.currency.trim().toUpperCase() || "INR",
          notes: form.notes || null,
        })
        toast({ title: "Budget updated" })
        setEditingBudget(null)
        setForm({ ...emptyBudgetForm })
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to update budget"), variant: "destructive" })
      }
    })
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      if (!(await confirmDelete("this budget", "Its installments are removed too."))) return
      try {
        await deleteBudget(id)
        toast({ title: "Deleted", description: "Budget removed" })
        if (selectedBudget?.$id === id) setSelectedBudget(null)
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to delete budget"), variant: "destructive" })
      }
    })
  }

  function handleAddInstallment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedBudget || !installmentForm.dueDate) {
      toast({ title: "Validation Error", description: "Amount and due date are required", variant: "destructive" })
      return
    }
    if (!Number.isFinite(installmentAmount) || installmentAmount <= 0) {
      toast({ title: "Validation Error", description: "Installment amount must be greater than 0", variant: "destructive" })
      return
    }
    if (installmentAmount > installmentRemaining) {
      toast({ title: "Validation Error", description: `Installment exceeds the remaining budget of ${formatCurrency(Math.max(0, installmentRemaining), selectedBudget.currency)}`, variant: "destructive" })
      return
    }
    startTransition(async () => {
      try {
        await createInstallment({
          budgetId: selectedBudget.$id,
          amount: installmentAmount,
          dueDate: installmentForm.dueDate,
          notes: installmentForm.notes || undefined,
        })
        toast({ title: "Installment added" })
        setAddInstallmentOpen(false)
        setInstallmentForm({ ...emptyInstallmentForm })
        mutateInstallments()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to add installment"), variant: "destructive" })
      }
    })
  }

  function handleMarkPaid(inst: BudgetInstallment) {
    startTransition(async () => {
      try {
        await updateInstallment(inst.$id, { status: "paid", paidDate: new Date().toISOString() })
        toast({ title: "Marked as paid" })
        if (selectedBudget) mutateInstallments()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to update installment"), variant: "destructive" })
      }
    })
  }

  function handleDeleteInstallment(id: string) {
    startTransition(async () => {
      if (!(await confirmDelete("this installment"))) return
      try {
        await deleteInstallment(id)
        toast({ title: "Deleted" })
        if (selectedBudget) mutateInstallments()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to delete"), variant: "destructive" })
      }
    })
  }

  return (
    <div className="space-y-6">
      <FinanceReadOnlyNotice />
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Budgets" description="Project budgets and scheduled installments." />
        </div>
      </div>

      {/* Project Selector */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center">
            <Label htmlFor="budget-project-filter">Project</Label>
            <Select value={selectedProject} onValueChange={v => { setSelectedProject(v); setSelectedBudget(null) }} isDisabled={projectsLoading}>
              <SelectTrigger id="budget-project-filter" className="w-full sm:w-[300px]">
                <SelectValue placeholder={projectsLoading ? "Loading projects…" : "Select a project"} />
              </SelectTrigger>
              <SelectContent>
                {projects.map(p => <SelectItem key={p.$id} value={p.$id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {selectedProject && (
              <FormDialog
                open={createOpen}
                onOpenChange={setCreateOpen}
                title="New Budget"
                description="Add a budget for this project."
                pending={isPending}
                submitDisabled={!budgetFormValid}
                submitLabel="Create"
                pendingLabel="Creating..."
                onSubmit={handleCreate}
                trigger={<DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />Add Budget</Button></DialogTrigger>}
              >
                <div className="space-y-4">
                  <BudgetFormFields idPrefix="budget" values={form} onChange={patch => setForm(f => ({ ...f, ...patch }))} />
                </div>
              </FormDialog>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Recurring expenses (above the budgets/installments grid) */}
      <RecurringExpensesPanel projects={projects} defaultProjectId={selectedProject} />

      {!selectedProject ? (
        <EmptyState message="Select a project to manage its budgets." />
      ) : isLoading ? (
        <TableSkeleton />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Budgets List */}
          <Card>
            <CardContent className="p-0">
              {budgets.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">No budgets yet for this project.</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead isRowHeader>Amount</TableHead>
                      <TableHead>Currency</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead className="w-12"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {budgets.map(b => (
                      <TableRow key={b.$id} className={selectedBudget?.$id === b.$id ? "bg-muted-bg" : ""}>
                        <TableCell className="font-semibold">
                          <Button variant="ghost" size="sm" className="-mx-2 font-semibold" onClick={() => setSelectedBudget(b)} aria-label={`View installments for ${formatCurrency(b.totalAmount, b.currency)}`}>
                            {formatCurrency(b.totalAmount, b.currency)}
                          </Button>
                        </TableCell>
                        <TableCell><Badge variant="secondary">{b.currency}</Badge></TableCell>
                        <TableCell className="max-w-[150px] truncate text-muted-foreground">{b.notes || "—"}</TableCell>
                        <TableCell>
                          <RowActionsMenu label="Budget actions" onEdit={() => openEdit(b)} onDelete={() => handleDelete(b.$id)} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Installments Panel */}
          <Card>
            <CardContent className="pt-6">
              {!selectedBudget ? (
                <div className="py-12 text-center text-muted-foreground">
                  <ChevronRight className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  Select a budget to view installments
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg">{formatCurrency(selectedBudget.totalAmount, selectedBudget.currency)}</h3>
                      <p className="text-sm text-muted-foreground">Installments</p>
                    </div>
                    <FormDialog
                      open={addInstallmentOpen}
                      onOpenChange={setAddInstallmentOpen}
                      title="Add Installment"
                      description="Add a payment installment to this budget."
                      pending={isPending}
                      submitDisabled={!canAddInstallment}
                      submitLabel="Add"
                      pendingLabel="Adding..."
                      onSubmit={handleAddInstallment}
                      trigger={<DialogTrigger asChild><Button size="sm"><Plus className="h-4 w-4 mr-1" />Add</Button></DialogTrigger>}
                    >
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div><Label htmlFor="inst-amount">Amount *</Label><Input id="inst-amount" type="number" required min={0.01} step={0.01} max={Math.max(0, installmentRemaining)} value={installmentForm.amount} onChange={e => setInstallmentForm(f => ({ ...f, amount: e.target.value }))} />{installmentAmount > Math.max(0, installmentRemaining) && <p role="alert" className="text-sm text-destructive">Exceeds the remaining budget.</p>}</div>
                          <div><Label htmlFor="inst-due-date">Due Date *</Label><Input id="inst-due-date" type="date" required value={installmentForm.dueDate} onChange={e => setInstallmentForm(f => ({ ...f, dueDate: e.target.value }))} /></div>
                        </div>
                        <p className="text-sm text-muted-foreground">Remaining budget: {formatCurrency(Math.max(0, installmentRemaining), selectedBudget.currency)}</p>
                        <div><Label htmlFor="inst-notes">Notes</Label><Textarea id="inst-notes" value={installmentForm.notes} onChange={e => setInstallmentForm(f => ({ ...f, notes: e.target.value }))} /></div>
                      </div>
                    </FormDialog>
                  </div>

                  {selectedBudget.totalAmount > 0 && allocatedInstallments / selectedBudget.totalAmount >= 0.8 && (
                    <div role="status" className="rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm">
                      <span className="font-medium">
                        {allocatedInstallments >= selectedBudget.totalAmount ? "Budget fully allocated. " : "80% of this budget is allocated. "}
                      </span>
                      <span className="text-muted-foreground">
                        {formatCurrency(allocatedInstallments, selectedBudget.currency)} of {formatCurrency(selectedBudget.totalAmount, selectedBudget.currency)} is planned across installments.
                      </span>
                    </div>
                  )}

                  {/* Stats row */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center gap-2 p-3 rounded-lg border">
                      <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-sm font-medium">{formatCurrency(stats.paid, selectedBudget.currency)}</p>
                        <p className="text-xs text-muted-foreground">Paid</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 p-3 rounded-lg border">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-sm font-medium">{formatCurrency(stats.pending, selectedBudget.currency)}</p>
                        <p className="text-xs text-muted-foreground">Pending</p>
                      </div>
                    </div>
                  </div>

                  {loadingInstallments ? (
                    <div className="py-8 text-center text-muted-foreground">Loading...</div>
                  ) : installments.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground">No installments yet.</div>
                  ) : (
                    <div className="space-y-2">
                      {installments.map(inst => {
                        const cfg = getStatusMeta(installmentStatusConfig, inst.status, "pending")
                        return (
                          <div key={inst.$id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border">
                            <div className="flex items-center gap-3">
                              <div>
                                <p className="font-medium">{formatCurrency(inst.amount, selectedBudget.currency)}</p>
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <Calendar className="h-3 w-3" />
                                  Due: {formatDate(inst.dueDate)}
                                  {inst.paidDate && ` · Paid: ${formatDate(inst.paidDate)}`}
                                </div>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              {inst.status !== "paid" && (
                                <Button size="sm" variant="outline" className="min-h-11 sm:min-h-0" onClick={() => router.push(`/invoices?createFromInstallment=${inst.$id}`)}>
                                  <Receipt className="h-4 w-4 mr-1" /> Create invoice
                                </Button>
                              )}
                              <Badge variant={cfg.variant}>{cfg.label}</Badge>
                              <RowActionsMenu label="Installment actions" onDelete={() => handleDeleteInstallment(inst.$id)}>
                                {inst.status !== "paid" && (
                                  <DropdownMenuItem onClick={() => handleMarkPaid(inst)}>
                                    <CheckCircle2 className="h-4 w-4 mr-2" />Mark Paid
                                  </DropdownMenuItem>
                                )}
                              </RowActionsMenu>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Edit Budget Dialog */}
      <FormDialog
        open={!!editingBudget}
        onOpenChange={open => { if (!open) { setEditingBudget(null); setForm({ ...emptyBudgetForm }) } }}
        title="Edit Budget"
        description="Update budget details."
        pending={isPending}
        submitDisabled={!budgetFormValid}
        submitLabel="Save"
        pendingLabel="Saving..."
        onSubmit={handleUpdate}
      >
        <div className="space-y-4">
          <BudgetFormFields idPrefix="budget-edit" values={form} onChange={patch => setForm(f => ({ ...f, ...patch }))} />
        </div>
      </FormDialog>
    </div>
  )
}
