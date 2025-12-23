"use client"

import { useState, useTransition, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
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
import { useQuotes, useClients } from "@/hooks/use-data"
import { createQuote, updateQuoteStatus, deleteQuote } from "@/lib/appwrite/data-actions"
import { generateQuotePDF } from "@/lib/pdf-generator"
import { QuotePreviewEditor } from "@/components/quotes/quote-preview-editor"
import type { QuoteService } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import { ReceiptUpload } from "@/components/receipts/receipt-upload"
import {
  Plus,
  MoreHorizontal,
  FileText,
  Calendar,
  DollarSign,
  User,
  AlertTriangle,
  Download,
  Upload,
  Trash2,
  Loader2,
} from "lucide-react"

type QuoteStatus = "signed" | "pending" | "expired"

const DEFAULT_SERVICE_RATES = {
  "Web Dev": 5000,
  "App Dev": 10000,
  "Mobile Dev": 8000,
  "UI/UX Design": 4000,
  "Content Production": 3500,
  "Social Media Management": 3000,
  SEO: 4500,
  "Email Marketing": 2500,
  Analytics: 3000,
  "Brand Strategy": 5000,
}

interface ServiceItem {
  name: string
  price: number
  selected: boolean
}

const statusColumns: { id: QuoteStatus; title: string; color: string }[] = [
  { id: "signed", title: "Signed", color: "bg-green-500" },
  { id: "pending", title: "Pending", color: "bg-yellow-500" },
  { id: "expired", title: "Expired", color: "bg-destructive" },
]

export function QuotesPage() {
  const { quotes, isLoading, mutate } = useQuotes()
  const { clients } = useClients()
  const { toast } = useToast()

  useEffect(() => {
    console.log("Quotes loaded:", quotes, "isLoading:", isLoading)
  }, [quotes, isLoading])

  const [builderOpen, setBuilderOpen] = useState(false)
  const [previewQuoteId, setPreviewQuoteId] = useState<string | null>(null)
  const [previewEditorOpen, setPreviewEditorOpen] = useState(false)
  const [selectedClientId, setSelectedClientId] = useState<string>("")
  const [quoteReceiptFile, setQuoteReceiptFile] = useState<File | null>(null)
  const [services, setServices] = useState<ServiceItem[]>(
    Object.entries(DEFAULT_SERVICE_RATES).map(([name, price]) => ({
      name,
      price,
      selected: false,
    }))
  )
  const [customLines, setCustomLines] = useState<{ description: string; price: number }[]>([])
  const [isPending, startTransition] = useTransition()

  const calculateTotal = () => {
    const servicesTotal = services.filter((s) => s.selected).reduce((acc, s) => acc + s.price, 0)
    const customTotal = customLines.reduce((acc, l) => acc + l.price, 0)
    return servicesTotal + customTotal
  }

  const toggleService = (serviceName: string) => {
    setServices((prev) => prev.map((s) => (s.name === serviceName ? { ...s, selected: !s.selected } : s)))
  }

  const updateServicePrice = (serviceName: string, newPrice: number) => {
    setServices((prev) => prev.map((s) => (s.name === serviceName ? { ...s, price: newPrice } : s)))
  }

  const addCustomLine = () => {
    setCustomLines([...customLines, { description: "", price: 0 }])
  }

  const removeCustomLine = (index: number) => {
    setCustomLines(customLines.filter((_, i) => i !== index))
  }

  const updateCustomLine = (index: number, field: "description" | "price", value: string | number) => {
    setCustomLines(customLines.map((line, i) => (i === index ? { ...line, [field]: value } : line)))
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
      amount,
    )
  }

  const getDaysUntilExpiry = (expiresAt: string) => {
    const diff = Math.ceil((new Date(expiresAt).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
    return diff
  }

  const isExpiringSoon = (expiresAt: string) => {
    const days = getDaysUntilExpiry(expiresAt)
    return days > 0 && days <= 7
  }

  const getClientName = (clientId: string) => {
    return clients.find((c) => c.$id === clientId)?.name || "Unknown Client"
  }

  const handleCreateQuote = async () => {
    const selectedServices: QuoteService[] = services
      .filter((s) => s.selected)
      .map((s) => ({ name: s.name, price: s.price }))

    customLines.forEach((line) => {
      if (line.description && line.price > 0) {
        selectedServices.push({ name: line.description, price: line.price })
      }
    })

    const formData = new FormData()
    formData.set("clientId", selectedClientId)
    formData.set("services", JSON.stringify(selectedServices))

    startTransition(async () => {
      try {
        const result = await createQuote(formData)
        
        // Upload receipt if provided
        if (quoteReceiptFile && result?.quoteId) {
          try {
            const { uploadReceipt } = await import("@/lib/appwrite/storage-actions")
            const { createReceipt, linkReceiptToQuote } = await import("@/lib/appwrite/data-actions")
            
            const receiptFormData = new FormData()
            receiptFormData.append("file", quoteReceiptFile)
            const fileId = await uploadReceipt(receiptFormData)
            
            if (fileId) {
              const receipt = await createReceipt(
                fileId,
                quoteReceiptFile.name,
                quoteReceiptFile.size,
                quoteReceiptFile.type,
                "quote",
                result.quoteId
              )
              await linkReceiptToQuote(receipt.$id, result.quoteId)
            }
          } catch (err) {
            console.error("Error uploading receipt:", err)
          }
        }
        
        await mutate()
        setBuilderOpen(false)
        setSelectedClientId("")
        setServices(services.map((s) => ({ ...s, selected: false })))
        setCustomLines([])
        setQuoteReceiptFile(null)
        toast({
          title: "Success",
          description: quoteReceiptFile ? "Quote and receipt created successfully" : "Quote created successfully",
        })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to create quote",
          variant: "destructive",
        })
      }
    })
  }

  const handleStatusChange = async (quoteId: string, status: string) => {
    startTransition(async () => {
      try {
        await updateQuoteStatus(quoteId, status)
        await mutate()
        toast({
          title: "Success",
          description: `Quote marked as ${status}`,
        })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to update quote status",
          variant: "destructive",
        })
      }
    })
  }

  const handleDeleteQuote = async (quoteId: string) => {
    startTransition(async () => {
      try {
        await deleteQuote(quoteId)
        await mutate()
        toast({
          title: "Success",
          description: "Quote deleted successfully",
        })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to delete quote",
          variant: "destructive",
        })
      }
    })
  }

  const handleDownloadPDF = async (quoteId: string) => {
    try {
      const quote = quotes.find((q) => q.$id === quoteId)
      if (!quote) {
        toast({
          title: "Error",
          description: "Quote not found",
          variant: "destructive",
        })
        return
      }

      const client = clients.find((c) => c.$id === quote.clientId)

      await generateQuotePDF(quote as any, client)

      toast({
        title: "Success",
        description: "Quote PDF downloaded successfully",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to generate PDF",
        variant: "destructive",
      })
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Quotes</h1>
            <p className="text-muted-foreground">Create and manage client proposals</p>
          </div>
        </div>
        <KanbanSkeleton />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Quotes</h1>
          <p className="text-muted-foreground">Create and manage client proposals</p>
        </div>
        <Dialog open={builderOpen} onOpenChange={setBuilderOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground">
              <Plus className="h-4 w-4 mr-2" />
              Create Quote
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Quote Builder</DialogTitle>
              <DialogDescription>Create a new quote for your client</DialogDescription>
            </DialogHeader>

            <div className="grid gap-6 py-4">
              {/* Client Selection */}
              <div className="grid gap-2">
                <Label>Client</Label>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="w-full justify-start bg-transparent">
                      {selectedClientId ? getClientName(selectedClientId) : "Select client"}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-full">
                    {clients.map((client) => (
                      <DropdownMenuItem key={client.$id} onClick={() => setSelectedClientId(client.$id)}>
                        {client.name}
                      </DropdownMenuItem>
                    ))}
                    {clients.length === 0 && <DropdownMenuItem disabled>No clients yet</DropdownMenuItem>}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* Services Checklist */}
              <div className="grid gap-3">
                <Label>Services</Label>
                {services.map((service) => (
                  <div
                    key={service.name}
                    className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${
                      service.selected ? "bg-primary/5 border-primary/30" : "border-border"
                    }`}
                  >
                    <label className="flex items-center gap-3 cursor-pointer flex-1">
                      <Checkbox checked={service.selected} onCheckedChange={() => toggleService(service.name)} />
                      <span className="font-medium">{service.name}</span>
                    </label>
                    <Input
                      type="number"
                      value={service.price}
                      onChange={(e) => updateServicePrice(service.name, Number(e.target.value))}
                      className="w-24 h-8 text-right text-sm"
                      placeholder="Price"
                    />
                  </div>
                ))}
              </div>

              {/* Custom Lines */}
              <div className="grid gap-3">
                <div className="flex items-center justify-between">
                  <Label>Custom Line Items</Label>
                  <Button variant="ghost" size="sm" onClick={addCustomLine}>
                    <Plus className="h-4 w-4 mr-1" />
                    Add Line
                  </Button>
                </div>
                {customLines.map((line, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <Input
                      placeholder="Description"
                      value={line.description}
                      onChange={(e) => updateCustomLine(index, "description", e.target.value)}
                      className="flex-1"
                    />
                    <Input
                      type="number"
                      placeholder="Price"
                      value={line.price || ""}
                      onChange={(e) => updateCustomLine(index, "price", Number(e.target.value))}
                      className="w-28"
                    />
                    <Button variant="ghost" size="icon" onClick={() => removeCustomLine(index)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>

              {/* Total */}
              <div className="flex items-center justify-between p-4 rounded-lg bg-primary/10 border border-primary/20">
                <span className="font-semibold text-lg">Total</span>
                <span className="font-bold text-2xl text-primary">{formatCurrency(calculateTotal())}</span>
              </div>

              {/* Receipt Upload (Optional) */}
              <div className="grid gap-2">
                <Label>Receipt / Supporting Document (Optional)</Label>
                <div className="border-2 border-dashed border-border rounded-lg p-6 text-center cursor-pointer hover:border-primary/50 transition-colors relative overflow-hidden">
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.gif"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) {
                        setQuoteReceiptFile(file)
                      }
                    }}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                  {quoteReceiptFile ? (
                    <>
                      <p className="text-sm font-medium text-green-600">✓ {quoteReceiptFile.name}</p>
                      <p className="text-xs text-muted-foreground">{(quoteReceiptFile.size / 1024).toFixed(2)} KB</p>
                    </>
                  ) : (
                    <>
                      <Upload className="h-6 w-6 mx-auto mb-2 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">Click or drag to upload receipt</p>
                    </>
                  )}
                </div>
              </div>

              {/* E-Sign Upload */}
              <div className="grid gap-2">
                <Label>E-Signature (Optional)</Label>
                <div className="border-2 border-dashed border-border rounded-lg p-6 text-center">
                  <Upload className="h-6 w-6 mx-auto mb-2 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">Upload signed document</p>
                </div>
              </div>
            </div>

            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button variant="outline" className="gap-2 bg-transparent">
                <Download className="h-4 w-4" />
                Generate PDF
              </Button>
              <Button
                className="bg-primary hover:bg-primary/90"
                onClick={handleCreateQuote}
                disabled={isPending || !selectedClientId || calculateTotal() === 0}
              >
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Create Quote"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {quotes.length === 0 ? (
        <Card className="p-12 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <FileText className="h-6 w-6 text-primary" />
          </div>
          <h3 className="text-lg font-semibold mb-2">No quotes yet</h3>
          <p className="text-muted-foreground mb-4">Create your first quote to start managing proposals.</p>
          <Button onClick={() => setBuilderOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Create Your First Quote
          </Button>
        </Card>
      ) : (
        <>
          {/* Quotes Kanban */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 min-h-[500px]">
            {statusColumns.map((column) => {
              const columnQuotes = quotes.filter((q) => q.status === column.id)

              return (
                <div key={column.id} className="flex flex-col bg-secondary/30 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className={`h-2 w-2 rounded-full ${column.color}`} />
                      <h3 className="font-semibold text-foreground">{column.title}</h3>
                      <Badge variant="secondary" className="text-xs">
                        {columnQuotes.length}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex-1 space-y-3 overflow-auto">
                    {columnQuotes.map((quote) => {
                      const daysLeft = getDaysUntilExpiry(quote.expiresAt)
                      const expiringSoon = isExpiringSoon(quote.expiresAt)
                      const parsedServices: QuoteService[] = quote.services

                      return (
                        <Card
                          key={quote.$id}
                          className={`${expiringSoon && quote.status === "pending" ? "border-yellow-500/50" : ""}`}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <FileText className="h-4 w-4 text-primary" />
                                <span className="font-medium text-foreground text-sm">
                                  {getClientName(quote.clientId)}
                                </span>
                              </div>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-6 w-6">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => setPreviewQuoteId(quote.$id)}>
                                    View Details
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => handleDownloadPDF(quote.$id)}>
                                    Download PDF
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  {quote.status === "pending" && (
                                    <>
                                      <DropdownMenuItem onClick={() => handleStatusChange(quote.$id, "signed")}>
                                        Mark as Signed
                                      </DropdownMenuItem>
                                      <DropdownMenuSeparator />
                                    </>
                                  )}
                                  {quote.status === "signed" && (
                                    <>
                                      <DropdownMenuItem onClick={() => handleStatusChange(quote.$id, "pending")}>
                                        Mark as Pending
                                      </DropdownMenuItem>
                                      <DropdownMenuSeparator />
                                    </>
                                  )}
                                  <DropdownMenuItem
                                    className="text-destructive"
                                    onClick={() => handleDeleteQuote(quote.$id)}
                                  >
                                    Delete Quote
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>

                            <div className="flex flex-wrap gap-1 mb-3">
                              {parsedServices.map((service: QuoteService) => (
                                <Badge key={service.name} variant="secondary" className="text-[10px] px-1.5 py-0">
                                  {service.name}
                                </Badge>
                              ))}
                            </div>

                            <div className="flex items-center justify-between mb-3">
                              <div className="flex items-center gap-1 text-lg font-bold text-primary">
                                <DollarSign className="h-4 w-4" />
                                {(quote.total / 1000).toFixed(0)}k
                              </div>
                              {quote.status === "pending" && (
                                <div
                                  className={`flex items-center gap-1 text-xs ${daysLeft <= 7 ? "text-yellow-500" : "text-muted-foreground"}`}
                                >
                                  {daysLeft <= 7 && <AlertTriangle className="h-3 w-3" />}
                                  {daysLeft > 0 ? `${daysLeft}d left` : "Expired"}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-3 text-xs text-muted-foreground">
                              <div className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                <span>{new Date(quote.$createdAt).toLocaleDateString()}</span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between mt-3 pt-2 border-t border-border/50">
                              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                <User className="h-3 w-3" />
                                <span>Created by {quote.createdBy}</span>
                              </div>
                            </div>

                            {/* Quick Action Buttons */}
                            <div className="grid grid-cols-3 gap-2 mt-3 pt-2 border-t border-border/50">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                onClick={() => {
                                  setPreviewQuoteId(quote.$id)
                                  setPreviewEditorOpen(true)
                                }}
                                disabled={isPending}
                                title="Edit & Preview PDF"
                              >
                                Edit
                              </Button>
                              {quote.status === "pending" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs"
                                  onClick={() => handleStatusChange(quote.$id, "signed")}
                                  disabled={isPending}
                                >
                                  Sign
                                </Button>
                              )}
                              {quote.status === "signed" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs"
                                  onClick={() => handleStatusChange(quote.$id, "pending")}
                                  disabled={isPending}
                                >
                                  Revert
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs text-destructive hover:text-destructive"
                                onClick={() => handleDeleteQuote(quote.$id)}
                                disabled={isPending}
                              >
                                Delete
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      )
                    })}

                    {columnQuotes.length === 0 && (
                      <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                        <FileText className="h-8 w-8 mb-2 opacity-50" />
                        <p className="text-sm">No quotes</p>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* 7-day renewal alerts */}
          {quotes.filter((q) => q.status === "pending" && isExpiringSoon(q.expiresAt)).length > 0 && (
            <Card className="border-yellow-500/50 bg-yellow-500/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2 text-yellow-500">
                  <AlertTriangle className="h-4 w-4" />
                  Expiring Soon
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  {quotes.filter((q) => q.status === "pending" && isExpiringSoon(q.expiresAt)).length} quote(s) will
                  expire within 7 days. Consider sending reminders to clients.
                </p>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Quote Preview Editor */}
      {previewQuoteId && (
        <QuotePreviewEditor
          quote={quotes.find((q) => q.$id === previewQuoteId)!}
          client={clients.find((c) => c.$id === quotes.find((q) => q.$id === previewQuoteId)?.clientId)}
          open={previewEditorOpen}
          onOpenChange={setPreviewEditorOpen}
          onReceiptUploaded={() => {
            // Refresh quotes data if needed
            mutate()
          }}
        />
      )}
    </div>
  )
}
