"use client"

import { useState, useTransition, useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useInvoices, useClients, useProjects } from "@/hooks/use-data"
import { createInvoice, updateInvoiceStatus, deleteInvoice, updateInvoice } from "@/lib/appwrite/data-actions"
import { useToast } from "@/hooks/use-toast"
import { InvoiceEditor } from "./invoice-editor"
import { InvoicePDF } from "./invoice-pdf"
import { Plus, MoreHorizontal, Send, DollarSign, Trash2, FileText, Filter, TrendingUp, Clock, CheckCircle2, AlertTriangle, Eye } from "lucide-react"

interface InvoiceFormState {
  clientId: string
  projectId: string
  invoiceNumber: string
  issueDate: string
  dueDate: string
  paymentMethod: string
  upi: string // Optional override for default UPI ID
  notes: string
  items: Array<{ description: string; quantity: number; rate: number }>
}

export function InvoicesPage() {
  const { invoices, isLoading, mutate } = useInvoices()
  const { clients, isLoading: clientsLoading } = useClients()
  const { projects, isLoading: projectsLoading } = useProjects()
  const { toast } = useToast()

  const [selectedProject, setSelectedProject] = useState<string>("all")
  const [addInvoiceOpen, setAddInvoiceOpen] = useState(false)
  const [editingInvoice, setEditingInvoice] = useState<any>(null)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [viewingInvoice, setViewingInvoice] = useState<any>(null)
  const [viewModalOpen, setViewModalOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  const [formState, setFormState] = useState<InvoiceFormState>({
    clientId: "",
    projectId: "",
    invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
    issueDate: new Date().toISOString().split("T")[0],
    dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    paymentMethod: "Bank Transfer",
    upi: "",
    notes: "",
    items: [{ description: "", quantity: 1, rate: 0 }],
  })

  const filteredInvoices =
    selectedProject === "all" ? invoices : invoices.filter((inv) => inv.projectId === selectedProject)

  const getClientName = (clientId: string) => clients.find((c) => c.$id === clientId)?.name || "Unknown"
  const getProjectName = (projectId: string) => projects.find((p) => p.$id === projectId)?.name || "No Project"

  const calculateTotal = () => {
    const subtotal = formState.items.reduce((sum, item) => sum + item.quantity * item.rate, 0)
    const tax = subtotal * 0.18
    return { subtotal, tax, total: subtotal + tax }
  }

  const { subtotal, tax, total } = calculateTotal()

  // Calculate billing metrics
  const billingStats = useMemo(() => {
    const stats = {
      totalInvoiced: 0,
      totalPaid: 0,
      totalPending: 0,
      totalOverdue: 0,
      paidPercentage: 0,
      invoiceCount: invoices.length,
      paidCount: 0,
      overdueCount: 0,
    }

    invoices.forEach((invoice) => {
      stats.totalInvoiced += invoice.total

      if (invoice.status === "paid") {
        stats.totalPaid += invoice.total
        stats.paidCount += 1
      } else if (invoice.status === "overdue") {
        stats.totalOverdue += invoice.total
        stats.overdueCount += 1
      } else if (invoice.status === "sent" || invoice.status === "draft") {
        stats.totalPending += invoice.total
      }
    })

    stats.paidPercentage = stats.totalInvoiced > 0 ? Math.round((stats.totalPaid / stats.totalInvoiced) * 100) : 0

    return stats
  }, [invoices])

  const handleAddItem = () => setFormState({ ...formState, items: [...formState.items, { description: "", quantity: 1, rate: 0 }] })
  const handleRemoveItem = (index: number) => setFormState({ ...formState, items: formState.items.filter((_, i) => i !== index) })
  const handleUpdateItem = (index: number, field: string, value: any) => {
    const newItems = [...formState.items]
    let processedValue = value
    if (field !== "description") {
      processedValue = value === "" ? 0 : (isNaN(Number(value)) ? 0 : Number(value))
    }
    newItems[index] = { ...newItems[index], [field]: processedValue }
    setFormState({ ...formState, items: newItems })
  }

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formState.clientId || !formState.projectId) {
      toast({ title: "Error", description: "Please select client and project", variant: "destructive" })
      return
    }
    if (formState.items.some((item) => !item.description || item.rate <= 0)) {
      toast({ title: "Error", description: "Please fill all item details", variant: "destructive" })
      return
    }

    startTransition(async () => {
      try {
        const formData = new FormData()
        formData.set("clientId", formState.clientId)
        formData.set("projectId", formState.projectId)
        formData.set("invoiceNumber", formState.invoiceNumber)
        formData.set("issueDate", formState.issueDate)
        formData.set("dueDate", formState.dueDate)
        formData.set("paymentMethod", formState.paymentMethod)
        formData.set("upi", formState.upi)
        formData.set("notes", formState.notes)
        formData.set("subtotal", subtotal.toString())
        formData.set("tax", tax.toString())
        formData.set("total", total.toString())
        formState.items.forEach((item) => formData.append("items", JSON.stringify(item)))

        const result = await createInvoice(formData)
        if (result?.success) {
          await mutate()
          setAddInvoiceOpen(false)
          setFormState({
            clientId: "",
            projectId: "",
            invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
            issueDate: new Date().toISOString().split("T")[0],
            dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
            paymentMethod: "Bank Transfer",
            upi: "",
            notes: "",
            items: [{ description: "", quantity: 1, rate: 0 }],
          })
          toast({ title: "Success", description: "Invoice created successfully" })
        } else {
          toast({ title: "Error", description: result?.error || "Failed to create invoice", variant: "destructive" })
        }
      } catch (error) {
        console.error("Invoice creation error:", error)
        toast({ title: "Error", description: error instanceof Error ? error.message : "Failed to create invoice", variant: "destructive" })
      }
    })
  }

  const generatePDF = (invoice: any) => {
    const htmlContent = `
      <html><head><style>
        body { font-family: Arial; margin: 20px; color: #333; }
        .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 20px; }
        .header h1 { margin: 0 0 5px 0; font-size: 28px; }
        .header-meta { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 15px; text-align: left; }
        .meta-item { font-size: 13px; }
        .meta-item strong { display: block; margin-bottom: 5px; }
        table { width: 100%; border-collapse: collapse; margin: 30px 0; }
        th { background: #f5f5f5; padding: 12px; text-align: left; border-bottom: 2px solid #ddd; font-weight: bold; }
        td { padding: 10px; border-bottom: 1px solid #ddd; }
        .text-right { text-align: right; }
        .totals { width: 350px; margin-left: auto; margin-top: 30px; }
        .totals-row { display: flex; justify-content: space-between; padding: 8px 0; font-size: 14px; }
        .totals-row.total { font-weight: bold; font-size: 16px; border-top: 2px solid #333; padding-top: 12px; }
        .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd; font-size: 12px; color: #666; }
      </style></head><body>
        <div class="header">
          <h1>INVOICE</h1>
          <p style="margin: 5px 0; color: #666;">${invoice.invoiceNumber}</p>
          <div class="header-meta">
            <div>
              <div class="meta-item"><strong>Bill To:</strong>${getClientName(invoice.clientId)}</div>
              <div class="meta-item"><strong>Invoice Date:</strong>${new Date(invoice.issueDate).toLocaleDateString()}</div>
            </div>
            <div>
              <div class="meta-item"><strong>Project:</strong>${getProjectName(invoice.projectId)}</div>
              <div class="meta-item"><strong>Due Date:</strong>${new Date(invoice.dueDate).toLocaleDateString()}</div>
            </div>
          </div>
        </div>
        
        <table>
          <thead><tr><th>Description</th><th class="text-right">Qty</th><th class="text-right">Rate</th><th class="text-right">Amount</th></tr></thead>
          <tbody>
            ${invoice.items.map((item: any) => `<tr><td>${item.description}</td><td class="text-right">${item.quantity}</td><td class="text-right">₹${(item.rate || 0).toFixed(2)}</td><td class="text-right">₹${((item.quantity || 0) * (item.rate || 0)).toFixed(2)}</td></tr>`).join('')}
          </tbody>
        </table>
        
        <div class="totals">
          <div class="totals-row"><span>Subtotal:</span><span>₹${(invoice.subtotal || 0).toFixed(2)}</span></div>
          <div class="totals-row"><span>Tax (18%):</span><span>₹${(invoice.tax || 0).toFixed(2)}</span></div>
          <div class="totals-row total"><span>Total:</span><span>₹${(invoice.total || 0).toFixed(2)}</span></div>
        </div>
        
        ${invoice.notes ? `<div class="footer"><strong>Notes:</strong><p>${invoice.notes}</p></div>` : ''}
      </body></html>
    `
    const printWindow = window.open('', '', 'width=900,height=700')
    if (printWindow) {
      printWindow.document.write(htmlContent)
      printWindow.document.close()
      setTimeout(() => { printWindow.print() }, 500)
    }
  }

  const handleEdit = (invoice: any) => {
    setEditingInvoice(invoice)
    setEditModalOpen(true)
  }

  const handleSaveEdit = async (updatedData: Partial<any>) => {
    if (!editingInvoice) return
    startTransition(async () => {
      try {
        const formData = new FormData()
        formData.set("clientId", updatedData.clientId)
        formData.set("projectId", updatedData.projectId)
        formData.set("invoiceNumber", updatedData.invoiceNumber)
        formData.set("issueDate", updatedData.issueDate)
        formData.set("dueDate", updatedData.dueDate)
        formData.set("paymentMethod", updatedData.paymentMethod)
        formData.set("upi", updatedData.upi || "")
        formData.set("notes", updatedData.notes)
        formData.set("subtotal", updatedData.subtotal.toString())
        formData.set("tax", updatedData.tax.toString())
        formData.set("total", updatedData.total.toString())
        updatedData.items.forEach((item: { description: string; quantity: number; rate: number }) => formData.append("items", JSON.stringify(item)))

        const result = await updateInvoice(editingInvoice.$id, formData)
        if (result?.success) {
          await mutate()
          setEditModalOpen(false)
          setEditingInvoice(null)
          toast({ title: "Success", description: "Invoice updated successfully" })
        } else {
          toast({ title: "Error", description: result?.error || "Failed to update invoice", variant: "destructive" })
        }
      } catch (error) {
        console.error("Invoice update error:", error)
        toast({ title: "Error", description: error instanceof Error ? error.message : "Failed to update invoice", variant: "destructive" })
      }
    })
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "paid":
        return "bg-green-100 text-green-800"
      case "sent":
        return "bg-blue-100 text-blue-800"
      case "overdue":
        return "bg-red-100 text-red-800"
      default:
        return "bg-yellow-100 text-yellow-800"
    }
  }

  const stats = {
    total: invoices.length,
    paid: invoices.filter((i) => i.status === "paid").reduce((sum, i) => sum + i.total, 0),
    pending: invoices.filter((i) => i.status === "sent" || i.status === "draft").reduce((sum, i) => sum + i.total, 0),
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between px-6 pt-6">
          <div>
            <h1 className="text-3xl font-bold">Invoices</h1>
            <p className="text-muted-foreground mt-1">Create and manage invoices for clients</p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-4 px-6">
          {[...Array(4)].map((_, i) => (
            <Card key={i}><CardContent className="p-6"><div className="h-10 bg-muted rounded animate-pulse"></div></CardContent></Card>
          ))}
        </div>
        <Card className="mx-6"><CardContent className="p-6"><TableSkeleton rows={5} /></CardContent></Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between px-6 pt-6">
        <div>
          <h1 className="text-3xl font-bold">Invoices</h1>
          <p className="text-muted-foreground mt-1">Create and manage invoices for clients</p>
        </div>
        <Dialog open={addInvoiceOpen} onOpenChange={setAddInvoiceOpen}>
          <DialogTrigger asChild>
            <Button className="bg-indigo-600 hover:bg-indigo-700"><Plus className="h-4 w-4 mr-2" />New Invoice</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create New Invoice</DialogTitle>
              <DialogDescription>Add invoice details and line items</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateInvoice} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Client *</Label>
                  <Select value={formState.clientId} onValueChange={(v) => setFormState({ ...formState, clientId: v })} disabled={clientsLoading}>
                    <SelectTrigger disabled={clientsLoading}><SelectValue placeholder={clientsLoading ? "Loading clients..." : "Select client"} /></SelectTrigger>
                    <SelectContent>
                      {clients.length === 0 ? (
                        <div className="p-2 text-sm text-muted-foreground">No clients available</div>
                      ) : (
                        clients.map((c) => (<SelectItem key={c.$id} value={c.$id}>{c.name}</SelectItem>))
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Project *</Label>
                  <Select value={formState.projectId} onValueChange={(v) => setFormState({ ...formState, projectId: v })} disabled={projectsLoading}>
                    <SelectTrigger disabled={projectsLoading}><SelectValue placeholder={projectsLoading ? "Loading projects..." : "Select project"} /></SelectTrigger>
                    <SelectContent>
                      {projects.length === 0 ? (
                        <div className="p-2 text-sm text-muted-foreground">No projects available</div>
                      ) : (
                        projects.map((p) => (<SelectItem key={p.$id} value={p.$id}>{p.name}</SelectItem>))
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Invoice Number</Label>
                  <Input value={formState.invoiceNumber} onChange={(e) => setFormState({ ...formState, invoiceNumber: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Issue Date</Label>
                  <Input type="date" value={formState.issueDate} onChange={(e) => setFormState({ ...formState, issueDate: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Due Date</Label>
                  <Input type="date" value={formState.dueDate} onChange={(e) => setFormState({ ...formState, dueDate: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Payment Method</Label>
                  <Select value={formState.paymentMethod} onValueChange={(v) => setFormState({ ...formState, paymentMethod: v })}>
                    <SelectTrigger><SelectValue placeholder="Select payment method" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                      <SelectItem value="UPI">UPI</SelectItem>
                      <SelectItem value="Credit Card">Credit Card</SelectItem>
                      <SelectItem value="Cash">Cash</SelectItem>
                      <SelectItem value="Check">Check</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {formState.paymentMethod === "UPI" && (
                <div className="space-y-2 border-t pt-4">
                  <Label className="text-sm font-medium">UPI ID (Optional Override)</Label>
                  <Input placeholder="username@bankcode (e.g., user@okhdfcbank)" value={formState.upi} onChange={(e) => setFormState({ ...formState, upi: e.target.value })} />
                  <p className="text-xs text-muted-foreground">Leave empty to use company default UPI ID</p>
                </div>
              )}

              <div className="space-y-3 border-t pt-4">
                <div className="flex items-center justify-between">
                  <Label className="font-semibold">Line Items</Label>
                  <Button type="button" variant="outline" size="sm" onClick={handleAddItem}>Add Item</Button>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {formState.items.map((item, i) => (
                    <div key={i} className="flex gap-2 items-end">
                      <Input placeholder="Description" value={item.description || ""} onChange={(e) => handleUpdateItem(i, "description", e.target.value)} className="flex-1" />
                      <Input type="number" placeholder="Qty" value={Number(item.quantity) || ""} onChange={(e) => handleUpdateItem(i, "quantity", e.target.value)} className="w-20" />
                      <Input type="number" placeholder="Rate" value={Number(item.rate) || ""} onChange={(e) => handleUpdateItem(i, "rate", e.target.value)} className="w-24" />
                      {formState.items.length > 1 && (<Button type="button" variant="ghost" size="sm" onClick={() => handleRemoveItem(i)}><Trash2 className="h-4 w-4" /></Button>)}
                    </div>
                  ))}
                </div>
              </div>

              <div className="text-right space-y-1 text-sm border-t pt-4">
                <div>Subtotal: <span className="font-semibold">₹{subtotal.toFixed(2)}</span></div>
                <div>Tax (18%): <span className="font-semibold">₹{tax.toFixed(2)}</span></div>
                <div className="text-lg font-bold text-indigo-600">Total: ₹{total.toFixed(2)}</div>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium">Notes</Label>
                <Input placeholder="Add notes..." value={formState.notes} onChange={(e) => setFormState({ ...formState, notes: e.target.value })} />
              </div>

              <DialogFooter>
                <Button type="submit" disabled={isPending} className="bg-indigo-600 hover:bg-indigo-700">{isPending ? "Creating..." : "Create Invoice"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Billing Dashboard */}
      <div className="grid gap-4 md:grid-cols-4 px-6">
        <Card className="border-l-4 border-l-indigo-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              Total Invoiced
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₹{(billingStats.totalInvoiced / 100000).toFixed(1)}L</div>
            <p className="text-xs text-muted-foreground mt-1">{billingStats.invoiceCount} invoices</p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-green-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              Amount Paid
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">₹{(billingStats.totalPaid / 100000).toFixed(1)}L</div>
            <div className="mt-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-muted-foreground">{billingStats.paidPercentage}% collected</span>
                <span className="text-xs font-medium">{billingStats.paidCount} paid</span>
              </div>
              <Progress value={billingStats.paidPercentage} className="h-2" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-yellow-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Pending Payment
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">₹{(billingStats.totalPending / 100000).toFixed(1)}L</div>
            <p className="text-xs text-muted-foreground mt-1">Awaiting payment</p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-red-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              Overdue Invoices
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">₹{(billingStats.totalOverdue / 100000).toFixed(1)}L</div>
            <p className="text-xs text-muted-foreground mt-1">{billingStats.overdueCount} invoices</p>
          </CardContent>
        </Card>
      </div>

      {/* Project Filter */}
      <div className="flex items-center gap-2 px-6">
        <Filter className="h-4 w-4 text-muted-foreground" />
        <Select value={selectedProject} onValueChange={setSelectedProject}>
          <SelectTrigger className="w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Projects</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p.$id} value={p.$id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <Card className="mx-6 mb-6">
        <CardContent className="p-0">
          {filteredInvoices.length === 0 ? (
            <div className="text-center py-16">
              <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground/30" />
              <h3 className="text-lg font-semibold mb-1">No invoices</h3>
              <p className="text-muted-foreground text-sm">Create your first invoice to get started</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="font-semibold">Invoice</TableHead>
                    <TableHead className="font-semibold">Client</TableHead>
                    <TableHead className="font-semibold">Project</TableHead>
                    <TableHead className="font-semibold">Amount</TableHead>
                    <TableHead className="font-semibold">Date</TableHead>
                    <TableHead className="font-semibold">Due</TableHead>
                    <TableHead className="font-semibold">Status</TableHead>
                    <TableHead className="text-right font-semibold">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredInvoices.map((invoice) => (
                    <TableRow key={invoice.$id} className="hover:bg-muted/30">
                      <TableCell className="font-medium text-indigo-600">{invoice.invoiceNumber}</TableCell>
                      <TableCell className="text-sm">{getClientName(invoice.clientId)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{getProjectName(invoice.projectId)}</TableCell>
                      <TableCell className="font-semibold">₹{invoice.total.toLocaleString('en-IN')}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{new Date(invoice.issueDate).toLocaleDateString('en-IN')}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{new Date(invoice.dueDate).toLocaleDateString('en-IN')}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={getStatusColor(invoice.status)}>
                          {invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => { setViewingInvoice(invoice); setViewModalOpen(true) }}><Eye className="mr-2 h-4 w-4" />View Invoice</DropdownMenuItem>
                            {invoice.status !== "sent" && (<DropdownMenuItem onClick={() => { startTransition(async () => { await updateInvoiceStatus(invoice.$id, "sent"); await mutate() }) }}><Send className="mr-2 h-4 w-4" />Mark as Sent</DropdownMenuItem>)}
                            {invoice.status !== "paid" && (<DropdownMenuItem onClick={() => { startTransition(async () => { await updateInvoiceStatus(invoice.$id, "paid"); await mutate() }) }}><DollarSign className="mr-2 h-4 w-4" />Mark as Paid</DropdownMenuItem>)}
                            <DropdownMenuItem onClick={() => handleEdit(invoice)}><FileText className="mr-2 h-4 w-4" />Edit</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-destructive" onClick={() => { startTransition(async () => { await deleteInvoice(invoice.$id); await mutate() }) }}><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* View Invoice Modal */}
      <Dialog open={viewModalOpen} onOpenChange={setViewModalOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>View Invoice</DialogTitle>
          </DialogHeader>
          {viewingInvoice && (
            <div className="space-y-4">
              <InvoicePDF
                invoice={{
                  ...viewingInvoice,
                  clientName: getClientName(viewingInvoice.clientId),
                  projectName: getProjectName(viewingInvoice.projectId),
                }}
                default Upi="gauravramyadav@oksbi"
              />
              <div className="flex gap-2 justify-end pt-4">
                <Button variant="outline" onClick={() => setViewModalOpen(false)}>Close</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Modal */}
      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent className="sm:max-w-[900px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Invoice</DialogTitle>
          </DialogHeader>
          {editingInvoice && (
            <InvoiceEditor
              invoice={editingInvoice}
              clients={clients}
              projects={projects}
              onSave={handleSaveEdit}
              onCancel={() => { setEditModalOpen(false); setEditingInvoice(null) }}
              isLoading={isPending}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
