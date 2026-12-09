"use client"

import { FinanceReadOnlyNotice } from "@/components/finance/finance-readonly-notice"
import { actionErrorMessage, toastActionError } from "@/lib/ui/action-error"
import { formatDate, localDateKey, localToday, parseDateValue } from "@/lib/dates"
import { relationId } from "@/lib/appwrite/activity-project"
import { PageHeading } from "@/components/ui/page-heading"

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react"
import { mutate as globalSWRMutate } from "swr"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
import { createInvoice, createStaffPaymentLink, resendStaffPaymentLinkNotification, sendInvoiceEmail, updateInvoice, deleteInvoice, recordPayment, getInvoice, getInvoiceItems, getInstallmentDraftSource, getQuotationDraftSource } from "@/lib/appwrite/data-actions"
import { useToast } from "@/hooks/use-toast"
import { formatCurrency } from "@/lib/finance/money"
import { remainingCents } from "@/lib/finance/invoice-state"
import { useDocumentPreview } from "@/components/finance/use-document-preview"
import { DocumentTotalsSummary } from "@/components/finance/document-totals-summary"
import { ClientProjectFields, TaxDiscountFields } from "@/components/finance/document-builder-fields"
import { TemplatePicker } from "@/components/templates/template-picker"
import { FormDialog } from "@/components/ui/form-dialog"
import { DraftLineItemsEditor, LineItemsEditor as DocumentLineItemsEditor } from "@/components/finance/line-items-editor"
import type { Invoice, Client } from "@/lib/appwrite/types"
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

function generateInvoiceNumber(): string {
  const date = new Date()
  const y = date.getFullYear().toString().slice(-2)
  const m = (date.getMonth() + 1).toString().padStart(2, "0")
  const rand = Math.floor(100000 + Math.random() * 900000)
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
    notes: "",
    internalNotes: "",
    items: [{ description: "", quantity: 1, unitPrice: 0 }],
    quotationId: "",
    installmentId: "",
    initiatePayment: true,
  }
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

  const { payments, isError: paymentsLoadError, refresh: refreshPayments } = useWorkspacePayments()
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
    ? remainingCents(paymentDialogInvoice.total, payments.filter(p => relationId(p.invoice) === paymentDialogInvoice.$id)) / 100
    : 0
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
    const remaining = remainingCents(invoice.total, payments.filter(p => relationId(p.invoice) === invoice.$id)) / 100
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
    if (!createFromQuote && !createFromInstallment) return
    draftSourceHandledRef.current = true
    let cancelled = false
    let settled = false
    const clearDraftParams = () => {
      params.delete("createFromQuote")
      params.delete("createFromInstallment")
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
      let failed = 0
      let skipped = selectedIds.size - selected.length
      for (const invoice of selected) {
        if (invoice.status !== "draft") {
          skipped++
          continue
        }
        try {
          await updateInvoice(invoice.$id, { status: "sent" })
          await createStaffPaymentLink(invoice.$id, "razorpay")
          sent++
        } catch {
          failed++
        }
      }
      toast({
        title: `Sent ${sent}, failed ${failed}`,
        description: skipped > 0 ? `${skipped} skipped` : undefined,
        variant: failed > 0 ? "destructive" : "default",
      })
      setSelectedIds(new Set())
      mutate(); refreshStats(); void globalSWRMutate(["invoices"]); void globalSWRMutate(["dashboardOverview"])
    })
  }

  function handleDelete(invoice: Invoice) {
    if (!confirmDelete(`invoice ${invoice.invoiceNumber}`, "Its payment history and line items are removed too.")) return
    startTransition(async () => {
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
          contentClassName="max-w-2xl max-h-[90vh] overflow-y-auto"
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

              {/* Tax, Discount, Total */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <TaxDiscountFields
                  idPrefix="inv"
                  taxRate={form.taxRate}
                  discount={form.discount}
                  onTaxRate={v => patchForm({ taxRate: v })}
                  onDiscount={v => patchForm({ discount: v })}
                />
                <div className="space-y-1 pt-4">
                  <div className="text-sm text-muted-foreground">Subtotal: {formatCurrency(formSubtotal)}</div>
                  <div className="text-sm text-muted-foreground">Tax: {formatCurrency(formTax)}</div>
                  <div className="text-lg font-bold">Total: {formatCurrency(formTotal)}</div>
                </div>
              </div>
              {discountExceedsTotal && <p role="alert" className="text-sm text-destructive">Discount cannot exceed the subtotal plus tax.</p>}

              <TemplatePicker
                kind="invoice"
                values={{
                  client_name: clients.find(c => c.$id === form.clientId)?.name ?? "",
                  invoice_number: form.invoiceNumber,
                  amount: formatCurrency(formTotal),
                  total: formatCurrency(formTotal),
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
              <label htmlFor="inv-initiate-payment" className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 sm:min-h-0">
                <input
                  id="inv-initiate-payment"
                  type="checkbox"
                  className="mt-1 h-4 w-4 shrink-0 accent-primary"
                  checked={form.initiatePayment}
                  onChange={(e) => patchForm({ initiatePayment: e.target.checked })}
                />
                <span className="text-sm">
                  <span className="font-medium">Send invoice &amp; issue payment link now</span>
                  <span className="block text-muted-foreground">
                    The invoice goes straight to “sent”, Razorpay creates the payment link, and the client is
                    notified by SMS/email. The client portal shows it as pending with a Pay button — clients
                    cannot create their own links.
                  </span>
                </span>
              </label>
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
      <div className="flex flex-wrap items-center gap-3">
        <Filter className="h-4 w-4 shrink-0 text-muted-foreground" />
        <Select value={selectedStatus} onValueChange={setSelectedStatus}>
          <SelectTrigger className="w-full min-w-0 flex-1 sm:w-[160px] sm:flex-none"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {Object.entries(statusConfig).map(([key, { label }]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={selectedClient} onValueChange={setSelectedClient}>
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
                  <label className="flex min-h-11 cursor-pointer items-center justify-center sm:min-h-0">
                    <input
                      type="checkbox"
                      aria-label="Select all invoices on this page"
                      className="h-4 w-4 accent-primary"
                      checked={allVisibleSelected}
                      onChange={(e) => toggleSelectAllVisible(e.target.checked)}
                    />
                  </label>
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
                  const displayStatus = (inv.status === "sent" || inv.status === "partially_paid") && inv.dueDate.slice(0, 10) < localToday() ? "overdue" : inv.status
                  const sc = getStatusMeta(statusConfig, displayStatus, "draft")
                  return (
                    <TableRow key={inv.$id}>
                      <TableCell>
                        <label className="flex min-h-11 cursor-pointer items-center sm:min-h-0">
                          <input
                            type="checkbox"
                            aria-label={`Select invoice ${inv.invoiceNumber}`}
                            className="h-4 w-4 accent-primary"
                            checked={selectedIds.has(inv.$id)}
                            onChange={(e) => toggleInvoiceSelected(inv.$id, e.target.checked)}
                          />
                        </label>
                      </TableCell>
                      <TableCell className="font-medium">{inv.invoiceNumber}</TableCell>
                      <TableCell>{clientNameFor(clients || [], inv.client)}</TableCell>
                      <TableCell className="hidden md:table-cell">{formatDate(inv.issueDate)}</TableCell>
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
                              <DropdownMenuItem onClick={() => { if (confirmAction(`Cancel invoice ${inv.invoiceNumber}? Payments must be reversed and the invoice cannot be reactivated.`)) handleStatusChange(inv, "cancelled") }}>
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
        <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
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
                    await mutateInvoiceItems()
                    const fresh = await getInvoice(viewInvoice.$id)
                    setViewInvoice(fresh)
                    mutate(); refreshStats(); void globalSWRMutate(["invoices"]); void globalSWRMutate(["dashboardOverview"])
                  }}
                />
              )}

              <div className="border rounded-lg p-3 space-y-2">
                <DocumentTotalsSummary subtotal={viewInvoice.subtotal} taxRate={viewInvoice.taxRate} taxAmount={viewInvoice.taxAmount} discount={viewInvoice.discount} total={viewInvoice.total} />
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
              {["sent", "partially_paid", "overdue"].includes(viewInvoice.status) && (
                <PaymentOptions
                  amount={Math.max(0, remainingCents(viewInvoice.total, payments.filter(p => relationId(p.invoice) === viewInvoice.$id))) / 100}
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
