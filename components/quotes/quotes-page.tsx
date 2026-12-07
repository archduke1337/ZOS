"use client"

import { relationId } from "@/lib/appwrite/activity-project"
import { formatCurrency } from "@/lib/finance/money"
import { PageHeading } from "@/components/ui/page-heading"

import { useState, useTransition } from "react"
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
import { useQuotations, useClients, useProjects } from "@/hooks/use-data"
import { createQuotation, updateQuotation, deleteQuotation, getQuotation, getQuotationItems } from "@/lib/appwrite/data-actions"
import { LineItemsEditor as DocumentLineItemsEditor, type LineItem as DocumentLineItem } from "@/components/finance/line-items-editor"
import type { Quotation } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Plus,
  MoreHorizontal,
  FileText,
  Calendar,
  AlertTriangle,
  Trash2,
  Loader2,
  Eye,
} from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"

type QuotationStatusType = "draft" | "sent" | "accepted" | "rejected" | "expired"

const statusColumns: { id: QuotationStatusType; title: string; color: string }[] = [
  { id: "draft", title: "Draft", color: "bg-muted" },
  { id: "sent", title: "Sent", color: "bg-neutral-500" },
  { id: "accepted", title: "Accepted", color: "bg-neutral-500" },
  { id: "rejected", title: "Rejected", color: "bg-destructive" },
  { id: "expired", title: "Expired", color: "bg-neutral-500" },
]

interface LineItem {
  description: string
  quantity: number
  unitPrice: number
}

function generateQuotationNumber() {
  const prefix = "QTN"
  const date = new Date().toISOString().slice(2, 10).replace(/-/g, "")
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase()
  return `${prefix}-${date}-${rand}`
}

export function QuotesPage() {
  const { quotations, isLoading, mutate } = useQuotations()
  const { clients } = useClients()
  const { projects } = useProjects()
  const { toast } = useToast()

  const [builderOpen, setBuilderOpen] = useState(false)
  const [viewingQuotation, setViewingQuotation] = useState<Quotation | null>(null)
  const [quotationLines, setQuotationLines] = useState<DocumentLineItem[]>([])

  const toLines = (items: { $id: string; description: string; quantity: number; unitPrice: number; amount?: number }[]) =>
    items.map(item => ({ $id: item.$id, description: item.description, quantity: item.quantity, unitPrice: item.unitPrice, amount: item.amount }))

  const openQuotation = (quotation: Quotation) => {
    setViewingQuotation(quotation)
    setViewModalOpen(true)
    setQuotationLines([])
    startTransition(async () => {
      try {
        setQuotationLines(toLines(await getQuotationItems(quotation.$id)))
      } catch {
        setQuotationLines([])
      }
    })
  }
  const [viewModalOpen, setViewModalOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  // Create form state
  const [selectedClientId, setSelectedClientId] = useState("")
  const [selectedProjectId, setSelectedProjectId] = useState("")
  const [quotationNumber, setQuotationNumber] = useState("")
  const [validUntil, setValidUntil] = useState("")
  const [taxRate, setTaxRate] = useState("")
  const [discount, setDiscount] = useState("")
  const [notes, setNotes] = useState("")
  const [lineItems, setLineItems] = useState<LineItem[]>([{ description: "", quantity: 1, unitPrice: 0 }])

  const addLineItem = () => {
    setLineItems([...lineItems, { description: "", quantity: 1, unitPrice: 0 }])
  }

  const removeLineItem = (index: number) => {
    if (lineItems.length > 1) {
      setLineItems(lineItems.filter((_, i) => i !== index))
    }
  }

  const updateLineItem = (index: number, field: keyof LineItem, value: string | number) => {
    setLineItems(lineItems.map((item, i) => (i === index ? { ...item, [field]: value } : item)))
  }

  const calculateSubtotal = () => lineItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  const calculateTax = () => calculateSubtotal() * (parseFloat(taxRate) || 0) / 100
  const calculateTotal = () => calculateSubtotal() + calculateTax() - (parseFloat(discount) || 0)

  const getDaysUntilExpiry = (validUntilDate: string | null) => {
    if (!validUntilDate) return null
    return Math.ceil((new Date(validUntilDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
  }

  const getClientName = (clientId: string | null) => {
    if (!clientId) return "No Client"
    return clients.find((c) => c.$id === relationId(clientId))?.name || "Unknown Client"
  }

  const getProjectName = (projectId: string | null) => {
    if (!projectId) return null
    return projects.find((p) => p.$id === projectId)?.name || null
  }

  const resetForm = () => {
    setSelectedClientId("")
    setSelectedProjectId("")
    setQuotationNumber("")
    setValidUntil("")
    setTaxRate("")
    setDiscount("")
    setNotes("")
    setLineItems([{ description: "", quantity: 1, unitPrice: 0 }])
  }

  const handleCreateQuotation = async () => {
    if (!selectedClientId) {
      toast({ title: "Validation Error", description: "Please select a client", variant: "destructive" })
      return
    }

    const validItems = lineItems.filter((item) => item.description && item.unitPrice > 0)
    if (validItems.length === 0) {
      toast({ title: "Validation Error", description: "Please add at least one line item", variant: "destructive" })
      return
    }

    const qNum = quotationNumber || generateQuotationNumber()

    startTransition(async () => {
      try {
        await createQuotation({
          clientId: selectedClientId,
          projectId: selectedProjectId && selectedProjectId !== "none" ? selectedProjectId : undefined,
          quotationNumber: qNum,
          items: validItems.map((item) => ({
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
          taxRate: parseFloat(taxRate) || undefined,
          discount: parseFloat(discount) || undefined,
          validUntil: validUntil || undefined,
          notes: notes || undefined,
        })

        await mutate()
        setBuilderOpen(false)
        resetForm()
        toast({ title: "Quotation created" })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to create quotation",
          variant: "destructive",
        })
      }
    })
  }

  const handleStatusChange = async (id: string, status: string) => {
    startTransition(async () => {
      try {
        await updateQuotation(id, { status })
        await mutate()
        toast({ title: "Success", description: `Quotation marked as ${status}` })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to update quotation",
          variant: "destructive",
        })
      }
    })
  }

  const handleDeleteQuotation = async (id: string) => {
    if (!confirmDelete("this quotation", "Its line items are removed too.")) return
    startTransition(async () => {
      try {
        await deleteQuotation(id)
        await mutate()
        toast({ title: "Quotation deleted" })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to delete quotation",
          variant: "destructive",
        })
      }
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Quotes" description="Client proposals and approval status." />
        </div>
        <Dialog open={builderOpen} onOpenChange={setBuilderOpen}>
          <DialogTrigger asChild>
            <Button
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
              onClick={() => setQuotationNumber(generateQuotationNumber())}
            >
              <Plus className="h-4 w-4 mr-2" />
              Create Quotation
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[650px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Quotation Builder</DialogTitle>
              <DialogDescription>Create a new quotation for your client</DialogDescription>
            </DialogHeader>

            <div className="grid gap-5 py-4">
              {/* Client & Project */}
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label>Client *</Label>
                  <Select value={selectedClientId} onValueChange={setSelectedClientId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select client" />
                    </SelectTrigger>
                    <SelectContent>
                      {clients.map((client) => (
                        <SelectItem key={client.$id} value={client.$id}>
                          {client.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label>Project</Label>
                  <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Optional" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {projects.map((p) => (
                        <SelectItem key={p.$id} value={p.$id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Quotation Number & Valid Until */}
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label>Quotation Number</Label>
                  <Input value={quotationNumber} onChange={(e) => setQuotationNumber(e.target.value)} />
                </div>
                <div className="grid gap-2">
                  <Label>Valid Until</Label>
                  <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
                </div>
              </div>

              {/* Line Items */}
              <div className="grid gap-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">Line Items</Label>
                  <Button variant="ghost" size="sm" onClick={addLineItem}>
                    <Plus className="h-4 w-4 mr-1" />
                    Add Item
                  </Button>
                </div>
                {lineItems.map((item, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <Input
                      placeholder="Description"
                      value={item.description}
                      onChange={(e) => updateLineItem(index, "description", e.target.value)}
                      className="flex-1"
                    />
                    <Input
                      type="number"
                      placeholder="Qty"
                      min={1}
                      value={item.quantity || ""}
                      onChange={(e) => updateLineItem(index, "quantity", parseInt(e.target.value) || 1)}
                      className="w-20"
                    />
                    <Input
                      type="number"
                      placeholder="Unit Price"
                      value={item.unitPrice || ""}
                      onChange={(e) => updateLineItem(index, "unitPrice", parseFloat(e.target.value) || 0)}
                      className="w-28"
                    />
                    <span className="text-sm text-muted-foreground w-20 text-right">
                      {formatCurrency(item.quantity * item.unitPrice)}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeLineItem(index)}
                      disabled={lineItems.length === 1}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>

              {/* Tax & Discount */}
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label>Tax Rate (%)</Label>
                  <Input
                    type="number"
                    placeholder="e.g., 18"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label>Discount (₹)</Label>
                  <Input
                    type="number"
                    placeholder="0"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                  />
                </div>
              </div>

              {/* Notes */}
              <div className="grid gap-2">
                <Label>Notes</Label>
                <textarea
                  placeholder="Additional notes..."
                  className="w-full px-3 py-2 border rounded-md text-sm resize-none bg-transparent"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              {/* Total */}
              <div className="p-4 rounded-lg bg-primary/10 border border-primary/20 space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Subtotal</span>
                  <span>{formatCurrency(calculateSubtotal())}</span>
                </div>
                {(parseFloat(taxRate) || 0) > 0 && (
                  <div className="flex justify-between text-sm">
                    <span>Tax ({taxRate}%)</span>
                    <span>{formatCurrency(calculateTax())}</span>
                  </div>
                )}
                {(parseFloat(discount) || 0) > 0 && (
                  <div className="flex justify-between text-sm text-destructive">
                    <span>Discount</span>
                    <span>-{formatCurrency(parseFloat(discount) || 0)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-lg border-t pt-2">
                  <span>Total</span>
                  <span className="text-primary">{formatCurrency(calculateTotal())}</span>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => { setBuilderOpen(false); resetForm() }}>Cancel</Button>
              <Button
                className="bg-primary hover:bg-primary/90"
                onClick={handleCreateQuotation}
                disabled={isPending || !selectedClientId || calculateTotal() <= 0}
              >
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Create Quotation"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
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
                          className={expiringSoon && quotation.status === "sent" ? "border-neutral-500/50" : ""}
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
                                  <Button variant="ghost" size="icon" aria-label={`Actions for ${quotation.quotationNumber}`} className="h-6 w-6">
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
                                  className={`flex items-center gap-1 text-xs ${daysLeft <= 7 ? "text-neutral-500" : "text-muted-foreground"}`}
                                >
                                  {daysLeft <= 7 && <AlertTriangle className="h-3 w-3" />}
                                  {daysLeft > 0 ? `${daysLeft}d left` : "Expired"}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-3 text-xs text-muted-foreground">
                              <div className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                <span>{new Date(quotation.$createdAt).toLocaleDateString()}</span>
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
            <Card className="border-neutral-500/50 bg-neutral-500/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2 text-neutral-500">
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
      <Dialog open={viewModalOpen} onOpenChange={setViewModalOpen}>
        <DialogContent className="sm:max-w-[550px] max-h-[90vh] overflow-y-auto">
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
                      viewingQuotation.status === "accepted"
                        ? "bg-neutral-500"
                        : viewingQuotation.status === "rejected"
                          ? "bg-destructive text-white"
                          : viewingQuotation.status === "sent"
                            ? "bg-neutral-500 text-white"
                            : ""
                    }
                  >
                    {viewingQuotation.status.charAt(0).toUpperCase() + viewingQuotation.status.slice(1)}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-4">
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

                <div className="p-4 rounded-lg bg-muted/30 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Subtotal</span>
                    <span>{formatCurrency(viewingQuotation.subtotal)}</span>
                  </div>
                  {(viewingQuotation.taxAmount || 0) > 0 && (
                    <div className="flex justify-between text-sm">
                      <span>Tax ({viewingQuotation.taxRate}%)</span>
                      <span>{formatCurrency(viewingQuotation.taxAmount || 0)}</span>
                    </div>
                  )}
                  {(viewingQuotation.discount || 0) > 0 && (
                    <div className="flex justify-between text-sm text-destructive">
                      <span>Discount</span>
                      <span>-{formatCurrency(viewingQuotation.discount || 0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-lg border-t pt-2">
                    <span>Total</span>
                    <span className="text-primary">{formatCurrency(viewingQuotation.total)}</span>
                  </div>
                </div>

                {viewingQuotation.validUntil && (
                  <div>
                    <Label className="text-sm text-muted-foreground">Valid Until</Label>
                    <p className="mt-1 font-medium flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      {new Date(viewingQuotation.validUntil).toLocaleDateString("en-IN", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </p>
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
                    onChanged={async () => {
                      const [items, fresh] = await Promise.all([
                        getQuotationItems(viewingQuotation.$id),
                        getQuotation(viewingQuotation.$id),
                      ])
                      setQuotationLines(toLines(items))
                      setViewingQuotation(fresh)
                      mutate()
                    }}
                  />
                )}

                <div className="grid grid-cols-2 gap-4 text-sm text-muted-foreground border-t pt-4">
                  <div>
                    <span>Created:</span>
                    <p className="font-medium text-foreground">{new Date(viewingQuotation.$createdAt).toLocaleDateString()}</p>
                  </div>
                  <div>
                    <span>Last Updated:</span>
                    <p className="font-medium text-foreground">{new Date(viewingQuotation.$updatedAt).toLocaleDateString()}</p>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setViewModalOpen(false)}>Close</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
