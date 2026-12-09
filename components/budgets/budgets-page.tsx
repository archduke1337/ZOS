"use client"

import { FinanceReadOnlyNotice } from "@/components/finance/finance-readonly-notice"
import { actionErrorMessage } from "@/lib/ui/action-error"
import { formatDate } from "@/lib/dates"
import { relationId } from "@/lib/appwrite/activity-project"
import { formatCurrency } from "@/lib/finance/money"
import { PageHeading } from "@/components/ui/page-heading"

import { useState, useTransition, useMemo } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useBudgets, useProjects } from "@/hooks/use-data"
import {
  createBudget, updateBudget, deleteBudget,
  getInstallments, createInstallment, updateInstallment, deleteInstallment,
} from "@/lib/appwrite/data-actions"
import type { Budget, BudgetInstallment } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import {
  Plus, Trash2, MoreHorizontal, Pencil, ChevronRight, Calendar, CheckCircle2, Clock,
} from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"
import { installmentStatusConfig } from "@/lib/ui/status"

interface BudgetForm {
  projectId: string
  totalAmount: string
  currency: string
  notes: string
}

interface InstallmentForm {
  amount: string
  dueDate: string
  notes: string
}

const emptyBudgetForm: BudgetForm = { projectId: "", totalAmount: "", currency: "INR", notes: "" }
const emptyInstallmentForm: InstallmentForm = { amount: "", dueDate: "", notes: "" }

export function BudgetsPage() {
  const { projects } = useProjects()
  const [selectedProject, setSelectedProject] = useState<string>("")
  const { budgets, isLoading, mutate } = useBudgets(selectedProject || undefined)
  const { toast } = useToast()

  const [createOpen, setCreateOpen] = useState(false)
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null)
  const [form, setForm] = useState<BudgetForm>({ ...emptyBudgetForm })
  const [isPending, startTransition] = useTransition()

  // Installments
  const [selectedBudget, setSelectedBudget] = useState<Budget | null>(null)
  const [installments, setInstallments] = useState<BudgetInstallment[]>([])
  const [loadingInstallments, setLoadingInstallments] = useState(false)
  const [addInstallmentOpen, setAddInstallmentOpen] = useState(false)
  const [installmentForm, setInstallmentForm] = useState<InstallmentForm>({ ...emptyInstallmentForm })

  const stats = useMemo(() => {
    const total = budgets.reduce((s, b) => s + b.totalAmount, 0)
    const paid = installments.filter(i => i.status === "paid").reduce((s, i) => s + i.amount, 0)
    const pending = installments.filter(i => i.status === "pending").reduce((s, i) => s + i.amount, 0)
    return { total, paid, pending }
  }, [budgets, installments])

  async function loadInstallments(budget: Budget) {
    setSelectedBudget(budget)
    setLoadingInstallments(true)
    try {
      const result = await getInstallments(budget.$id)
      setInstallments(result)
    } catch {
      setInstallments([])
    }
    setLoadingInstallments(false)
  }

  function openEdit(b: Budget) {
    setEditingBudget(b)
    setForm({
      projectId: relationId(b.project) ?? "",
      totalAmount: String(b.totalAmount),
      currency: b.currency,
      notes: b.notes || "",
    })
  }

  function handleCreate() {
    if (!selectedProject || !form.totalAmount) {
      toast({ title: "Validation Error", description: "Project and amount are required", variant: "destructive" })
      return
    }
    startTransition(async () => {
      try {
        await createBudget({
          projectId: selectedProject,
          totalAmount: Number(form.totalAmount),
          currency: form.currency || "INR",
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

  function handleUpdate() {
    if (!editingBudget || !form.totalAmount) return
    startTransition(async () => {
      try {
        await updateBudget(editingBudget.$id, {
          totalAmount: Number(form.totalAmount),
          currency: form.currency || "INR",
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
    if (!confirmDelete("this budget", "Its installments are removed too.")) return
    startTransition(async () => {
      try {
        await deleteBudget(id)
        toast({ title: "Deleted", description: "Budget removed" })
        if (selectedBudget?.$id === id) { setSelectedBudget(null); setInstallments([]) }
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to delete budget"), variant: "destructive" })
      }
    })
  }

  function handleAddInstallment() {
    if (!selectedBudget || !installmentForm.amount || !installmentForm.dueDate) {
      toast({ title: "Validation Error", description: "Amount and due date are required", variant: "destructive" })
      return
    }
    startTransition(async () => {
      try {
        await createInstallment({
          budgetId: selectedBudget.$id,
          amount: Number(installmentForm.amount),
          dueDate: installmentForm.dueDate,
          notes: installmentForm.notes || undefined,
        })
        toast({ title: "Installment added" })
        setAddInstallmentOpen(false)
        setInstallmentForm({ ...emptyInstallmentForm })
        loadInstallments(selectedBudget)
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
        if (selectedBudget) loadInstallments(selectedBudget)
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to update installment"), variant: "destructive" })
      }
    })
  }

  function handleDeleteInstallment(id: string) {
    if (!confirmDelete("this installment")) return
    startTransition(async () => {
      try {
        await deleteInstallment(id)
        toast({ title: "Deleted" })
        if (selectedBudget) loadInstallments(selectedBudget)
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
          <div className="flex items-center gap-4">
            <Label htmlFor="budget-project-filter">Project</Label>
            <Select value={selectedProject} onValueChange={v => { setSelectedProject(v); setSelectedBudget(null); setInstallments([]) }}>
              <SelectTrigger id="budget-project-filter" className="w-[300px]">
                <SelectValue placeholder="Select a project" />
              </SelectTrigger>
              <SelectContent>
                {projects.map(p => <SelectItem key={p.$id} value={p.$id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {selectedProject && (
              <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogTrigger asChild>
                  <Button><Plus className="h-4 w-4 mr-2" />Add Budget</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>New Budget</DialogTitle>
                    <DialogDescription>Add a budget for this project.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div><Label htmlFor="budget-total-amount">Total Amount *</Label><Input type="number" id="budget-total-amount" value={form.totalAmount} onChange={e => setForm(f => ({ ...f, totalAmount: e.target.value }))} /></div>
                      <div><Label htmlFor="budget-currency">Currency</Label><Input id="budget-currency" value={form.currency} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))} placeholder="INR" /></div>
                    </div>
                    <div><Label htmlFor="budget-notes">Notes</Label><Textarea id="budget-notes" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} /></div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
                    <Button onClick={handleCreate} disabled={isPending}>{isPending ? "Creating..." : "Create"}</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </div>
        </CardContent>
      </Card>

      {!selectedProject ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">Select a project to manage its budgets.</CardContent></Card>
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
                      <TableRow key={b.$id} className={selectedBudget?.$id === b.$id ? "bg-muted" : ""}>
                        <TableCell className="font-semibold">
                          <Button variant="ghost" size="sm" className="-mx-2 font-semibold" onClick={() => loadInstallments(b)} aria-label={`View installments for ${formatCurrency(b.totalAmount, b.currency)}`}>
                            {formatCurrency(b.totalAmount, b.currency)}
                          </Button>
                        </TableCell>
                        <TableCell><Badge variant="secondary">{b.currency}</Badge></TableCell>
                        <TableCell className="max-w-[150px] truncate text-muted-foreground">{b.notes || "—"}</TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Budget actions"><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => openEdit(b)}><Pencil className="h-4 w-4 mr-2" />Edit</DropdownMenuItem>
                              <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(b.$id)}><Trash2 className="h-4 w-4 mr-2" />Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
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
                    <Dialog open={addInstallmentOpen} onOpenChange={setAddInstallmentOpen}>
                      <DialogTrigger asChild>
                        <Button size="sm"><Plus className="h-4 w-4 mr-1" />Add</Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Add Installment</DialogTitle>
                          <DialogDescription>Add a payment installment to this budget.</DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div className="grid grid-cols-2 gap-4">
                            <div><Label htmlFor="inst-amount">Amount *</Label><Input id="inst-amount" type="number" value={installmentForm.amount} onChange={e => setInstallmentForm(f => ({ ...f, amount: e.target.value }))} /></div>
                            <div><Label htmlFor="inst-due-date">Due Date *</Label><Input id="inst-due-date" type="date" value={installmentForm.dueDate} onChange={e => setInstallmentForm(f => ({ ...f, dueDate: e.target.value }))} /></div>
                          </div>
                          <div><Label htmlFor="inst-notes">Notes</Label><Textarea id="inst-notes" value={installmentForm.notes} onChange={e => setInstallmentForm(f => ({ ...f, notes: e.target.value }))} /></div>
                        </div>
                        <DialogFooter>
                          <Button variant="outline" onClick={() => setAddInstallmentOpen(false)}>Cancel</Button>
                          <Button onClick={handleAddInstallment} disabled={isPending}>{isPending ? "Adding..." : "Add"}</Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </div>

                  {/* Stats row */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center gap-2 p-3 rounded-lg border">
                      <CheckCircle2 className="h-4 w-4 text-neutral-500" />
                      <div>
                        <p className="text-sm font-medium">{formatCurrency(stats.paid, selectedBudget.currency)}</p>
                        <p className="text-xs text-muted-foreground">Paid</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 p-3 rounded-lg border">
                      <Clock className="h-4 w-4 text-neutral-500" />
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
                        const cfg = installmentStatusConfig[inst.status] || installmentStatusConfig.pending
                        return (
                          <div key={inst.$id} className="flex items-center justify-between p-3 rounded-lg border">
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
                            <div className="flex items-center gap-2">
                              <Badge variant={cfg.variant}>{cfg.label}</Badge>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Installment actions"><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></Button></DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  {inst.status !== "paid" && (
                                    <DropdownMenuItem onClick={() => handleMarkPaid(inst)}>
                                      <CheckCircle2 className="h-4 w-4 mr-2" />Mark Paid
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteInstallment(inst.$id)}>
                                    <Trash2 className="h-4 w-4 mr-2" />Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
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
      <Dialog open={!!editingBudget} onOpenChange={open => { if (!open) { setEditingBudget(null); setForm({ ...emptyBudgetForm }) } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Budget</DialogTitle>
            <DialogDescription>Update budget details.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label htmlFor="budget-edit-total-amount">Total Amount *</Label><Input type="number" id="budget-edit-total-amount" value={form.totalAmount} onChange={e => setForm(f => ({ ...f, totalAmount: e.target.value }))} /></div>
              <div><Label htmlFor="budget-edit-currency">Currency</Label><Input id="budget-edit-currency" value={form.currency} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))} /></div>
            </div>
            <div><Label htmlFor="budget-edit-notes">Notes</Label><Textarea id="budget-edit-notes" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditingBudget(null); setForm({ ...emptyBudgetForm }) }}>Cancel</Button>
            <Button onClick={handleUpdate} disabled={isPending}>{isPending ? "Saving..." : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
