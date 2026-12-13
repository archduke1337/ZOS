"use client"

import { FinanceReadOnlyNotice } from "@/components/finance/finance-readonly-notice"
import { actionErrorMessage, toastActionError } from "@/lib/ui/action-error"
import { formatDate, localDateKey, localToday, parseDateValue } from "@/lib/dates"
import { relationId } from "@/lib/appwrite/activity-project"
import { PageHeading } from "@/components/ui/page-heading"

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react"
import useSWR, { mutate as globalSWRMutate } from "swr"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useInvoiceItems, useInvoicesInfinite, useInvoiceStats, useClients, useProjects, useWorkspacePayments, usePaymentProviders } from "@/hooks/use-data"
import { PaymentOptions } from "@/components/payments/payment-options"
import { createCreditNote, createInvoice, createStaffPaymentLink, deleteCreditNote, getCreditNotes, refundGatewayPayment, resendStaffPaymentLinkNotification, sendInvoiceEmail, updateInvoice, deleteInvoice, recordPayment, getInvoice, getInvoiceItems, getInstallmentDraftSource, getQuotationDraftSource, getTimeLogsDraftSource, getRecurringInvoices, createRecurringInvoice, updateRecurringInvoice, deleteRecurringInvoice } from "@/lib/appwrite/data-actions"
import { useToast } from "@/hooks/use-toast"
import { currencyOrInr, formatCurrency } from "@/lib/finance/money"
import { randomNumericSuffix } from "@/lib/finance/documents"
import { creditsTotalCents, isPastDue, remainingCents } from "@/lib/finance/invoice-state"
import { useDocumentPreview } from "@/components/finance/use-document-preview"
import { DocumentTotalsSummary } from "@/components/finance/document-totals-summary"
import { ClientProjectFields, TaxDiscountFields } from "@/components/finance/document-builder-fields"
import { TemplatePicker } from "@/components/templates/template-picker"
import { FormDialog } from "@/components/ui/form-dialog"
import { DraftLineItemsEditor, LineItemsEditor as DocumentLineItemsEditor } from "@/components/finance/line-items-editor"
import type { Invoice, Client, RecurringInvoice } from "@/lib/appwrite/types"
import {
  Plus, MoreHorizontal, Send, Trash2, FileText, Copy,
  Filter, TrendingUp, Clock, CheckCircle2, AlertTriangle, Eye,
  X, CreditCard, Mail, Printer,
} from "lucide-react"
import { confirmAction, confirmDelete } from "@/lib/ui/confirm"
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

const currencyOptions = ["INR", "USD", "EUR", "GBP", "AED"]

function generateInvoiceNumber(): string {
  const date = new Date()
  const y = date.getFullYear().toString().slice(-2)
  const m = (date.getMonth() + 1).toString().padStart(2, "0")
  const rand = randomNumericSuffix(6)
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
  // Kept as text so the fields can be cleared while typing; parsed on use.
  taxRate: string
  discount: string
  currency: string
  notes: string
  internalNotes: string
  items: LineItem[]
  quotationId: string
  installmentId: string
  // Agency-controlled initiation: on create, send the invoice and issue the
  // Razorpay link immediately (client gets Razorpay SMS/email notification).
  initiatePayment: boolean
}

function dateInDays(days: number): string {
  const date = parseDateValue(localToday()) ?? new Date()
  date.setDate(date.getDate() + days)
  return localDateKey(date)
}

function freshPaymentForm(amount = 0) {
  return {
    amount,
    tdsAmount: 0,
    paymentDate: localToday(),
    paymentMethod: "bank_transfer",
    reference: "",
    notes: "",
  }
}

function emptyInvoiceForm(): InvoiceFormState {
  return {
    clientId: "",
    projectId: "",
    invoiceNumber: generateInvoiceNumber(),
    issueDate: localToday(),
    dueDate: dateInDays(14),
    taxRate: "18",
    discount: "",
    currency: "INR",
    notes: "",
    internalNotes: "",
    items: [{ description: "", quantity: 1, unitPrice: 0 }],
    quotationId: "",
    installmentId: "",
    initiatePayment: true,
  }
}

interface RecurringInvoiceForm {
  clientId: string
  amount: string
  intervalMonths: string
  nextDate: string
  description: string
  notes: string
}

function emptyRecurringInvoiceForm(): RecurringInvoiceForm {
  return { clientId: "", amount: "", intervalMonths: "1", nextDate: dateInDays(30), description: "", notes: "" }
}

const RECURRING_INTERVAL_OPTIONS = [
  { value: "1", label: "Every month" },
  { value: "3", label: "Every 3 months" },
  { value: "6", label: "Every 6 months" },
  { value: "12", label: "Every 12 months" },
]

function RecurringInvoicesPanel({ clients }: { clients: Client[] }) {
  const { toast } = useToast()
  const { data: recurringInvoices = [], isLoading, error: recurringError, mutate: mutateRecurring } = useSWR<RecurringInvoice[]>(
    ["recurringInvoices"],
    () => getRecurringInvoices(),
  )
  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState<RecurringInvoiceForm>(emptyRecurringInvoiceForm)
  const patchForm = (patch: Partial<RecurringInvoiceForm>) => setForm(current => ({ ...current, ...patch }))
  const [isPending, startTransition] = useTransition()
  const amount = Number(form.amount)
  const canCreate = Boolean(form.clientId && form.nextDate) && Number.isFinite(amount) && amount > 0

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canCreate) return
    startTransition(async () => {
      try {
        await createRecurringInvoice({
          clientId: form.clientId,
          amount,
          intervalMonths: Number(form.intervalMonths),
          nextDate: form.nextDate,
          description: form.description.trim() || undefined,
          notes: form.notes.trim() || undefined,
        })
        toast({ title: "Recurring invoice created", description: "The daily cron will draft an invoice on each due date — send it from this list when ready." })
        setCreateOpen(false)
        setForm(emptyRecurringInvoiceForm())
        mutateRecurring()
      } catch (error) {
        toastActionError(toast, error, "Failed to create the recurring invoice")
      }
    })
  }

  function handleToggle(row: RecurringInvoice) {
    startTransition(async () => {
      try {
        await updateRecurringInvoice(row.$id, { active: !row.active })
        toast({ title: row.active ? "Recurring invoice paused" : "Recurring invoice resumed" })
        mutateRecurring()
      } catch (error) {
        toastActionError(toast, error, "Failed to update the recurring invoice")
      }
    })
  }

  function handleDelete(row: RecurringInvoice) {
    startTransition(async () => {
      if (!(await confirmDelete("this recurring invoice schedule", "Future draft invoices for this schedule will stop being created."))) return
      try {
        await deleteRecurringInvoice(row.$id)
        toast({ title: "Recurring invoice deleted" })
        mutateRecurring()
      } catch (error) {
        toastActionError(toast, error, "Failed to delete the recurring invoice")
      }
    })
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium">Recurring billing</CardTitle>
        <FormDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          title="New recurring invoice"
          description="The daily cron drafts an invoice on each due date for you to send."
          pending={isPending}
          submitDisabled={!canCreate}
          submitLabel="Create"
          pendingLabel="Creating..."
          onSubmit={handleCreate}
          trigger={<DialogTrigger asChild><Button size="sm" variant="outline"><Plus className="h-4 w-4 mr-1" /> Add schedule</Button></DialogTrigger>}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="recurring-client">Client *</Label>
                <Select value={form.clientId} onValueChange={value => patchForm({ clientId: value })}>
                  <SelectTrigger id="recurring-client" className="w-full"><SelectValue placeholder="Select a client" /></SelectTrigger>
                  <SelectContent>
                    {clients.map(client => <SelectItem key={client.$id} value={client.$id}>{client.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="recurring-amount">Amount (₹) *</Label>
                <Input id="recurring-amount" type="number" required min={0.01} step={0.01} value={form.amount} onChange={e => patchForm({ amount: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="recurring-interval">Interval</Label>
                <Select value={form.intervalMonths} onValueChange={value => patchForm({ intervalMonths: value })}>
                  <SelectTrigger id="recurring-interval" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {RECURRING_INTERVAL_OPTIONS.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="recurring-next-date">First invoice date *</Label>
                <Input id="recurring-next-date" type="date" required value={form.nextDate} onChange={e => patchForm({ nextDate: e.target.value })} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="recurring-description">Description</Label>
                <Input id="recurring-description" value={form.description} maxLength={500} onChange={e => patchForm({ description: e.target.value })} placeholder="Monthly retainer, hosting, …" />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="recurring-notes">Notes</Label>
                <Textarea id="recurring-notes" rows={2} maxLength={2000} value={form.notes} onChange={e => patchForm({ notes: e.target.value })} />
              </div>
            </div>
          </div>
        </FormDialog>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading recurring invoices…</p>
        ) : recurringError ? (
          <p role="alert" className="text-sm text-destructive">Could not load recurring invoices.</p>
        ) : recurringInvoices.length === 0 ? (
          <p className="text-sm text-muted-foreground">No recurring invoices yet. Add a schedule and the daily cron will draft each invoice for you to send.</p>
        ) : (
          <div className="space-y-2">
            {recurringInvoices.map(row => (
              <div key={row.$id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                <div>
                  <p className="font-medium">{clients.find(client => client.$id === row.clientId)?.name ?? "Unknown client"} · {formatCurrency(row.amount)}</p>
                  <p className="text-xs text-muted-foreground">
                    {row.intervalMonths === 1 ? "Every month" : `Every ${row.intervalMonths} months`} · next {formatDate(row.nextDate)}{row.description ? ` · ${row.description}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={row.active ? "default" : "secondary"}>{row.active ? "Active" : "Paused"}</Badge>
                  <Button type="button" size="sm" variant="outline" disabled={isPending} onClick={() => handleToggle(row)}>{row.active ? "Pause" : "Resume"}</Button>
                  <Button type="button" size="icon" variant="ghost" disabled={isPending} aria-label="Delete recurring invoice" onClick={() => handleDelete(row)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function InvoicesPage() {
  const [selectedStatus, setSelectedStatus] = useState<string>("all")
  const [selectedClient, setSelectedClient] = useState<string>("all")
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  const { invoices, isLoading, mutate, loadMore, canLoadMore } = useInvoicesInfinite(selectedStatus, selectedClient)
  const { stats: invoiceStats, isError: statsError, refresh: refreshStats } = useInvoiceStats()
  const { clients, isLoading: clientsLoading } = useClients()
  const { projects } = useProjects()
  const { toast } = useToast()

  const { payments, credits: workspaceCredits, isError: paymentsLoadError, refresh: refreshPayments } = useWorkspacePayments()
  const creditCentsFor = (invoiceId: string) => creditsTotalCents(workspaceCredits.filter(c => c.invoiceId === invoiceId))
  const { providers: paymentProviders } = usePaymentProviders()
  const [addInvoiceOpen, setAddInvoiceOpen] = useState(false)
  const [viewInvoiceSnapshot, setViewInvoiceSnapshot] = useState<Invoice | null>(null)
  const setViewInvoice = setViewInvoiceSnapshot
  // Derive the dialog invoice from the live list by id (like quotes) so
  // polling/other-tab changes update status and totals instead of showing
  // the stale snapshot taken when the dialog opened.
  const viewInvoice = viewInvoiceSnapshot
    ? (invoices.find(inv => inv.$id === viewInvoiceSnapshot.$id) ?? viewInvoiceSnapshot)
    : null
  const { items: invoiceLines, isLoading: invoiceLinesLoading, mutate: mutateInvoiceItems } = useInvoiceItems(viewInvoice?.$id)

  const openInvoice = (invoice: Invoice) => {
    setViewInvoice(invoice)
  }
  const [paymentDialogInvoice, setPaymentDialogInvoice] = useState<Invoice | null>(null)
  const [isPending, startTransition] = useTransition()

  const [form, setForm] = useState<InvoiceFormState>(emptyInvoiceForm)
  const patchForm = (patch: Partial<InvoiceFormState>) => setForm(current => ({ ...current, ...patch }))
  const [paymentForm, setPaymentForm] = useState(freshPaymentForm)
  const patchPaymentForm = (patch: Partial<typeof paymentForm>) => setPaymentForm(current => ({ ...current, ...patch }))

  // ── Computed values ───────────────────────────────────────────────────

  // Filtering happens server-side (the infinite hook keys pages by it);
  // KPI totals come from the stats action so they cover every invoice,
  // not just the loaded pages.
  const filteredInvoices = invoices
  const allVisibleSelected = filteredInvoices.length > 0 && filteredInvoices.every(invoice => selectedIds.has(invoice.$id))
  const someVisibleSelected = filteredInvoices.some(invoice => selectedIds.has(invoice.$id))
  const stats = invoiceStats ?? { totalInvoiced: 0, collected: 0, outstanding: 0, overdue: 0 }
  const paymentsError = statsError
  const statsTotal = invoiceStats?.total ?? invoices.length

  // Preview with the server's own totals (same rounding and rules), falling
  // back to raw sums while the form is still incomplete.
  const taxRateValue = Number.parseFloat(form.taxRate) || 0
  const discountValue = Number.parseFloat(form.discount) || 0
  const { validItems, previewTotals, subtotal: formSubtotal, tax: formTax, total: formTotal } = useDocumentPreview(form.items, taxRateValue, discountValue)
  const dueBeforeIssue = Boolean(form.issueDate && form.dueDate && form.dueDate < form.issueDate)
  const amountsValid = Number.isFinite(taxRateValue) && taxRateValue >= 0 && taxRateValue <= 100
    && Number.isFinite(discountValue) && discountValue >= 0
  const discountExceedsTotal = Boolean(validItems.length > 0 && amountsValid && previewTotals === null)
  const canCreateInvoice = Boolean(form.clientId && form.invoiceNumber.trim() && form.issueDate && form.dueDate && !dueBeforeIssue)
    && amountsValid && validItems.length > 0 && previewTotals !== null && previewTotals.total > 0

  const paymentRemaining = paymentDialogInvoice
    ? Math.max(0, remainingCents(paymentDialogInvoice.total, payments.filter(p => relationId(p.invoice) === paymentDialogInvoice.$id)) - creditCentsFor(paymentDialogInvoice.$id)) / 100
    : 0
  const viewPayments = viewInvoice ? payments.filter(p => relationId(p.invoice) === viewInvoice.$id) : []
  const canRecordPayment = Boolean(paymentDialogInvoice && paymentForm.paymentDate && paymentForm.paymentMethod)
    && Number.isFinite(paymentForm.amount) && paymentForm.amount > 0
    && Number.isFinite(paymentForm.tdsAmount) && paymentForm.tdsAmount >= 0
    && paymentForm.amount + paymentForm.tdsAmount <= paymentRemaining
    // A failed payments load makes every balance read as the full total;
    // recording against that guess must be impossible, not just unlikely.
    && !paymentsLoadError

  // One idempotency key per dialog session: retrying after a lost response
  // replays the same key so the server returns the original payment.
  const paymentIdempotencyKeyRef = useRef<string | null>(null)
  function paymentIdempotencyKey() {
    paymentIdempotencyKeyRef.current ??= crypto.randomUUID()
    return paymentIdempotencyKeyRef.current
  }

  function openPaymentDialog(invoice: Invoice) {
    const remaining = Math.max(0, remainingCents(invoice.total, payments.filter(p => relationId(p.invoice) === invoice.$id)) - creditCentsFor(invoice.$id)) / 100
    paymentIdempotencyKeyRef.current = null
    setPaymentDialogInvoice(invoice)
    setPaymentForm(freshPaymentForm(Math.max(0, remaining)))
  }

  // One-shot draft prefill from the quotes/budgets "Create invoice" links.
  // The ref guard plus URL cleanup keep refresh/remount from refiring;
  // cleanup re-arms the guard only while the load is in flight so a
  // StrictMode remount retries instead of losing the draft.
  const draftSourceHandledRef = useRef(false)
  useEffect(() => {
    if (draftSourceHandledRef.current) return
    const params = new URLSearchParams(window.location.search)
    const createFromQuote = params.get("createFromQuote")
    const createFromInstallment = params.get("createFromInstallment")
    const createFromTime = params.get("createFromTime")
    const timeRate = params.get("rate")
    if (!createFromQuote && !createFromInstallment && !createFromTime) return
    draftSourceHandledRef.current = true
    let cancelled = false
    let settled = false
    const clearDraftParams = () => {
      params.delete("createFromQuote")
      params.delete("createFromInstallment")
      params.delete("createFromTime")
      params.delete("rate")
      const query = params.toString()
      window.history.replaceState(window.history.state, "", query ? `${window.location.pathname}?${query}` : window.location.pathname)
    }
    void (async () => {
      try {
        if (createFromQuote) {
          const source = await getQuotationDraftSource(createFromQuote)
          if (cancelled) return
          const items: LineItem[] = source.items.length > 0
            ? source.items.map(item => ({ description: item.description, quantity: item.quantity, unitPrice: item.unitPrice }))
            : [{ description: "", quantity: 1, unitPrice: 0 }]
          setForm(current => ({
            ...current,
            clientId: source.clientId ?? "",
            projectId: source.projectId ?? "",
            taxRate: String(source.taxRate ?? 0),
            discount: String(source.discount ?? 0),
            notes: source.notes ?? "",
            quotationId: createFromQuote,
            installmentId: "",
            items,
          }))
        } else if (createFromInstallment) {
          const source = await getInstallmentDraftSource(createFromInstallment)
          if (cancelled) return
          const installmentDueDate = localDateKey(source.dueDate)
          setForm(current => ({
            ...current,
            clientId: source.clientId ?? "",
            projectId: source.projectId ?? "",
            dueDate: installmentDueDate || current.dueDate,
            quotationId: "",
            installmentId: createFromInstallment,
            items: [{ description: source.itemDescription, quantity: 1, unitPrice: source.amount }],
          }))
        } else if (createFromTime) {
          const ids = createFromTime.split(",").map(id => id.trim()).filter(Boolean)
          const source = await getTimeLogsDraftSource(ids, Number(timeRate))
          if (cancelled) return
          setForm(current => ({
            ...current,
            clientId: source.clientId ?? "",
            projectId: source.projectId ?? "",
            quotationId: "",
            installmentId: "",
            items: source.items.map(item => ({ description: item.description, quantity: item.quantity, unitPrice: item.unitPrice })),
          }))
        }
        if (cancelled) return
        settled = true
        clearDraftParams()
        setAddInvoiceOpen(true)
        toast({ title: "Draft prefilled — review and create" })
      } catch (error) {
        if (cancelled) return
        settled = true
        clearDraftParams()
        toastActionError(toast, error, "Failed to load the draft source")
      }
    })()
    return () => {
      cancelled = true
      if (!settled) draftSourceHandledRef.current = false
    }
  }, [toast])

  // ?invoice= deep link: fetch the invoice and open its view dialog.
  const invoiceDeepLinkHandledRef = useRef(false)
  useEffect(() => {
    if (invoiceDeepLinkHandledRef.current) return
    const invoiceId = new URLSearchParams(window.location.search).get("invoice")
    if (!invoiceId) return
    invoiceDeepLinkHandledRef.current = true
    let cancelled = false
    let settled = false
    void (async () => {
      try {
        const invoice = await getInvoice(invoiceId)
        if (cancelled) return
        settled = true
        if (invoice) setViewInvoiceSnapshot(invoice)
        else toast({ title: "Invoice not found", description: "The linked invoice could not be found.", variant: "destructive" })
      } catch (error) {
        if (cancelled) return
        settled = true
        toastActionError(toast, error, "Failed to load the linked invoice")
      }
      if (!cancelled) {
        const params = new URLSearchParams(window.location.search)
        params.delete("invoice")
        const qs = params.toString()
        window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname)
      }
    })()
    return () => {
      cancelled = true
      if (!settled) invoiceDeepLinkHandledRef.current = false
    }
  }, [toast])

  // ── Handlers ──────────────────────────────────────────────────────────

  function handleCreateInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.clientId) {
      toast({ title: "Error", description: "Please select a client", variant: "destructive" })
      return
    }
    if (!form.invoiceNumber.trim()) {
      toast({ title: "Error", description: "Invoice number is required", variant: "destructive" })
      return
    }
    if (!form.issueDate || !form.dueDate) {
      toast({ title: "Error", description: "Issue and due dates are required", variant: "destructive" })
      return
    }
    if (dueBeforeIssue) {
      toast({ title: "Error", description: "Due date must be on or after the issue date", variant: "destructive" })
      return
    }
    if (validItems.length === 0) {
      toast({ title: "Error", description: "Add at least one valid line item", variant: "destructive" })
      return
    }
    if (!amountsValid) {
      toast({ title: "Error", description: "Tax rate must be 0–100 and discount cannot be negative", variant: "destructive" })
      return
    }
    if (previewTotals === null || previewTotals.total <= 0) {
      toast({ title: "Error", description: "Discount cannot exceed the subtotal plus tax", variant: "destructive" })
      return
    }

    startTransition(async () => {
      try {
        const created = await createInvoice({
          clientId: form.clientId,
          projectId: form.projectId || undefined,
          quotationId: form.quotationId || undefined,
          installmentId: form.installmentId || undefined,
          invoiceNumber: form.invoiceNumber.trim(),
          items: validItems.map((i) => ({
            description: i.description.trim(),
            quantity: i.quantity,
            unitPrice: i.unitPrice,
          })),
          taxRate: taxRateValue,
          discount: discountValue,
          currency: form.currency,
          issueDate: form.issueDate,
          dueDate: form.dueDate,
          notes: form.notes.trim() || undefined,
          internalNotes: form.internalNotes.trim() || undefined,
        })
        // Payment initiation is agency-controlled: with the toggle on, the
        // invoice is sent immediately and Razorpay issues the link (with
        // client SMS/email notification) right away. Failures here never
        // fail the creation — the invoice exists and the link can be issued
        // from its view dialog later.
        let sentForPayment = false
        if (form.initiatePayment) {
          try {
            await updateInvoice(created.$id, { status: "sent" })
            sentForPayment = true
          } catch (sendError) {
            toast({ title: "Invoice created as draft", description: actionErrorMessage(sendError, "Sending failed — send it from the invoice list when ready."), variant: "destructive" })
          }
        }
        toast({ title: "Invoice created", description: `Invoice ${created.invoiceNumber} created successfully` })
        if (sentForPayment) {
          await initiatePaymentLink(created.$id, created.invoiceNumber)
        }
        setAddInvoiceOpen(false)
        setForm(emptyInvoiceForm())
        mutate(); refreshStats(); void globalSWRMutate(["invoices"]); void globalSWRMutate(["dashboardOverview"])
      } catch (err: unknown) {
        toastActionError(toast, err, "Failed to create invoice")
      }
    })
  }

  // Issue the Razorpay link for a sent invoice (revokes any previous live
  // link, Razorpay notifies the client). Never throws into the caller: the
  // invoice change already succeeded, so failure is a warning, not an error.
  async function initiatePaymentLink(invoiceId: string, invoiceNumber: string) {
    try {
      await createStaffPaymentLink(invoiceId, "razorpay")
      toast({ title: "Payment link issued", description: `Razorpay has been asked to notify the client for ${invoiceNumber} by SMS/email.` })
    } catch (error) {
      toast({ title: "Invoice saved — payment link not created", description: actionErrorMessage(error, "Issue it from the invoice view when ready."), variant: "destructive" })
    }
  }

  function handleResendLinkNotification(invoiceId: string, invoiceNumber: string, medium: "sms" | "email") {
    startTransition(async () => {
      try {
        await resendStaffPaymentLinkNotification(invoiceId, medium)
        toast({ title: medium === "sms" ? "SMS resent" : "Email resent", description: `Razorpay resent the payment link for ${invoiceNumber}.` })
      } catch (error) {
        toastActionError(toast, error, "Could not resend the notification")
      }
    })
  }

  function handleStatusChange(invoice: Invoice, status: string) {
    startTransition(async () => {
      try {
        await updateInvoice(invoice.$id, { status })
        if (status === "sent") {
          await initiatePaymentLink(invoice.$id, invoice.invoiceNumber)
        }
        toast({ title: "Status updated", description: `${invoice.invoiceNumber} → ${statusConfig[status]?.label || status}` })
        mutate(); refreshStats(); void globalSWRMutate(["invoices"]); void globalSWRMutate(["dashboardOverview"])
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to update status"), variant: "destructive" })
      }
    })
  }

  function handleDuplicateAsDraft(invoice: Invoice) {
    startTransition(async () => {
      try {
        const [fresh, items] = await Promise.all([getInvoice(invoice.$id), getInvoiceItems(invoice.$id)])
        if (!fresh) {
          toast({ title: "Error", description: "That invoice no longer exists.", variant: "destructive" })
          return
        }
        setForm({
          clientId: relationId(fresh.client) ?? "",
          projectId: fresh.projectId ?? "",
          invoiceNumber: generateInvoiceNumber(),
          issueDate: localToday(),
          dueDate: dateInDays(14),
          taxRate: String(fresh.taxRate ?? 0),
          discount: String(fresh.discount ?? 0),
          currency: currencyOrInr(fresh.currency),
          notes: fresh.notes ?? "",
          internalNotes: fresh.internalNotes ?? "",
          items: items.length > 0
            ? items.map(item => ({ description: item.description, quantity: item.quantity, unitPrice: item.unitPrice }))
            : [{ description: "", quantity: 1, unitPrice: 0 }],
          quotationId: "",
          installmentId: "",
          initiatePayment: true,
        })
        setViewInvoice(null)
        setAddInvoiceOpen(true)
        toast({ title: "Duplicated as a new draft — review and create" })
      } catch (error) {
        toastActionError(toast, error, "Failed to duplicate invoice")
      }
    })
  }

  function toggleInvoiceSelected(id: string, checked: boolean) {
    setSelectedIds(current => {
      const next = new Set(current)
      if (checked) {
        next.add(id)
      } else {
        next.delete(id)
      }
      return next
    })
  }

  function toggleSelectAllVisible(checked: boolean) {
    setSelectedIds(current => {
      const next = new Set(current)
      for (const invoice of filteredInvoices) {
        if (checked) {
          next.add(invoice.$id)
        } else {
          next.delete(invoice.$id)
        }
      }
      return next
    })
  }

  function handleSendSelected() {
    if (selectedIds.size === 0 || isPending) return
    startTransition(async () => {
      const selected = invoices.filter(invoice => selectedIds.has(invoice.$id))
      let sent = 0
      let linkFailed = 0
      let failed = 0
      let skipped = selectedIds.size - selected.length
      for (const invoice of selected) {
        if (invoice.status !== "draft") {
          skipped++
          continue
        }
        try {
          await updateInvoice(invoice.$id, { status: "sent" })
        } catch {
          failed++
          continue
        }
        sent++
        try {
          await createStaffPaymentLink(invoice.$id, "razorpay")
        } catch {
          // Invoice is sent; only the payment link failed (e.g. non-INR).
          linkFailed++
        }
      }
      const notes: string[] = []
      if (linkFailed > 0) notes.push(`${linkFailed} sent without a payment link (see invoice view)`)
      if (failed > 0) notes.push(`${failed} failed to send`)
      if (skipped > 0) notes.push(`${skipped} skipped (not drafts in view)`)
      toast({
        title: sent > 0 ? `Sent ${sent}` : "Nothing sent",
        description: notes.length > 0 ? notes.join(" · ") : undefined,
        variant: failed > 0 ? "destructive" : "default",
      })
      setSelectedIds(new Set())
      mutate(); refreshStats(); void globalSWRMutate(["invoices"]); void globalSWRMutate(["dashboardOverview"])
    })
  }

  function handleDelete(invoice: Invoice) {
    startTransition(async () => {
      if (!(await confirmDelete(`invoice ${invoice.invoiceNumber}`, "Its payment history and line items are removed too."))) return
      try {
        await deleteInvoice(invoice.$id)
        toast({ title: "Deleted", description: `${invoice.invoiceNumber} deleted` })
        mutate(); refreshStats(); void globalSWRMutate(["invoices"]); void globalSWRMutate(["dashboardOverview"])
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to delete invoice"), variant: "destructive" })
      }
    })
  }

  function handleRecordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!paymentDialogInvoice) return
    if (!Number.isFinite(paymentForm.amount) || paymentForm.amount <= 0) {
      toast({ title: "Error", description: "Payment amount must be greater than 0", variant: "destructive" })
      return
    }
    if (!Number.isFinite(paymentForm.tdsAmount) || paymentForm.tdsAmount < 0) {
      toast({ title: "Error", description: "TDS amount cannot be negative", variant: "destructive" })
      return
    }
    if (paymentForm.amount + paymentForm.tdsAmount > paymentRemaining) {
      toast({ title: "Error", description: `Payment exceeds the remaining balance of ${formatCurrency(paymentRemaining)}`, variant: "destructive" })
      return
    }
    if (!paymentForm.paymentDate) {
      toast({ title: "Error", description: "Payment date is required", variant: "destructive" })
      return
    }

    startTransition(async () => {
      try {
        await recordPayment({
          invoiceId: paymentDialogInvoice.$id,
          amount: paymentForm.amount,
          tdsAmount: paymentForm.tdsAmount > 0 ? paymentForm.tdsAmount : undefined,
          paymentDate: paymentForm.paymentDate,
          paymentMethod: paymentForm.paymentMethod,
          reference: paymentForm.reference.trim() || undefined,
          notes: paymentForm.notes.trim() || undefined,
          idempotencyKey: paymentIdempotencyKey(),
        })
        paymentIdempotencyKeyRef.current = null
        toast({ title: "Payment recorded", description: `${formatCurrency(paymentForm.amount)} recorded for ${paymentDialogInvoice.invoiceNumber}` })
        setPaymentDialogInvoice(null)
        setPaymentForm(freshPaymentForm())
        mutate(); refreshStats(); void globalSWRMutate(["invoices"]); void globalSWRMutate(["dashboardOverview"])
        refreshPayments()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to record payment"), variant: "destructive" })
      }
    })
  }

  // Full-amount Razorpay refund: the server refunds at the provider first,
  // then removes the payment row and reopens the balance.
  function handleRefundGatewayPayment(payment: (typeof payments)[number]) {
    const invoiceId = relationId(payment.invoice)
    if (!invoiceId || !viewInvoice) return
    const currency = currencyOrInr(viewInvoice.currency)
    startTransition(async () => {
      if (!(await confirmAction(`Refund this Razorpay payment of ${formatCurrency(payment.amount, currency)}? The full amount will be refunded to the client and this payment will be removed from ${viewInvoice.invoiceNumber}.`))) return
      let result: Awaited<ReturnType<typeof refundGatewayPayment>>
      try {
        result = await refundGatewayPayment(invoiceId, payment.$id)
      } catch (error) {
        toastActionError(toast, error, "Failed to refund this payment")
        return
      }
      if (result.reconciled) {
        toast({ title: "Refund initiated", description: `Razorpay refund ${result.refundId} is ${result.status}. The payment has been removed from this invoice.` })
      } else {
        toast({ title: "Refund initiated — reversal pending", description: `Razorpay refund ${result.refundId} is ${result.status}, but the local reversal needs reconciliation. See Needs attention on the dashboard.`, variant: "destructive" })
      }
      await refreshPayments().catch(() => undefined)
      mutate(); refreshStats(); void globalSWRMutate(["invoices"]); void globalSWRMutate(["dashboardOverview"])
    })
  }

  // ── Loading State ─────────────────────────────────────────────────────

  if (isLoading || clientsLoading) {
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
        <FormDialog
          open={addInvoiceOpen}
          onOpenChange={(open) => {
            setAddInvoiceOpen(open)
            if (!open) setForm(emptyInvoiceForm())
          }}
          title="Create Invoice"
          description="Create a new invoice for a client"
          pending={isPending}
          submitDisabled={!canCreateInvoice}
          submitLabel="Create Invoice"
          pendingLabel="Creating..."
          onSubmit={handleCreateInvoice}
          contentClassName="max-w-2xl"
          trigger={<DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" /> New Invoice</Button></DialogTrigger>}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ClientProjectFields
                idPrefix="inv"
                clientId={form.clientId}
                projectId={form.projectId}
                clients={clients || []}
                projects={projects || []}
                onClientChange={v => patchForm({ clientId: v, projectId: "" })}
                onProjectChange={v => patchForm({ projectId: v })}
              />
            </div>

              {/* Invoice Number + Dates */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="inv-number">Invoice # *</Label>
                  <Input id="inv-number" value={form.invoiceNumber} required onChange={(e) => patchForm({ invoiceNumber: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inv-issue-date">Issue Date *</Label>
                  <Input id="inv-issue-date" type="date" required value={form.issueDate} onChange={(e) => patchForm({ issueDate: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inv-due-date">Due Date *</Label>
                  <Input id="inv-due-date" type="date" required min={form.issueDate} value={form.dueDate} onChange={(e) => patchForm({ dueDate: e.target.value })} />
                </div>
              </div>
              {dueBeforeIssue && <p role="alert" className="text-sm text-destructive">Due date must be on or after the issue date.</p>}

              {/* Line Items */}
              <DraftLineItemsEditor
                items={form.items}
                onChange={(items) => patchForm({ items })}
              />

              {/* Tax, Discount, Currency, Total */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <TaxDiscountFields
                  idPrefix="inv"
                  taxRate={form.taxRate}
                  discount={form.discount}
                  onTaxRate={v => patchForm({ taxRate: v })}
                  onDiscount={v => patchForm({ discount: v })}
                />
                <div className="space-y-2">
                  <Label htmlFor="inv-currency">Currency</Label>
                  <Select value={form.currency} onValueChange={v => patchForm({ currency: v })}>
                    <SelectTrigger id="inv-currency" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {currencyOptions.map(currency => (
                        <SelectItem key={currency} value={currency}>{currency}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {form.currency !== "INR" && (
                    <p className="text-xs text-muted-foreground">Online payments are INR-only — record payments manually for this invoice.</p>
                  )}
                </div>
                <div className="space-y-1 pt-4">
                  <div className="text-sm text-muted-foreground">Subtotal: {formatCurrency(formSubtotal, form.currency)}</div>
                  <div className="text-sm text-muted-foreground">Tax: {formatCurrency(formTax, form.currency)}</div>
                  <div className="text-lg font-bold">Total: {formatCurrency(formTotal, form.currency)}</div>
                </div>
              </div>
              {discountExceedsTotal && <p role="alert" className="text-sm text-destructive">Discount cannot exceed the subtotal plus tax.</p>}

              <TemplatePicker
                kind="invoice"
                values={{
                  client_name: clients.find(c => c.$id === form.clientId)?.name ?? "",
                  invoice_number: form.invoiceNumber,
                  amount: formatCurrency(formTotal, form.currency),
                  total: formatCurrency(formTotal, form.currency),
                  due_date: form.dueDate,
                }}
                onInsert={text => patchForm({ notes: form.notes.trim() ? `${form.notes.trim()}\n\n${text}` : text })}
              />

              {/* Notes */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="inv-notes">Notes (client-visible)</Label>
                  <Textarea
                    id="inv-notes"
                    value={form.notes}
                    onChange={(e) => patchForm({ notes: e.target.value })}
                    placeholder="Payment terms, thank you note, etc."
                    rows={3}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inv-internal-notes">Internal notes (staff only)</Label>
                  <Textarea
                    id="inv-internal-notes"
                    value={form.internalNotes}
                    onChange={(e) => patchForm({ internalNotes: e.target.value })}
                    placeholder="Working notes — never shown in the client portal"
                    rows={3}
                  />
                </div>
              </div>
              <Checkbox
                id="inv-initiate-payment"
                className="min-h-11 items-start rounded-lg border p-3 sm:min-h-0"
                isSelected={form.initiatePayment}
                onChange={checked => patchForm({ initiatePayment: checked })}
              >
                <span className="text-sm">
                  <span className="font-medium">Send invoice &amp; issue payment link now</span>
                  <span className="block text-muted-foreground">
                    The invoice goes straight to “sent”, Razorpay creates the payment link, and the client is
                    notified by SMS/email. The client portal shows it as pending with a Pay button — clients
                    cannot create their own links.
                  </span>
                </span>
              </Checkbox>
            </div>
        </FormDialog>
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
            <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{paymentsError ? "Unavailable" : formatCurrency(stats.collected)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Outstanding</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{paymentsError ? "Unavailable" : formatCurrency(stats.outstanding)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Overdue balance</CardTitle>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{paymentsError ? "Unavailable" : formatCurrency(stats.overdue)}</div>
          </CardContent>
        </Card>
      </div>

      {/* Recurring billing (below the stats cards, above the filters) */}
      <RecurringInvoicesPanel clients={clients || []} />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Filter className="h-4 w-4 shrink-0 text-muted-foreground" />
        <Select value={selectedStatus} onValueChange={value => { setSelectedStatus(value); setSelectedIds(new Set()) }}>
          <SelectTrigger className="w-full min-w-0 flex-1 sm:w-[160px] sm:flex-none"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {Object.entries(statusConfig).map(([key, { label }]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={selectedClient} onValueChange={value => { setSelectedClient(value); setSelectedIds(new Set()) }}>
          <SelectTrigger className="w-full min-w-0 flex-1 sm:w-[200px] sm:flex-none"><SelectValue placeholder="Client" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Clients</SelectItem>
            {(clients || []).map((c: Client) => (
              <SelectItem key={c.$id} value={c.$id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {selectedIds.size > 0 && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
          <span className="text-sm font-medium">{selectedIds.size} selected</span>
          <Button size="sm" disabled={isPending} onClick={handleSendSelected}>
            <Send className="h-4 w-4 mr-1" /> Send selected
          </Button>
          <Button size="sm" variant="outline" disabled={isPending} onClick={() => setSelectedIds(new Set())}>
            Clear
          </Button>
        </div>
      )}

      {/* Invoice Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[44px]">
                  <div className="flex min-h-11 items-center justify-center sm:min-h-0">
                    <Checkbox
                      aria-label="Select all invoices on this page"
                      isSelected={allVisibleSelected}
                      isIndeterminate={someVisibleSelected && !allVisibleSelected}
                      onChange={checked => toggleSelectAllVisible(checked)}
                    />
                  </div>
                </TableHead>
                <TableHead isRowHeader>Invoice #</TableHead>
                <TableHead>Client</TableHead>
                <TableHead className="hidden md:table-cell">Issue Date</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[50px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredInvoices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    {statsTotal === 0
                      ? "No invoices have been created."
                      : "No invoices match the selected filters."}
                  </TableCell>
                </TableRow>
              ) : (
                filteredInvoices.map((inv: Invoice) => {
                  const displayStatus = (inv.status === "sent" || inv.status === "partially_paid") && isPastDue(inv.dueDate, localToday()) ? "overdue" : inv.status
                  const sc = getStatusMeta(statusConfig, displayStatus, "draft")
                  return (
                    <TableRow key={inv.$id}>
                      <TableCell>
                        <div className="flex min-h-11 items-center sm:min-h-0">
                          <Checkbox
                            aria-label={`Select invoice ${inv.invoiceNumber}`}
                            isSelected={selectedIds.has(inv.$id)}
                            onChange={checked => toggleInvoiceSelected(inv.$id, checked)}
                          />
                        </div>
                      </TableCell>
                      <TableCell className="font-medium">{inv.invoiceNumber}</TableCell>
                      <TableCell>{clientNameFor(clients || [], inv.client)}</TableCell>
                      <TableCell className="hidden md:table-cell">{formatDate(inv.issueDate)}</TableCell>
                      <TableCell>{formatDate(inv.dueDate)}</TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(inv.total, currencyOrInr(inv.currency))}</TableCell>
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
                            <DropdownMenuItem onClick={() => handleDuplicateAsDraft(inv)}>
                              <Copy className="h-4 w-4 mr-2" /> Duplicate as draft
                            </DropdownMenuItem>
                            {inv.status === "draft" && (
                              <DropdownMenuItem onClick={() => handleStatusChange(inv, "sent")}>
                                <Send className="h-4 w-4 mr-2" /> Mark as Sent
                              </DropdownMenuItem>
                            )}
                            {["sent", "partially_paid", "overdue"].includes(inv.status) && (
                              <DropdownMenuItem onClick={() => openPaymentDialog(inv)}>
                                <CreditCard className="h-4 w-4 mr-2" /> Record Payment
                              </DropdownMenuItem>
                            )}
                            {inv.status !== "paid" && inv.status !== "cancelled" && (
                              <DropdownMenuItem onClick={() => handleStatusChange(inv, "overdue")}>
                                <AlertTriangle className="h-4 w-4 mr-2" /> Mark Overdue
                              </DropdownMenuItem>
                            )}
                            {inv.status !== "cancelled" && inv.status !== "paid" && (
                              <DropdownMenuItem onClick={async () => { if (await confirmAction(`Cancel invoice ${inv.invoiceNumber}? Payments must be reversed and the invoice cannot be reactivated.`)) handleStatusChange(inv, "cancelled") }}>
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
                  loading={invoiceLinesLoading}
                  onChanged={async () => {
                    // The line save itself already succeeded (editor calls this
                    // after); a refresh failure here must not read as a save error.
                    try {
                      await mutateInvoiceItems()
                      const fresh = await getInvoice(viewInvoice.$id)
                      setViewInvoice(fresh)
                    } catch (error) {
                      toastActionError(toast, error, "Line saved, but the invoice view could not refresh. Reopen it to see the change.")
                    }
                    mutate(); refreshStats(); void globalSWRMutate(["invoices"]); void globalSWRMutate(["dashboardOverview"])
                  }}
                />
              )}

              <div className="border rounded-lg p-3 space-y-2">
                <DocumentTotalsSummary subtotal={viewInvoice.subtotal} taxRate={viewInvoice.taxRate} taxAmount={viewInvoice.taxAmount} cgstAmount={viewInvoice.cgstAmount} sgstAmount={viewInvoice.sgstAmount} igstAmount={viewInvoice.igstAmount} discount={viewInvoice.discount} total={viewInvoice.total} currency={currencyOrInr(viewInvoice.currency)} />
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium">Payments</p>
                {viewPayments.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No payments recorded yet.</p>
                ) : (
                  <ul className="space-y-1">
                    {viewPayments.map(payment => {
                      const tdsAmount = Number(payment.tdsAmount ?? 0)
                      const isRazorpayPayment = [payment.gatewayReference, payment.reference].some(value => typeof value === "string" && value.startsWith("razorpay:"))
                      const methodLabel = paymentMethods.find(method => method.value === payment.paymentMethod)?.label ?? payment.paymentMethod ?? "Other"
                      const referenceLabel = payment.reference ?? payment.gatewayReference ?? null
                      return (
                        <li key={payment.$id} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                          <span className="min-w-0">
                            <span className="font-medium">{formatCurrency(payment.amount, currencyOrInr(viewInvoice.currency))}</span>
                            {tdsAmount > 0 && <span className="text-muted-foreground"> + {formatCurrency(tdsAmount, currencyOrInr(viewInvoice.currency))} TDS</span>}
                            <span className="block text-xs text-muted-foreground">
                              {formatDate(payment.paymentDate)} · {methodLabel}
                              {referenceLabel && <span className="mt-0.5 block font-mono text-[11px] break-all">{referenceLabel}</span>}
                            </span>
                          </span>
                          {isRazorpayPayment && (
                            <Button type="button" size="sm" variant="outline" disabled={isPending} onClick={() => handleRefundGatewayPayment(payment)}>
                              Refund
                            </Button>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>

              <CreditNotesBlock
                invoiceId={viewInvoice.$id}
                canIssue={viewInvoice.status !== "draft" && viewInvoice.status !== "cancelled"}
                onChanged={() => { mutate(); refreshStats(); void globalSWRMutate(["invoices"]); void globalSWRMutate(["dashboardOverview"]) }}
              />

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
              {["sent", "partially_paid", "overdue"].includes(viewInvoice.status) && (
                <PaymentOptions
                  amount={Math.max(0, remainingCents(viewInvoice.total, payments.filter(p => relationId(p.invoice) === viewInvoice.$id)) - creditCentsFor(viewInvoice.$id)) / 100}
                  providers={paymentProviders}
                  invoiceNumber={viewInvoice.invoiceNumber}
                  sharePhone={clients.find(c => c.$id === relationId(viewInvoice.client))?.phone}
                  shareName={clients.find(c => c.$id === relationId(viewInvoice.client))?.name}
                  showUnconfigured
                  autoOpen={false}
                  ctaLabel="Send payment link"
                  createdHint={(() => {
                    const client = clients.find(c => c.$id === relationId(viewInvoice.client))
                    return client?.phone || client?.email
                      ? "Razorpay has been asked to notify the client by SMS/email (WhatsApp if enabled on the Razorpay account), with payment reminders. You can also share the link manually below."
                      : "The client has no phone or email on record, so Razorpay could not notify them — share this link manually."
                  })()}
                  onCreateLink={provider => createStaffPaymentLink(viewInvoice.$id, provider)}
                />
              )}
              {["sent", "partially_paid", "overdue"].includes(viewInvoice.status) && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">Client has not paid yet?</span>
                  <Button type="button" size="sm" variant="outline" disabled={isPending} onClick={() => handleResendLinkNotification(viewInvoice.$id, viewInvoice.invoiceNumber, "sms")}>
                    Resend SMS
                  </Button>
                  <Button type="button" size="sm" variant="outline" disabled={isPending} onClick={() => handleResendLinkNotification(viewInvoice.$id, viewInvoice.invoiceNumber, "email")}>
                    Resend email
                  </Button>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => startTransition(async () => {
                    try {
                      await sendInvoiceEmail(viewInvoice.$id)
                      toast({ title: "Invoice emailed", description: `${viewInvoice.invoiceNumber} was emailed to the client.` })
                    } catch (error) {
                      toastActionError(toast, error, "Could not email the invoice")
                    }
                  })}
                >
                  <Mail className="h-4 w-4 mr-1" /> Email invoice
                </Button>
                <Button size="sm" variant="outline" disabled={isPending} onClick={() => window.open(`/invoices/${viewInvoice.$id}/print`, "_blank")}>
                  <Printer className="h-4 w-4 mr-1" /> Print / PDF
                </Button>
                <Button size="sm" variant="outline" disabled={isPending} onClick={() => handleDuplicateAsDraft(viewInvoice)}>
                  <Copy className="h-4 w-4 mr-1" /> Duplicate as draft
                </Button>
                {viewInvoice.status === "draft" && (
                  <Button size="sm" onClick={() => { handleStatusChange(viewInvoice, "sent"); setViewInvoice(null) }}>
                    <Send className="h-4 w-4 mr-1" /> Send
                  </Button>
                )}
                {["sent", "partially_paid", "overdue"].includes(viewInvoice.status) && (
                  <Button size="sm" onClick={() => { openPaymentDialog(viewInvoice); setViewInvoice(null) }}>
                    <CreditCard className="h-4 w-4 mr-1" /> Record Payment
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Record Payment Dialog */}
      <FormDialog
        open={!!paymentDialogInvoice}
        onOpenChange={(open) => {
          if (!open) {
            setPaymentDialogInvoice(null)
            setPaymentForm(freshPaymentForm())
          }
        }}
        title="Record Payment"
        description={paymentDialogInvoice ? `Recording payment for ${paymentDialogInvoice.invoiceNumber} — Total: ${formatCurrency(paymentDialogInvoice.total)} · Remaining: ${formatCurrency(Math.max(0, paymentRemaining))}` : undefined}
        pending={isPending}
        submitDisabled={!canRecordPayment}
        submitLabel="Record Payment"
        pendingLabel="Recording..."
        onSubmit={handleRecordPayment}
      >
        <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="payment-amount">Amount (₹) *</Label>
                <Input
                  id="payment-amount"
                  type="number"
                  required
                  min={0.01}
                  step={0.01}
                  max={paymentRemaining > 0 ? paymentRemaining : undefined}
                  value={paymentForm.amount || ""}
                  onChange={(e) => patchPaymentForm({ amount: Number(e.target.value) })}
                />
                {paymentForm.amount + paymentForm.tdsAmount > paymentRemaining && (
                  <p role="alert" className="text-sm text-destructive">Exceeds the remaining balance.</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="payment-date">Payment Date *</Label>
                <Input
                  id="payment-date"
                  type="date"
                  required
                  value={paymentForm.paymentDate}
                  onChange={(e) => patchPaymentForm({ paymentDate: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="payment-tds-amount">TDS Amount (₹)</Label>
              <Input
                id="payment-tds-amount"
                type="number"
                min={0}
                step={0.01}
                max={Math.max(0, paymentRemaining - paymentForm.amount)}
                value={paymentForm.tdsAmount || ""}
                onChange={(e) => patchPaymentForm({ tdsAmount: Number(e.target.value) })}
                placeholder="Optional — tax deducted at source by the client"
              />
              <p className="text-xs text-muted-foreground">Counts toward settlement together with the amount received above.</p>
              {paymentForm.tdsAmount < 0 && (
                <p role="alert" className="text-sm text-destructive">TDS amount cannot be negative.</p>
              )}
              {paymentForm.amount + paymentForm.tdsAmount > paymentRemaining && (
                <p role="alert" className="text-sm text-destructive">Amount plus TDS exceeds the remaining balance.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="payment-method">Payment Method *</Label>
              <Select value={paymentForm.paymentMethod} onValueChange={(v) => patchPaymentForm({ paymentMethod: v })}>
                <SelectTrigger id="payment-method"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {paymentMethods.map((pm) => (
                    <SelectItem key={pm.value} value={pm.value}>{pm.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="payment-reference">Reference / Transaction ID</Label>
              <Input
                id="payment-reference"
                value={paymentForm.reference}
                onChange={(e) => patchPaymentForm({ reference: e.target.value })}
                placeholder="Transaction ID, cheque number, etc."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="payment-notes">Notes</Label>
              <Textarea
                id="payment-notes"
                value={paymentForm.notes}
                onChange={(e) => patchPaymentForm({ notes: e.target.value })}
                placeholder="Optional notes"
                rows={2}
              />
            </div>
          </div>
      </FormDialog>
    </div>
  )
}

/**
 * Credit notes against the viewed invoice: issued credits reduce the
 * receivable without moving money; deleting one reopens the balance.
 */
function CreditNotesBlock({ invoiceId, canIssue, onChanged }: { invoiceId: string; canIssue: boolean; onChanged: () => void }) {
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState("")
  const [reason, setReason] = useState("")
  const [isPending, startTransition] = useTransition()
  // One idempotency key per dialog session: a lost-response retry replays
  // the same credit instead of issuing a second one.
  const idempotencyKeyRef = useRef<string | null>(null)
  const { data: credits, isLoading: creditsLoading, error: creditsError, mutate: mutateCredits } = useSWR(
    ["creditNotes", invoiceId],
    () => getCreditNotes(invoiceId),
    { revalidateOnFocus: false },
  )
  const rows = credits ?? []

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast({ title: "Error", description: "Enter a credit amount greater than 0", variant: "destructive" })
      return
    }
    idempotencyKeyRef.current ??= crypto.randomUUID()
    startTransition(async () => {
      try {
        await createCreditNote(invoiceId, parsedAmount, reason.trim() || undefined, undefined, idempotencyKeyRef.current ?? undefined)
      } catch (error) {
        toastActionError(toast, error, "Failed to issue credit note")
        return
      }
      idempotencyKeyRef.current = null
      toast({ title: "Credit note issued", description: `${formatCurrency(parsedAmount)} credited against this invoice.` })
      setOpen(false)
      setAmount("")
      setReason("")
      void mutateCredits()
      onChanged()
    })
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      if (!(await confirmDelete("this credit note", "The credited amount becomes due again."))) return
      try {
        await deleteCreditNote(id)
      } catch (error) {
        toastActionError(toast, error, "Failed to delete credit note")
        return
      }
      toast({ title: "Credit note deleted" })
      void mutateCredits()
      onChanged()
    })
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Credit notes</p>
        <FormDialog
          open={open}
          onOpenChange={setOpen}
          title="Issue credit note"
          description="Reduces what the client owes on this invoice (no money moves)."
          pending={isPending}
          submitLabel="Issue credit"
          pendingLabel="Issuing..."
          onSubmit={handleCreate}
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="credit-amount">Amount (₹)</Label>
              <Input id="credit-amount" type="number" min={0.01} step={0.01} required value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="credit-reason">Reason</Label>
              <Textarea id="credit-reason" value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Discount agreed after invoice was issued" rows={2} />
            </div>
          </div>
        </FormDialog>
        {canIssue && (
          <Button type="button" size="sm" variant="outline" onClick={() => { idempotencyKeyRef.current = null; setOpen(true) }}>Issue credit note</Button>
        )}
      </div>
      {creditsLoading ? (
        <p className="text-xs text-muted-foreground" aria-busy="true">Loading credit notes…</p>
      ) : creditsError ? (
        <p role="alert" className="text-xs text-destructive">Credit notes could not be loaded.</p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">No credit notes on this invoice.</p>
      ) : (
        <ul className="space-y-1">
          {rows.map(credit => (
            <li key={credit.$id} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="font-medium">{formatCurrency(credit.amount)}</span>
                {credit.reason && <span className="text-muted-foreground"> · {credit.reason}</span>}
                <span className="block text-xs text-muted-foreground">{formatDate(credit.$createdAt)}</span>
              </span>
              <Button type="button" size="sm" variant="ghost" disabled={isPending} aria-label="Delete credit note" onClick={() => handleDelete(credit.$id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
