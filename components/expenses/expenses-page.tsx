"use client"

import { actionErrorMessage, toastActionError } from "@/lib/ui/action-error"
import { formatDate, localToday } from "@/lib/dates"
import { PageHeading } from "@/components/ui/page-heading"

import { useState, useTransition, useMemo, type FormEvent } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { RowActionsMenu } from "@/components/ui/row-actions-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
import { NONE_SELECT_VALUE, NoneSelectItem, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useExpenses, useProjects, useTasks } from "@/hooks/use-data"
import { createExpense, deleteExpense, updateExpense } from "@/lib/appwrite/data-actions"
import type { Expense, Project, Task } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import { formatCurrency } from "@/lib/finance/money"
import { nameById } from "@/lib/ui/names"
import {
  Plus, DollarSign, TrendingUp, Wallet, Filter,
  Trash2, Eye, Calendar, FolderKanban,
} from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"

// ── Constants ─────────────────────────────────────────────────────────────

const categories = [
  { value: "travel", label: "Travel" },
  { value: "software", label: "Software" },
  { value: "hardware", label: "Hardware" },
  { value: "contractor", label: "Contractor" },
  { value: "marketing", label: "Marketing" },
  { value: "office", label: "Office" },
  { value: "other", label: "Other" },
] as const

// ── Form State ────────────────────────────────────────────────────────────

interface ExpenseFormState {
  projectId: string
  taskId: string
  category: string
  amount: string
  gstAmount: string
  description: string
  expenseDate: string
}

function emptyExpenseForm(): ExpenseFormState {
  return {
    projectId: "",
    taskId: "",
    category: "",
    amount: "",
    gstAmount: "",
    description: "",
    expenseDate: localToday(),
  }
}

// ── Component ─────────────────────────────────────────────────────────────

export function ExpensesPage() {
  const { expenses, isLoading, mutate } = useExpenses()
  const { projects } = useProjects()
  const { tasks } = useTasks()
  const { toast } = useToast()

  const [selectedProject, setSelectedProject] = useState<string>("all")
  const [selectedCategory, setSelectedCategory] = useState<string>("all")
  const [addExpenseOpen, setAddExpenseOpen] = useState(false)
  const [viewingExpense, setViewingExpense] = useState<Expense | null>(null)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [form, setForm] = useState<ExpenseFormState>(emptyExpenseForm())
  const [isPending, startTransition] = useTransition()

  // ── Computed ───────────────────────────────────────────────────────────

  const allExpenses = useMemo<Expense[]>(() => expenses || [], [expenses])

  const filteredExpenses = useMemo(() => {
    return allExpenses.filter((e: Expense) => {
      if (selectedProject !== "all" && e.projectId !== selectedProject) return false
      if (selectedCategory !== "all" && e.category !== selectedCategory) return false
      return true
    })
  }, [allExpenses, selectedProject, selectedCategory])

  const stats = useMemo(() => {
    const total = allExpenses.reduce((s: number, e: Expense) => s + e.amount, 0)
    const thisMonth = allExpenses
      .filter((e: Expense) => {
        const d = new Date(e.expenseDate || e.$createdAt)
        const now = new Date()
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
      })
      .reduce((s: number, e: Expense) => s + e.amount, 0)
    const count = allExpenses.length
    return { total, thisMonth, count }
  }, [allExpenses])

  const projectTasks = useMemo(() => {
    if (!form.projectId) return []
    return (tasks || []).filter((t: Task) => t.projectId === form.projectId)
  }, [tasks, form.projectId])

  function getProjectName(projectId: string) {
    return nameById(projects || [], projectId)
  }

  // ── Handlers ──────────────────────────────────────────────────────────

  function handleAddExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.projectId || !form.category || !form.amount) {
      toast({ title: "Validation Error", description: "Project, category, and amount are required", variant: "destructive" })
      return
    }

    startTransition(async () => {
      try {
        if (editingExpense) {
          await updateExpense(editingExpense.$id, {
            taskId: form.taskId || null,
            category: form.category,
            amount: Number(form.amount),
            gstAmount: form.gstAmount ? Number(form.gstAmount) : null,
            description: form.description || null,
            expenseDate: form.expenseDate || null,
          })
          toast({ title: "Expense updated", description: `${formatCurrency(Number(form.amount))} expense updated` })
        } else {
          await createExpense({
            projectId: form.projectId,
            taskId: form.taskId || undefined,
            category: form.category,
            amount: Number(form.amount),
            gstAmount: form.gstAmount ? Number(form.gstAmount) : undefined,
            description: form.description || undefined,
            expenseDate: form.expenseDate || undefined,
          })
          toast({ title: "Expense added", description: `${formatCurrency(Number(form.amount))} expense recorded` })
        }
        setAddExpenseOpen(false)
        setEditingExpense(null)
        setForm(emptyExpenseForm())
        mutate()
      } catch (err: unknown) {
        toastActionError(toast, err, "Failed to add expense")
      }
    })
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      if (!(await confirmDelete("this expense"))) return
      try {
        await deleteExpense(id)
        toast({ title: "Deleted", description: "Expense removed" })
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to delete expense"), variant: "destructive" })
      }
    })
  }

  // ── Loading ───────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <PageHeading title="Expenses" description="Project costs and receipts." />
        </div>
        <TableSkeleton />
      </div>
    )
  }

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Expenses" description="Project costs and receipts." />
          <p className="text-muted-foreground">
            {allExpenses.length} expense{allExpenses.length !== 1 ? "s" : ""} recorded
          </p>
        </div>
        <FormDialog
          open={addExpenseOpen || editingExpense !== null}
          onOpenChange={(open) => {
            setAddExpenseOpen(open)
            if (!open) { setEditingExpense(null); setForm(emptyExpenseForm()) }
          }}
          title={editingExpense ? "Edit Expense" : "Add Expense"}
          description={editingExpense ? "Update this project expense. Its project cannot be changed — delete and re-add to move it." : "Record a new project expense"}
          pending={isPending}
          submitLabel={editingExpense ? "Save changes" : "Add Expense"}
          pendingLabel={editingExpense ? "Saving..." : "Adding..."}
          onSubmit={handleAddExpense}
          contentClassName="sm:max-w-[500px]"
          trigger={<DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" /> Add Expense</Button></DialogTrigger>}
        >
          <div className="space-y-4">
              {/* Project + Task */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="exp-project">Project *</Label>
                  <Select value={form.projectId} onValueChange={(v) => setForm({ ...form, projectId: v, taskId: "" })} isDisabled={editingExpense !== null}>
                    <SelectTrigger id="exp-project"><SelectValue placeholder="Select project" /></SelectTrigger>
                    <SelectContent>
                      {(projects || []).map((p: Project) => (
                        <SelectItem key={p.$id} value={p.$id}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="exp-task">Task</Label>
                  <Select value={form.taskId || "none"} onValueChange={(v) => setForm({ ...form, taskId: v === NONE_SELECT_VALUE ? "" : v })}>
                    <SelectTrigger id="exp-task"><SelectValue placeholder="Optional" /></SelectTrigger>
                    <SelectContent>
                      <NoneSelectItem />
                      {projectTasks.map((t: Task) => (
                        <SelectItem key={t.$id} value={t.$id}>{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Category + Amount */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="exp-category">Category *</Label>
                  <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                    <SelectTrigger id="exp-category"><SelectValue placeholder="Select category" /></SelectTrigger>
                    <SelectContent>
                      {categories.map((cat) => (
                        <SelectItem key={cat.value} value={cat.value}>{cat.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="exp-amount">Amount (₹) *</Label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="exp-amount"
                      type="number"
                      min={0.01}
                      step={0.01}
                      value={form.amount}
                      onChange={(e) => setForm({ ...form, amount: e.target.value })}
                      placeholder="0.00"
                      className="pl-9"
                    />
                  </div>
                </div>
              </div>

              {/* GST + Date */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="exp-gst">GST Amount (₹)</Label>
                  <Input
                    id="exp-gst"
                    type="number"
                    min={0}
                    step={0.01}
                    value={form.gstAmount}
                    onChange={(e) => setForm({ ...form, gstAmount: e.target.value })}
                    placeholder="0.00"
                  />
                  <p className="text-xs text-muted-foreground">GST charged on this expense (input credit)</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="exp-date">Expense Date</Label>
                  <Input
                    id="exp-date"
                    type="date"
                    value={form.expenseDate}
                    onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                  />
                </div>
              </div>

              {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="exp-description">Description</Label>
              <Textarea
                id="exp-description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Notes about this expense..."
                rows={2}
              />
            </div>
          </div>
        </FormDialog>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="p-4 flex items-center gap-4">
            <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
              <DollarSign className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Expenses</p>
              <p className="text-2xl font-bold">{formatCurrency(stats.total)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-4">
            <div className="h-12 w-12 rounded-lg bg-muted-foreground/10 flex items-center justify-center">
              <TrendingUp className="h-6 w-6 text-muted-foreground" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">This Month</p>
              <p className="text-2xl font-bold">{formatCurrency(stats.thisMonth)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-4">
            <div className="h-12 w-12 rounded-lg bg-muted-foreground/10 flex items-center justify-center">
              <Wallet className="h-6 w-6 text-muted-foreground" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Records</p>
              <p className="text-2xl font-bold">{stats.count}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <Filter className="h-4 w-4 text-muted-foreground" />
        <Select value={selectedProject} onValueChange={setSelectedProject}>
          <SelectTrigger className="w-48"><SelectValue placeholder="Project" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Projects</SelectItem>
            {(projects || []).map((p: Project) => (
              <SelectItem key={p.$id} value={p.$id}>{p.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={selectedCategory} onValueChange={setSelectedCategory}>
          <SelectTrigger className="w-40"><SelectValue placeholder="Category" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {categories.map((cat) => (
              <SelectItem key={cat.value} value={cat.value}>{cat.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Expenses Table */}
      <Card>
        <CardContent className="p-0">
          {filteredExpenses.length === 0 ? (
            <div className="p-12 text-center">
              <Wallet className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-medium mb-2">No expenses recorded</h3>
              <p className="text-sm text-muted-foreground mb-4">Start tracking your project expenses</p>
              <Button onClick={() => setAddExpenseOpen(true)}>
                <Plus className="h-4 w-4 mr-2" /> Add First Expense
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead isRowHeader>Project</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredExpenses.map((expense: Expense) => (
                  <TableRow key={expense.$id}>
                    <TableCell className="font-medium">{getProjectName(expense.projectId)}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{expense.category}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground max-w-[200px] truncate">
                      {expense.description || "—"}
                    </TableCell>
                    <TableCell className="text-right font-semibold">{formatCurrency(expense.amount)}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(expense.expenseDate || expense.$createdAt)}
                    </TableCell>
                    <TableCell>
                      <RowActionsMenu label="Expense actions" onDelete={() => handleDelete(expense.$id)}>
                        <DropdownMenuItem onClick={() => setViewingExpense(expense)}>
                          <Eye className="h-4 w-4 mr-2" /> View
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                      </RowActionsMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* View Expense Dialog */}
      <Dialog open={!!viewingExpense} onOpenChange={(open) => !open && setViewingExpense(null)}>
        <DialogContent className="sm:max-w-[450px]">
          {viewingExpense && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <DollarSign className="h-5 w-5 text-primary" />
                  Expense Details
                </DialogTitle>
                <DialogDescription>View expense information</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="text-center p-4 bg-primary/10 rounded-lg">
                  <p className="text-sm text-muted-foreground">Amount</p>
                  <p className="text-3xl font-bold text-primary">{formatCurrency(viewingExpense.amount)}</p>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
                  <div>
                    <span className="text-muted-foreground">Project</span>
                    <p className="font-medium flex items-center gap-1 mt-1">
                      <FolderKanban className="h-4 w-4 text-primary" />
                      {getProjectName(viewingExpense.projectId)}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Category</span>
                    <p className="mt-1"><Badge variant="secondary">{viewingExpense.category}</Badge></p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">GST Amount</span>
                    <p className="font-medium mt-1">{viewingExpense.gstAmount != null ? formatCurrency(viewingExpense.gstAmount) : "—"}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Date</span>
                    <p className="font-medium flex items-center gap-1 mt-1">
                      <Calendar className="h-4 w-4" />
                      {formatDate(viewingExpense.expenseDate || viewingExpense.$createdAt, "en-IN", {
                        weekday: "short",
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Added By</span>
                    <p className="font-medium mt-1">{viewingExpense.addedBy || "System"}</p>
                  </div>
                </div>
                {viewingExpense.description && (
                  <div className="text-sm">
                    <span className="text-muted-foreground">Description</span>
                    <p className="mt-1">{viewingExpense.description}</p>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setViewingExpense(null)}>Close</Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditingExpense(viewingExpense)
                    setForm({
                      projectId: viewingExpense.projectId,
                      taskId: viewingExpense.taskId ?? "",
                      category: viewingExpense.category,
                      amount: String(viewingExpense.amount),
                      gstAmount: viewingExpense.gstAmount != null ? String(viewingExpense.gstAmount) : "",
                      description: viewingExpense.description ?? "",
                      expenseDate: viewingExpense.expenseDate ? viewingExpense.expenseDate.slice(0, 10) : "",
                    })
                    setViewingExpense(null)
                  }}
                >
                  Edit
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => { handleDelete(viewingExpense.$id); setViewingExpense(null) }}
                  disabled={isPending}
                >
                  <Trash2 className="h-4 w-4 mr-2" /> Delete
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
