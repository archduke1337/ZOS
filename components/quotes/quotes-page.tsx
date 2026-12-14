"use client"

import { toastActionError } from "@/lib/ui/action-error"

import { AuditTimestamps } from "@/components/ui/audit-timestamps"
import { formatLongDate } from "@/lib/dates"

import { FinanceReadOnlyNotice } from "@/components/finance/finance-readonly-notice"
import { formatDate, localToday } from "@/lib/dates"
import { formatCurrency } from "@/lib/finance/money"
import { randomAlphanumericSuffix } from "@/lib/finance/documents"
import { PageHeading } from "@/components/ui/page-heading"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { KanbanSkeleton } from "@/components/dashboard/loading-skeleton"
import { useQuotations, useClients, useProjects, useQuotationItems } from "@/hooks/use-data"
import { useDocumentPreview } from "@/components/finance/use-document-preview"
import { DocumentTotalsSummary } from "@/components/finance/document-totals-summary"
import { createQuotation, updateQuotation, deleteQuotation } from "@/lib/appwrite/data-actions"
import { DraftLineItemsEditor, LineItemsEditor as DocumentLineItemsEditor } from "@/components/finance/line-items-editor"
import type { Quotation } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import { Textarea } from "@/components/ui/textarea"
import { ClientProjectFields, TaxDiscountFields } from "@/components/finance/document-builder-fields"
import { TemplatePicker } from "@/components/templates/template-picker"
import { FormDialog } from "@/components/ui/form-dialog"
import { DataLoadError } from "@/components/ui/data-load-error"
import {
  Plus,
  MoreHorizontal,
  FileText,
  Receipt,
  Calendar,
  AlertTriangle,
  Trash2,
  Eye,
} from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"
import { clientNameFor } from "@/lib/ui/status"
import { nameById } from "@/lib/ui/names"

type QuotationStatusType = "draft" | "sent" | "accepted" | "rejected" | "expired"

const statusColumns: { id: QuotationStatusType; title: string; color: string }[] = [
  { id: "draft", title: "Draft", color: "bg-muted-bg" },
  { id: "sent", title: "Sent", color: "bg-muted-foreground" },
  { id: "accepted", title: "Accepted", color: "bg-muted-foreground" },
  { id: "rejected", title: "Rejected", color: "bg-destructive" },
  { id: "expired", title: "Expired", color: "bg-muted-foreground" },
]

interface LineItem {
  description: string
  quantity: number
  unitPrice: number
  serviceId?: string
}

function generateQuotationNumber() {
  const prefix = "QTN"
  const date = new Date().toISOString().slice(2, 10).replace(/-/g, "")
  const rand = randomAlphanumericSuffix(4)
  return `${prefix}-${date}-${rand}`
}

export function QuotesPage() {
  const router = useRouter()
  const { quotations, isLoading, isError, mutate } = useQuotations()
  const { clients } = useClients()
  const { projects } = useProjects()
  const { toast } = useToast()

  const [builderOpen, setBuilderOpen] = useState(false)
  const [viewingQuotationId, setViewingQuotationId] = useState<string | null>(null)
  const viewingQuotation = quotations.find(q => q.$id === viewingQuotationId) ?? null
  const { items: quotationLines, isLoading: quotationLinesLoading, mutate: mutateQuotationItems } = useQuotationItems(viewingQuotation?.$id)

  const openQuotation = (quotation: Quotation) => {
    setViewingQuotationId(quotation.$id)
  }

  // ?quote= deep link: store the id once on mount; viewingQuotation derives
  // from the loaded list, so the dialog opens as soon as the quote arrives.
  // The param is stripped immediately; a miss toasts once the list loaded.
  const quoteDeepLinkHandledRef = useRef(false)
  const [quoteParamId, setQuoteParamId] = useState<string | null>(null)
  useEffect(() => {
    if (quoteDeepLinkHandledRef.current) return
    const quoteId = new URLSearchParams(window.location.search).get("quote")
    if (!quoteId) return
    quoteDeepLinkHandledRef.current = true
    let cancelled = false
    let settled = false
    void (async () => {
      await Promise.resolve()
      if (cancelled) return
      settled = true
      setViewingQuotationId(quoteId)
      setQuoteParamId(quoteId)
      const params = new URLSearchParams(window.location.search)
      params.delete("quote")
      const qs = params.toString()
      window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname)
    })()
    return () => {
      cancelled = true
      if (!settled) quoteDeepLinkHandledRef.current = false
    }
  }, [])
  const quoteMissToastedRef = useRef(false)
  useEffect(() => {
    if (!quoteParamId || isLoading || quoteMissToastedRef.current) return
    if (!quotations.some(q => q.$id === quoteParamId)) {
      quoteMissToastedRef.current = true
      toast({ title: "Quotation not found", description: "The linked quotation could not be found.", variant: "destructive" })
    }
  }, [quoteParamId, quotations, isLoading, toast])
  const [isPending, startTransition] = useTransition()

  // Create form state
  const [selectedClientId, setSelectedClientId] = useState("")
  const [selectedProjectId, setSelectedProjectId] = useState("")
  const [quotationNumber, setQuotationNumber] = useState("")
  const [validUntil, setValidUntil] = useState("")
  const [taxRate, setTaxRate] = useState("")
  const [discount, setDiscount] = useState("")
  const [notes, setNotes] = useState("")
  const [internalNotes, setInternalNotes] = useState("")
  const [lineItems, setLineItems] = useState<LineItem[]>([{ description: "", quantity: 1, unitPrice: 0 }])

  // Preview with the server's own totals (same rounding and rules), falling
  // back to raw sums while the form is still incomplete.
  const taxRateValue = Number.parseFloat(taxRate) || 0
  const discountValue = Number.parseFloat(discount) || 0
  const { validItems: previewItems, previewTotals, subtotal: previewSubtotal, tax: previewTax, total: previewTotal } = useDocumentPreview(lineItems, taxRateValue, discountValue)
  const amountsValid = Number.isFinite(taxRateValue) && taxRateValue >= 0 && taxRateValue <= 100
    && Number.isFinite(discountValue) && discountValue >= 0
  const validUntilInPast = Boolean(validUntil && validUntil < localToday())
  const discountExceedsTotal = Boolean(previewItems.length > 0 && amountsValid && previewTotals === null)
  const canCreateQuotation = Boolean(selectedClientId) && amountsValid && !validUntilInPast
    && previewItems.length > 0 && previewTotals !== null && previewTotals.total > 0

  const getDaysUntilExpiry = (validUntilDate: string | null) => {
    if (!validUntilDate) return null
    return Math.ceil((new Date(validUntilDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
  }

  const getClientName = (clientId: string | null) => clientNameFor(clients, clientId)

  const getProjectName = (projectId: string | null) => nameById(projects, projectId, "") || null

  const resetForm = () => {
    setSelectedClientId("")
    setSelectedProjectId("")
    setQuotationNumber("")
    setValidUntil("")
    setTaxRate("")
    setDiscount("")
    setNotes("")
    setInternalNotes("")
    setLineItems([{ description: "", quantity: 1, unitPrice: 0 }])
  }

  const handleCreateQuotation = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedClientId) {
      toast({ title: "Validation Error", description: "Please select a client", variant: "destructive" })
      return
    }
    if (previewItems.length === 0) {
      toast({ title: "Validation Error", description: "Please add at least one line item", variant: "destructive" })
      return
    }
    if (validUntilInPast) {
      toast({ title: "Validation Error", description: "Valid-until date cannot be in the past", variant: "destructive" })
      return
    }
    if (!amountsValid) {
      toast({ title: "Validation Error", description: "Tax rate must be 0–100 and discount cannot be negative", variant: "destructive" })
      return
    }
    if (previewTotals === null || previewTotals.total <= 0) {
      toast({ title: "Validation Error", description: "Discount cannot exceed the subtotal plus tax", variant: "destructive" })
      return
    }

    const qNum = quotationNumber.trim() || generateQuotationNumber()

    startTransition(async () => {
      try {
        await createQuotation({
          clientId: selectedClientId,
          projectId: selectedProjectId || undefined,
          quotationNumber: qNum,
          items: previewItems.map((item) => ({
            ...(item.serviceId ? { serviceId: item.serviceId } : {}),
            description: item.description.trim(),
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
          taxRate: taxRateValue || undefined,
          discount: discountValue || undefined,
          validUntil: validUntil || undefined,
          notes: notes.trim() || undefined,
          internalNotes: internalNotes.trim() || undefined,
        })
      } catch (error) {
        toastActionError(toast, error, "Failed to create quotation")
        return
      }
      // Revalidation failure must never rewrite a successful create as a
      // failure (which invites a duplicate-causing retry).
      setBuilderOpen(false)
      resetForm()
      toast({ title: "Quotation created" })
      void mutate()
    })
  }

  const handleStatusChange = async (id: string, status: string) => {
    startTransition(async () => {
      try {
        await updateQuotation(id, { status })
      } catch (error) {
        toastActionError(toast, error, "Failed to update quotation")
        return
      }
      toast({ title: "Success", description: `Quotation marked as ${status}` })
      void mutate()
    })
  }

  const handleDeleteQuotation = async (id: string) => {
    startTransition(async () => {
      if (!(await confirmDelete("this quotation", "Its line items are removed too."))) return
      try {
        await deleteQuotation(id)
      } catch (error) {
        toastActionError(toast, error, "Failed to delete quotation")
        return
      }
      toast({ title: "Quotation deleted" })
      void mutate()
    })
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between flex-wrap gap-4">
          <div>
            <PageHeading title="Quotes" description="Client proposals and approval status." />
          </div>
        </div>
        <KanbanSkeleton />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <PageHeading title="Quotes" description="Client proposals and approval status." />
        <DataLoadError message="Could not load quotations." onRetry={() => { void mutate() }} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <FinanceReadOnlyNotice />
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Quotes" description="Client proposals and approval status." />
        </div>
        <FormDialog
          open={builderOpen}
          onOpenChange={open => { setBuilderOpen(open); if (!open) resetForm() }}
          title="Quotation Builder"
          description="Create a new quotation for your client"
          pending={isPending}
          submitDisabled={!canCreateQuotation}
          submitLabel="Create Quotation"
          pendingLabel="Creating..."
          onSubmit={handleCreateQuotation}
          contentClassName="sm:max-w-[650px]"
          trigger={<DialogTrigger asChild><Button onClick={() => setQuotationNumber(generateQuotationNumber())}><Plus className="h-4 w-4 mr-2" />Create Quotation</Button></DialogTrigger>}
        >
            <div className="grid gap-5 py-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <ClientProjectFields
                  idPrefix="quote"
                  clientId={selectedClientId}
                  projectId={selectedProjectId}
                  clients={clients}
                  projects={projects}
                  onClientChange={v => { setSelectedClientId(v); setSelectedProjectId("") }}
                  onProjectChange={setSelectedProjectId}
                />
              </div>

              {/* Quotation Number & Valid Until */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="quote-number">Quotation Number</Label>
                  <Input id="quote-number" value={quotationNumber} onChange={(e) => setQuotationNumber(e.target.value)} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="quote-valid-until">Valid Until</Label>
                  <Input id="quote-valid-until" type="date" min={localToday()} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
                </div>
              </div>
              {validUntilInPast && <p role="alert" className="text-sm text-destructive">Valid-until date cannot be in the past.</p>}

              {/* Line Items */}
              <DraftLineItemsEditor items={lineItems} onChange={setLineItems} />

              {/* Tax & Discount */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TaxDiscountFields idPrefix="quote" taxRate={taxRate} discount={discount} onTaxRate={setTaxRate} onDiscount={setDiscount} />
              </div>
              {discountExceedsTotal && <p role="alert" className="text-sm text-destructive">Discount cannot exceed the subtotal plus tax.</p>}
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground">Subtotal: {formatCurrency(previewSubtotal)}</div>
                <div className="text-sm text-muted-foreground">Tax: {formatCurrency(previewTax)}</div>
                {discountValue > 0 && <div className="text-sm text-muted-foreground">Discount: -{formatCurrency(discountValue)}</div>}
                <div className="text-lg font-bold">Total: {formatCurrency(previewTotal)}</div>
              </div>

              <TemplatePicker
                kind="quotation"
                values={{
                  client_name: clients.find(c => c.$id === selectedClientId)?.name ?? "",
                  quotation_number: quotationNumber,
                  valid_until: validUntil,
                  amount: formatCurrency(previewTotal),
                  total: formatCurrency(previewTotal),
                  project_name: projects.find(p => p.$id === selectedProjectId)?.name ?? "",
                }}
                onInsert={text => setNotes(current => current.trim() ? `${current.trim()}\n\n${text}` : text)}
              />

              {/* Notes */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="quote-notes">Notes (client-visible)</Label>
                  <Textarea
                    id="quote-notes"
                    placeholder="Additional notes..."
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="quote-internal-notes">Internal notes (staff only)</Label>
                  <Textarea
                    id="quote-internal-notes"
                    placeholder="Working notes — never shown in the portal"
                    rows={2}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                  />
                </div>
              </div>

              {/* Total */}
              <div className="p-4 rounded-lg bg-primary/10 border border-primary/20 space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Subtotal</span>
                  <span>{formatCurrency(previewSubtotal)}</span>
                </div>
                {taxRateValue > 0 && (
                  <div className="flex justify-between text-sm">
                    <span>Tax ({taxRate}%)</span>
                    <span>{formatCurrency(previewTax)}</span>
                  </div>
                )}
                {discountValue > 0 && (
                  <div className="flex justify-between text-sm text-destructive">
                    <span>Discount</span>
                    <span>-{formatCurrency(discountValue)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-lg border-t pt-2">
                  <span>Total</span>
                  <span className="text-primary">{formatCurrency(previewTotal)}</span>
                </div>
              </div>
            </div>
        </FormDialog>
      </div>

      {quotations.length === 0 ? (
        <Card className="p-12 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <FileText className="h-6 w-6 text-primary" />
          </div>
          <h3 className="text-lg font-semibold mb-2">No quotations yet</h3>
          <p className="text-muted-foreground mb-4">Create your first quotation to start managing proposals.</p>
          <Button onClick={() => { setQuotationNumber(generateQuotationNumber()); setBuilderOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" />
            Create Your First Quotation
          </Button>
        </Card>
      ) : (
        <>
          {/* Quotation Kanban */}
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 min-h-[500px]">
            {statusColumns.map((column) => {
              const columnQuotations = quotations.filter((q) => q.status === column.id)

              return (
                <div key={column.id} className="flex flex-col bg-secondary/30 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className={`h-2 w-2 rounded-full ${column.color}`} />
                      <h3 className="font-semibold text-foreground text-sm">{column.title}</h3>
                      <Badge variant="secondary" className="text-xs">{columnQuotations.length}</Badge>
                    </div>
                  </div>

                  <div className="flex-1 space-y-3 overflow-auto">
                    {columnQuotations.map((quotation) => {
                      const daysLeft = getDaysUntilExpiry(quotation.validUntil)
                      const expiringSoon = daysLeft !== null && daysLeft > 0 && daysLeft <= 7

                      return (
                        <Card
                          key={quotation.$id}
                          className={expiringSoon && quotation.status === "sent" ? "border-muted-foreground/50" : ""}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <FileText className="h-4 w-4 text-primary" />
                                  <span className="font-medium text-foreground text-sm">
                                    {quotation.quotationNumber}
                                  </span>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                  {getClientName(quotation.client)}
                                </p>
                              </div>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" aria-label={`Actions for ${quotation.quotationNumber}`} className="h-11 w-11 md:h-9 md:w-9">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => openQuotation(quotation)}>
                                    <Eye className="h-3 w-3 mr-2" />
                                    View Details
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />

                                  {quotation.status === "draft" && (
                                    <DropdownMenuItem onClick={() => handleStatusChange(quotation.$id, "sent")}>
                                      Mark as Sent
                                    </DropdownMenuItem>
                                  )}
                                  {quotation.status === "sent" && (
                                    <>
                                      <DropdownMenuItem onClick={() => handleStatusChange(quotation.$id, "accepted")}>
                                        Mark as Accepted
                                      </DropdownMenuItem>
                                      <DropdownMenuItem onClick={() => handleStatusChange(quotation.$id, "rejected")}>
                                        Mark as Rejected
                                      </DropdownMenuItem>
                                    </>
                                  )}
                                  {quotation.status === "accepted" && (
                                    <DropdownMenuItem onClick={() => router.push(`/invoices?createFromQuote=${quotation.$id}`)}>
                                      <Receipt className="h-3 w-3 mr-2" />
                                      Create invoice
                                    </DropdownMenuItem>
                                  )}
                                  {(quotation.status === "accepted" || quotation.status === "rejected") && (
                                    <DropdownMenuItem onClick={() => handleStatusChange(quotation.$id, "sent")}>
                                      Revert to Sent
                                    </DropdownMenuItem>
                                  )}

                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="text-destructive"
                                    onClick={() => handleDeleteQuotation(quotation.$id)}
                                  >
                                    <Trash2 className="h-3 w-3 mr-2" />
                                    Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>

                            {getProjectName(quotation.projectId) && (
                              <Badge variant="secondary" className="text-[10px] mb-2">
                                {getProjectName(quotation.projectId)}
                              </Badge>
                            )}

                            <div className="flex items-center justify-between mb-3">
                              <span className="text-lg font-bold text-primary">
                                {formatCurrency(quotation.total)}
                              </span>
                              {quotation.status === "sent" && daysLeft !== null && (
                                <div
                                  className={`flex items-center gap-1 text-xs ${daysLeft <= 0 ? "font-medium text-destructive" : daysLeft <= 7 ? "text-muted-foreground" : "text-muted-foreground"}`}
                                >
                                  {daysLeft <= 7 && <AlertTriangle className="h-3 w-3" />}
                                  {daysLeft > 0 ? `${daysLeft}d left` : "Expired"}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-3 text-xs text-muted-foreground">
                              <div className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                <span>{formatDate(quotation.$createdAt)}</span>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      )
                    })}

                    {columnQuotations.length === 0 && (
                      <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                        <FileText className="h-8 w-8 mb-2 opacity-50" />
                        <p className="text-sm">No quotations</p>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Expiring Soon Alert */}
          {quotations.filter((q) => q.status === "sent" && getDaysUntilExpiry(q.validUntil) !== null && (getDaysUntilExpiry(q.validUntil) || 0) <= 7 && (getDaysUntilExpiry(q.validUntil) || 0) > 0).length > 0 && (
            <Card className="border-muted-foreground/50 bg-muted-foreground/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2 text-muted-foreground">
                  <AlertTriangle className="h-4 w-4" />
                  Expiring Soon
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Some quotations will expire within 7 days. Consider sending reminders to clients.
                </p>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* View Quotation Modal */}
      <Dialog open={!!viewingQuotation} onOpenChange={open => { if (!open) setViewingQuotationId(null) }}>
        <DialogContent className="sm:max-w-[550px]">
          {viewingQuotation && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" />
                  {viewingQuotation.quotationNumber}
                </DialogTitle>
                <DialogDescription>Quotation Details</DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={viewingQuotation.status === "accepted" ? "default" : "outline"}
                    className={
                      viewingQuotation.status === "rejected"
                        ? "bg-destructive text-destructive-foreground"
                        : viewingQuotation.status === "sent"
                          ? "bg-muted-foreground text-background"
                          : ""
                    }
                  >
                    {viewingQuotation.status.charAt(0).toUpperCase() + viewingQuotation.status.slice(1)}
                  </Badge>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <Label className="text-sm text-muted-foreground">Client</Label>
                    <p className="mt-1 font-medium">{getClientName(viewingQuotation.client)}</p>
                  </div>
                  {viewingQuotation.projectId && (
                    <div>
                      <Label className="text-sm text-muted-foreground">Project</Label>
                      <p className="mt-1 font-medium">{getProjectName(viewingQuotation.projectId)}</p>
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-lg bg-muted-bg/30 space-y-2">
                  <DocumentTotalsSummary accent subtotal={viewingQuotation.subtotal} taxRate={viewingQuotation.taxRate} taxAmount={viewingQuotation.taxAmount} discount={viewingQuotation.discount} total={viewingQuotation.total} />
                </div>

                {viewingQuotation.validUntil && (
                  <div>
                    <Label className="text-sm text-muted-foreground">Valid Until</Label>
                    <p className="mt-1 font-medium flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      {formatLongDate(viewingQuotation.validUntil)}
                      {viewingQuotation.status === "sent" && getDaysUntilExpiry(viewingQuotation.validUntil) !== null && (getDaysUntilExpiry(viewingQuotation.validUntil) || 0) <= 0 && (
                        <Badge variant="destructive">Expired</Badge>
                      )}
                    </p>
                  </div>
                )}

                {viewingQuotation.internalNotes && (
                  <div>
                    <Label className="text-sm text-muted-foreground">Internal notes (staff only)</Label>
                    <p className="mt-1 text-sm">{viewingQuotation.internalNotes}</p>
                  </div>
                )}

                {viewingQuotation.notes && (
                  <div>
                    <Label className="text-sm text-muted-foreground">Notes</Label>
                    <p className="mt-1 text-sm">{viewingQuotation.notes}</p>
                  </div>
                )}

                {["draft", "sent"].includes(viewingQuotation.status) && (
                  <DocumentLineItemsEditor
                    kind="quotation"
                    documentId={viewingQuotation.$id}
                    items={quotationLines}
                    loading={quotationLinesLoading}
                    onChanged={async () => {
                      // Save already succeeded before this callback; refresh
                      // failures surface as their own warning, not a save error.
                      try {
                        await mutateQuotationItems()
                      } catch (error) {
                        toastActionError(toast, error, "Line saved, but the quotation could not refresh. Reopen it to see the change.")
                      }
                      mutate()
                    }}
                  />
                )}

                <AuditTimestamps createdAt={viewingQuotation.$createdAt} updatedAt={viewingQuotation.$updatedAt} />
              </div>
              <DialogFooter>
                {viewingQuotation.status === "accepted" && (
                  <Button onClick={() => router.push(`/invoices?createFromQuote=${viewingQuotation.$id}`)}>
                    <Receipt className="h-4 w-4 mr-2" /> Create invoice
                  </Button>
                )}
                <Button variant="outline" onClick={() => setViewingQuotationId(null)}>Close</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
