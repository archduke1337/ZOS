"use client"

import { FinanceReadOnlyNotice } from "@/components/finance/finance-readonly-notice"
import { actionErrorMessage, toastActionError } from "@/lib/ui/action-error"
import { formatDate } from "@/lib/dates"
import { relationId } from "@/lib/appwrite/activity-project"
import { PageHeading } from "@/components/ui/page-heading"

import { useState, useTransition } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { NONE_SELECT_VALUE, NoneSelectItem, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useInvoicesInfinite, useInvoiceStats, useClients, useProjects, useWorkspacePayments, usePaymentProviders } from "@/hooks/use-data"
import { PaymentOptions } from "@/components/payments/payment-options"
import { createInvoice, createStaffPaymentLink, updateInvoice, deleteInvoice, recordPayment, getInvoice, getInvoiceItems } from "@/lib/appwrite/data-actions"
import { useToast } from "@/hooks/use-toast"
import { formatCurrency } from "@/lib/finance/money"
import { remainingCents } from "@/lib/finance/invoice-state"
import { calculateDocumentTotals } from "@/lib/finance/documents"
import { DraftLineItemsEditor, LineItemsEditor as DocumentLineItemsEditor, type LineItem as DocumentLineItem } from "@/components/finance/line-items-editor"
import type { Invoice, Client, Project } from "@/lib/appwrite/types"
import {
  Plus, MoreHorizontal, Send, Trash2, FileText,
  Filter, TrendingUp, Clock, CheckCircle2, AlertTriangle, Eye,
  X, CreditCard,
} from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"
import { clientNameFor, getStatusMeta, invoiceStatusConfig } from "@/lib/ui/status"

// ── Helpers ───────────────────────────────────────────────────────────────

const statusConfig = invoiceStatusConfig

const paymentMethods = [
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "upi", label: "UPI" },
  { value: "cash", label: "Cash" },
  { value: "cheque", label: "Cheque" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
]

function generateInvoiceNumber(): string {
  const date = new Date()
  const y = date.getFullYear().toString().slice(-2)
  const m = (date.getMonth() + 1).toString().padStart(2, "0")
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `INV-${y}${m}-${rand}`
}

// ── Line Item Editor ──────────────────────────────────────────────────────

interface LineItem {
  description: string
  quantity: number
  unitPrice: number
}

// ── Main Component ────────────────────────────────────────────────────────

interface InvoiceFormState {
  clientId: string
  projectId: string
  invoiceNumber: string
  issueDate: string
  dueDate: string
  taxRate: number
  discount: number
  notes: string
  internalNotes: string
  upiId: string
  items: LineItem[]
}

const emptyForm: InvoiceFormState = {
  clientId: "",
  projectId: "",
  invoiceNumber: generateInvoiceNumber(),
  issueDate: new Date().toISOString().split("T")[0],
  dueDate: "",
  taxRate: 18,
  discount: 0,
  notes: "",
  internalNotes: "",
  upiId: "",
  items: [{ description: "", quantity: 1, unitPrice: 0 }],
}

export function InvoicesPage() {
  const [selectedStatus, setSelectedStatus] = useState<string>("all")
  const [selectedClient, setSelectedClient] = useState<string>("all")

  const { invoices, isLoading, mutate, loadMore, canLoadMore } = useInvoicesInfinite(selectedStatus, selectedClient)
  const { stats: invoiceStats, isError: statsError, refresh: refreshStats } = useInvoiceStats()
  const { clients, isLoading: clientsLoading } = useClients()
  const { projects } = useProjects()
  const { toast } = useToast()

  const { payments, isLoading: paymentsLoading, refresh: refreshPayments } = useWorkspacePayments()
  const { providers: paymentProviders } = usePaymentProviders()
  const [addInvoiceOpen, setAddInvoiceOpen] = useState(false)
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null)
  const [invoiceLines, setInvoiceLines] = useState<DocumentLineItem[]>([])

  const toLines = (items: { $id: string; description: string; quantity: number; unitPrice: number; amount?: number }[]) =>
    items.map(item => ({ $id: item.$id, description: item.description, quantity: item.quantity, unitPrice: item.unitPrice, amount: item.amount }))

  const openInvoice = (invoice: Invoice) => {
    setViewInvoice(invoice)
    setInvoiceLines([])
    startTransition(async () => {
      try {
        setInvoiceLines(toLines(await getInvoiceItems(invoice.$id)))
      } catch {
        setInvoiceLines([])
      }
    })
  }
  const [paymentDialogInvoice, setPaymentDialogInvoice] = useState<Invoice | null>(null)
  const [isPending, startTransition] = useTransition()

  const [form, setForm] = useState<InvoiceFormState>({ ...emptyForm })
  const [paymentForm, setPaymentForm] = useState({
    amount: 0,
    paymentDate: new Date().toISOString().split("T")[0],
    paymentMethod: "bank_transfer",
    reference: "",
    notes: "",
  })

  // ── Computed values ───────────────────────────────────────────────────

  // Filtering happens server-side (the infinite hook keys pages by it);
  // KPI totals come from the stats action so they cover every invoice,
  // not just the loaded pages.
  const filteredInvoices = invoices
  const stats = invoiceStats ?? { totalInvoiced: 0, collected: 0, outstanding: 0, overdue: 0 }
  const paymentsError = statsError
  const statsTotal = invoiceStats?.total ?? invoices.length

  // Preview with the server's own totals (same rounding and rules), falling
  // back to raw sums while the form is still incomplete.
  const previewItems = form.items.filter(i => i.description.trim() && i.unitPrice > 0)
  const rawSubtotal = previewItems.reduce((s, i) => s + i.quantity * i.unitPrice, 0)
  const previewTotals = (() => {
    try {
      return previewItems.length > 0
        ? calculateDocumentTotals(previewItems, form.taxRate || 0, form.discount || 0)
        : null
    } catch {
      return null
    }
  })()
  const formSubtotal = previewTotals?.subtotal ?? rawSubtotal
  const formTax = previewTotals?.taxAmount ?? rawSubtotal * (form.taxRate / 100)
  const formTotal = previewTotals?.total ?? rawSubtotal + formTax - form.discount

  // ── Handlers ──────────────────────────────────────────────────────────

  function handleCreateInvoice() {
    if (!form.clientId) {
      toast({ title: "Error", description: "Please select a client", variant: "destructive" })
      return
    }
    const validItems = form.items.filter((i) => i.description.trim() && i.unitPrice > 0)
    if (validItems.length === 0) {
      toast({ title: "Error", description: "Add at least one valid line item", variant: "destructive" })
      return
    }

    startTransition(async () => {
      try {
        await createInvoice({
          clientId: form.clientId,
          projectId: form.projectId || undefined,
          invoiceNumber: form.invoiceNumber,
          items: validItems.map((i) => ({
            description: i.description,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
          })),
          taxRate: form.taxRate,
          discount: form.discount,
          issueDate: form.issueDate,
          dueDate: form.dueDate,
          notes: form.notes || undefined,
          internalNotes: form.internalNotes || undefined,
          upiId: form.upiId || undefined,
        })
        toast({ title: "Invoice created", description: `Invoice ${form.invoiceNumber} created successfully` })
        setAddInvoiceOpen(false)
        setForm({ ...emptyForm, invoiceNumber: generateInvoiceNumber() })
        mutate(); refreshStats()
      } catch (err: unknown) {
        toastActionError(toast, err, "Failed to create invoice")
      }
    })
  }

  function handleStatusChange(invoice: Invoice, status: string) {
    startTransition(async () => {
      try {
        await updateInvoice(invoice.$id, { status })
        toast({ title: "Status updated", description: `${invoice.invoiceNumber} → ${statusConfig[status]?.label || status}` })
        mutate(); refreshStats()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to update status"), variant: "destructive" })
      }
    })
  }

  function handleDelete(invoice: Invoice) {
    if (!confirmDelete(`invoice ${invoice.invoiceNumber}`, "Its payment history and line items are removed too.")) return
    startTransition(async () => {
      try {
        await deleteInvoice(invoice.$id)
        toast({ title: "Deleted", description: `${invoice.invoiceNumber} deleted` })
        mutate(); refreshStats()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to delete invoice"), variant: "destructive" })
      }
    })
  }

  function handleRecordPayment() {
    if (!paymentDialogInvoice) return
    if (paymentForm.amount <= 0) {
      toast({ title: "Error", description: "Payment amount must be greater than 0", variant: "destructive" })
      return
    }

    startTransition(async () => {
      try {
        await recordPayment({
          invoiceId: paymentDialogInvoice.$id,
          amount: paymentForm.amount,
          paymentDate: paymentForm.paymentDate,
          paymentMethod: paymentForm.paymentMethod,
          reference: paymentForm.reference || undefined,
          notes: paymentForm.notes || undefined,
        })
        toast({ title: "Payment recorded", description: `${formatCurrency(paymentForm.amount)} recorded for ${paymentDialogInvoice.invoiceNumber}` })
        setPaymentDialogInvoice(null)
        setPaymentForm({ amount: 0, paymentDate: new Date().toISOString().split("T")[0], paymentMethod: "bank_transfer", reference: "", notes: "" })
        mutate(); refreshStats()
        refreshPayments()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to record payment"), variant: "destructive" })
      }
    })
  }

  // ── Loading State ─────────────────────────────────────────────────────

  if (isLoading || clientsLoading || paymentsLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <PageHeading title="Invoices" description="Issued invoices and payment status." />
          </div>
        </div>
        <TableSkeleton />
      </div>
    )
  }

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      <FinanceReadOnlyNotice />
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Invoices" description="Issued invoices and payment status." />
          <p className="text-muted-foreground">
            {statsTotal} invoice{statsTotal !== 1 ? "s" : ""} total
          </p>
        </div>
        <Dialog open={addInvoiceOpen} onOpenChange={(open) => {
          setAddInvoiceOpen(open)
          if (!open) setForm({ ...emptyForm, invoiceNumber: generateInvoiceNumber() })
        }}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" /> New Invoice</Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create Invoice</DialogTitle>
              <DialogDescription>Create a new invoice for a client</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              {/* Client + Project */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="inv-client">Client *</Label>
                  <Select value={form.clientId} onValueChange={(v) => setForm({ ...form, clientId: v })}>
                    <SelectTrigger id="inv-client"><SelectValue placeholder="Select client" /></SelectTrigger>
                    <SelectContent>
                      {(clients || []).map((c: Client) => (
                        <SelectItem key={c.$id} value={c.$id}>{c.name}</SelectItem>
                      ))}
                </SelectContent>
                </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inv-project">Project</Label>
                  <Select value={form.projectId || "none"} onValueChange={(v) => setForm({ ...form, projectId: v === NONE_SELECT_VALUE ? "" : v })}>
                    <SelectTrigger id="inv-project"><SelectValue placeholder="No project" /></SelectTrigger>
                    <SelectContent>
                      <NoneSelectItem />
                      {(projects || []).map((p: Project) => (
                        <SelectItem key={p.$id} value={p.$id}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Invoice Number + Dates */}
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="inv-number">Invoice # *</Label>
                  <Input id="inv-number" value={form.invoiceNumber} onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inv-issue-date">Issue Date *</Label>
                  <Input id="inv-issue-date" type="date" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inv-due-date">Due Date *</Label>
                  <Input id="inv-due-date" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
                </div>
              </div>

              {/* Line Items */}
              <DraftLineItemsEditor
                items={form.items}
                onChange={(items) => setForm({ ...form, items })}
              />

              {/* Tax, Discount, Total */}
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="inv-tax-rate">Tax Rate (%)</Label>
                  <Input
                    id="inv-tax-rate"
                    type="number"
                    min={0}
                    max={100}
                    value={form.taxRate}
                    onChange={(e) => setForm({ ...form, taxRate: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inv-discount">Discount (₹)</Label>
                  <Input
                    id="inv-discount"
                    type="number"
                    min={0}
                    value={form.discount}
                    onChange={(e) => setForm({ ...form, discount: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1 pt-4">
                  <div className="text-sm text-muted-foreground">Subtotal: {formatCurrency(formSubtotal)}</div>
                  <div className="text-sm text-muted-foreground">Tax: {formatCurrency(formTax)}</div>
                  <div className="text-lg font-bold">Total: {formatCurrency(formTotal)}</div>
                </div>
              </div>

              {/* Notes & UPI */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="inv-notes">Notes (client-visible)</Label>
                  <Textarea
                    id="inv-notes"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="Payment terms, thank you note, etc."
                    rows={3}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inv-internal-notes">Internal notes (staff only)</Label>
                  <Textarea
                    id="inv-internal-notes"
                    value={form.internalNotes}
                    onChange={(e) => setForm({ ...form, internalNotes: e.target.value })}
                    placeholder="Working notes — never shown in the client portal"
                    rows={3}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inv-upi">UPI ID</Label>
                  <Input
                    value={form.upiId}
                    onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                    id="inv-upi"
                    placeholder="yourname@upi"
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddInvoiceOpen(false)}>Cancel</Button>
              <Button onClick={handleCreateInvoice} disabled={isPending}>
                {isPending ? "Creating..." : "Create Invoice"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Invoiced</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(stats.totalInvoiced)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Payments received</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-neutral-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-neutral-600">{paymentsError ? "Unavailable" : formatCurrency(stats.collected)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Outstanding</CardTitle>
            <Clock className="h-4 w-4 text-neutral-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-neutral-600">{paymentsError ? "Unavailable" : formatCurrency(stats.outstanding)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Overdue balance</CardTitle>
            <AlertTriangle className="h-4 w-4 text-neutral-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-neutral-600">{paymentsError ? "Unavailable" : formatCurrency(stats.overdue)}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <Filter className="h-4 w-4 text-muted-foreground" />
        <Select value={selectedStatus} onValueChange={setSelectedStatus}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {Object.entries(statusConfig).map(([key, { label }]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={selectedClient} onValueChange={setSelectedClient}>
          <SelectTrigger className="w-[200px]"><SelectValue placeholder="Client" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Clients</SelectItem>
            {(clients || []).map((c: Client) => (
              <SelectItem key={c.$id} value={c.$id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Invoice Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead isRowHeader>Invoice #</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Issue Date</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[50px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredInvoices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    {statsTotal === 0
                      ? "No invoices have been created."
                      : "No invoices match the selected filters."}
                  </TableCell>
                </TableRow>
              ) : (
                filteredInvoices.map((inv: Invoice) => {
                  const sc = getStatusMeta(statusConfig, inv.status, "draft")
                  return (
                    <TableRow key={inv.$id}>
                      <TableCell className="font-medium">{inv.invoiceNumber}</TableCell>
                      <TableCell>{clientNameFor(clients || [], inv.client)}</TableCell>
                      <TableCell>{formatDate(inv.issueDate)}</TableCell>
                      <TableCell>{formatDate(inv.dueDate)}</TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(inv.total)}</TableCell>
                      <TableCell>
                        <Badge variant={sc.variant}>{sc.label}</Badge>
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label="Invoice actions"><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openInvoice(inv)}>
                              <Eye className="h-4 w-4 mr-2" /> View
                            </DropdownMenuItem>
                            {inv.status === "draft" && (
                              <DropdownMenuItem onClick={() => handleStatusChange(inv, "sent")}>
                                <Send className="h-4 w-4 mr-2" /> Mark as Sent
                              </DropdownMenuItem>
                            )}
                            {["sent", "partially_paid", "overdue"].includes(inv.status) && (
                              <DropdownMenuItem onClick={() => setPaymentDialogInvoice(inv)}>
                                <CreditCard className="h-4 w-4 mr-2" /> Record Payment
                              </DropdownMenuItem>
                            )}
                            {inv.status !== "paid" && inv.status !== "cancelled" && (
                              <DropdownMenuItem onClick={() => handleStatusChange(inv, "overdue")}>
                                <AlertTriangle className="h-4 w-4 mr-2" /> Mark Overdue
                              </DropdownMenuItem>
                            )}
                            {inv.status !== "cancelled" && inv.status !== "paid" && (
                              <DropdownMenuItem onClick={() => { if (window.confirm(`Cancel invoice ${inv.invoiceNumber}? Payments must be reversed and the invoice cannot be reactivated.`)) handleStatusChange(inv, "cancelled") }}>
                                <X className="h-4 w-4 mr-2" /> Cancel
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => handleDelete(inv)} className="text-destructive">
                              <Trash2 className="h-4 w-4 mr-2" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {canLoadMore && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={loadMore}>
            Load more invoices ({invoices.length} loaded)
          </Button>
        </div>
      )}

      {/* View Invoice Dialog */}
      <Dialog open={!!viewInvoice} onOpenChange={(open) => !open && setViewInvoice(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              {viewInvoice?.invoiceNumber}
            </DialogTitle>
            <DialogDescription>Invoice details</DialogDescription>
          </DialogHeader>
          {viewInvoice && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-muted-foreground">Client</span>
                  <p className="font-medium">{clientNameFor(clients || [], viewInvoice.client)}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Status</span>
                  <p><Badge variant={getStatusMeta(statusConfig, viewInvoice.status, "draft").variant}>{getStatusMeta(statusConfig, viewInvoice.status, "draft").label}</Badge></p>
                </div>
                <div>
                  <span className="text-muted-foreground">Issue Date</span>
                  <p className="font-medium">{formatDate(viewInvoice.issueDate)}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Due Date</span>
                  <p className="font-medium">{formatDate(viewInvoice.dueDate)}</p>
                </div>
              </div>

              {viewInvoice.status !== "cancelled" && viewInvoice.status !== "paid" && (
                <DocumentLineItemsEditor
                  kind="invoice"
                  documentId={viewInvoice.$id}
                  items={invoiceLines}
                  onChanged={async () => {
                    const [items, fresh] = await Promise.all([
                      getInvoiceItems(viewInvoice.$id),
                      getInvoice(viewInvoice.$id),
                    ])
                    setInvoiceLines(toLines(items))
                    setViewInvoice(fresh)
                    mutate(); refreshStats()
                  }}
                />
              )}

              <div className="border rounded-lg p-3 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span>{formatCurrency(viewInvoice.subtotal)}</span>
                </div>
                {(viewInvoice.taxRate ?? 0) > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Tax ({viewInvoice.taxRate}%)</span>
                    <span>{formatCurrency(viewInvoice.taxAmount ?? 0)}</span>
                  </div>
                )}
                {(viewInvoice.discount ?? 0) > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Discount</span>
                    <span>-{formatCurrency(viewInvoice.discount ?? 0)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold border-t pt-2">
                  <span>Total</span>
                  <span>{formatCurrency(viewInvoice.total)}</span>
                </div>
              </div>

              {viewInvoice.notes && (
                <div className="text-sm">
                  <span className="text-muted-foreground">Notes</span>
                  <p className="mt-1">{viewInvoice.notes}</p>
                </div>
              )}
              {viewInvoice.internalNotes && (
                <div className="text-sm">
                  <span className="text-muted-foreground">Internal notes (staff only)</span>
                  <p className="mt-1">{viewInvoice.internalNotes}</p>
                </div>
              )}
              {viewInvoice.upiId && (
                <div className="text-sm">
                  <span className="text-muted-foreground">UPI ID</span>
                  <p className="font-mono mt-1">{viewInvoice.upiId}</p>
                </div>
              )}

              {["sent", "partially_paid", "overdue"].includes(viewInvoice.status) && (
                <PaymentOptions
                  invoiceNumber={viewInvoice.invoiceNumber}
                  amount={Math.max(0, remainingCents(viewInvoice.total, payments.filter(p => relationId(p.invoice) === viewInvoice.$id))) / 100}
                  upiId={viewInvoice.upiId}
                  providers={paymentProviders}
                  showUnconfigured
                  onCreateLink={provider => createStaffPaymentLink(viewInvoice.$id, provider)}
                />
              )}

              <div className="flex gap-2 pt-2">
                {viewInvoice.status === "draft" && (
                  <Button size="sm" onClick={() => { handleStatusChange(viewInvoice, "sent"); setViewInvoice(null) }}>
                    <Send className="h-4 w-4 mr-1" /> Send
                  </Button>
                )}
                {["sent", "partially_paid", "overdue"].includes(viewInvoice.status) && (
                  <Button size="sm" onClick={() => { setPaymentDialogInvoice(viewInvoice); setViewInvoice(null) }}>
                    <CreditCard className="h-4 w-4 mr-1" /> Record Payment
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Record Payment Dialog */}
      <Dialog open={!!paymentDialogInvoice} onOpenChange={(open) => {
        if (!open) {
          setPaymentDialogInvoice(null)
          setPaymentForm({ amount: 0, paymentDate: new Date().toISOString().split("T")[0], paymentMethod: "bank_transfer", reference: "", notes: "" })
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>
              {paymentDialogInvoice && `Recording payment for ${paymentDialogInvoice.invoiceNumber} — Total: ${formatCurrency(paymentDialogInvoice.total)}`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Amount (₹) *</Label>
                <Input
                  type="number"
                  min={0.01}
                  step={0.01}
                  value={paymentForm.amount || ""}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-2">
                <Label>Payment Date *</Label>
                <Input
                  type="date"
                  value={paymentForm.paymentDate}
                  onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Payment Method *</Label>
              <Select value={paymentForm.paymentMethod} onValueChange={(v) => setPaymentForm({ ...paymentForm, paymentMethod: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {paymentMethods.map((pm) => (
                    <SelectItem key={pm.value} value={pm.value}>{pm.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Reference / Transaction ID</Label>
              <Input
                value={paymentForm.reference}
                onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })}
                placeholder="Transaction ID, cheque number, etc."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="inv-notes">Notes</Label>
              <Textarea
                value={paymentForm.notes}
                onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                placeholder="Optional notes"
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaymentDialogInvoice(null)}>Cancel</Button>
            <Button onClick={handleRecordPayment} disabled={isPending}>
              {isPending ? "Recording..." : "Record Payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
