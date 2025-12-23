"use client"

import { useState, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { generateQuotePDF } from "@/lib/pdf-generator"
import { Download, X, RotateCcw, Loader2, AlertCircle } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { ReceiptUpload } from "@/components/receipts/receipt-upload"
import type { Quote, Client, QuoteService } from "@/lib/appwrite/types"

interface QuotePreviewEditorProps {
  quote: Quote
  client: Client | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
  onReceiptUploaded?: () => void
}

export function QuotePreviewEditor({ quote, client, open, onOpenChange, onReceiptUploaded }: QuotePreviewEditorProps) {
  const { toast } = useToast()
  const services = (quote.services as QuoteService[]) || []
  const initialServices = services
  const initialClientName = client?.name || "Client Name"
  const initialClientEmail = client?.email || ""
  const initialClientPhone = client?.phone || ""
  
  const [editedServices, setEditedServices] = useState<QuoteService[]>(services)
  const [editedClientName, setEditedClientName] = useState(initialClientName)
  const [editedClientEmail, setEditedClientEmail] = useState(initialClientEmail)
  const [editedClientPhone, setEditedClientPhone] = useState(initialClientPhone)
  const [agencyName, setAgencyName] = useState("Zocav Agency")
  const [agencyEmail, setAgencyEmail] = useState("contact@zocav.com")
  const [isDownloading, setIsDownloading] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)

  const calculateTotal = useCallback(() => {
    return editedServices.reduce((acc, service) => acc + service.price, 0)
  }, [editedServices])

  const hasUnsavedChanges = useCallback(() => {
    return (
      JSON.stringify(editedServices) !== JSON.stringify(initialServices) ||
      editedClientName !== initialClientName ||
      editedClientEmail !== initialClientEmail ||
      editedClientPhone !== initialClientPhone
    )
  }, [editedServices, initialServices, editedClientName, initialClientName, editedClientEmail, initialClientEmail, editedClientPhone, initialClientPhone])

  const handleServiceNameChange = (index: number, newName: string) => {
    const updated = [...editedServices]
    updated[index] = { ...updated[index], name: newName || "Untitled Service" }
    setEditedServices(updated)
    setHasChanges(true)
  }

  const handleServicePriceChange = (index: number, newPrice: number) => {
    const updated = [...editedServices]
    updated[index] = { ...updated[index], price: Math.max(0, newPrice) }
    setEditedServices(updated)
    setHasChanges(true)
  }

  const handleRemoveService = (index: number) => {
    if (editedServices.length === 1) {
      toast({
        title: "Cannot Remove",
        description: "Quote must have at least one service",
        variant: "destructive",
      })
      return
    }
    setEditedServices(editedServices.filter((_, i) => i !== index))
    setHasChanges(true)
  }

  const handleAddService = () => {
    setEditedServices([...editedServices, { name: "New Service", price: 0 }])
    setHasChanges(true)
  }

  const handleReset = () => {
    setEditedServices(initialServices)
    setEditedClientName(initialClientName)
    setEditedClientEmail(initialClientEmail)
    setEditedClientPhone(initialClientPhone)
    setHasChanges(false)
    toast({
      title: "Reset",
      description: "All changes have been discarded",
    })
  }

  const handleDownload = async () => {
    try {
      if (!editedClientName.trim()) {
        toast({
          title: "Validation Error",
          description: "Client name is required",
          variant: "destructive",
        })
        return
      }

      if (editedServices.length === 0) {
        toast({
          title: "Validation Error",
          description: "At least one service is required",
          variant: "destructive",
        })
        return
      }

      setIsDownloading(true)

      const editedQuote = {
        ...quote,
        services: editedServices,
      }

      const editedClientData: Client = {
        ...client,
        name: editedClientName.trim(),
        email: editedClientEmail.trim(),
        phone: editedClientPhone.trim(),
      } as Client

      await generateQuotePDF(editedQuote as any, editedClientData, {
        name: agencyName,
        email: agencyEmail,
      })
      
      toast({
        title: "Success",
        description: "Quote PDF generated and downloaded successfully",
      })
      onOpenChange(false)
    } catch (error) {
      console.error("Error downloading PDF:", error)
      toast({
        title: "Error",
        description: "Failed to generate PDF. Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsDownloading(false)
    }
  }

  return (
    <>
      {open && (
        <div 
          className="fixed inset-0 z-40 bg-black/50"
          onClick={() => {
            if (hasUnsavedChanges()) {
              if (confirm("You have unsaved changes. Are you sure you want to close?")) {
                onOpenChange(false)
              }
            } else {
              onOpenChange(false)
            }
          }}
        />
      )}
      
      {open && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              if (hasUnsavedChanges()) {
                if (confirm("You have unsaved changes. Are you sure you want to close?")) {
                  onOpenChange(false)
                }
              } else {
                onOpenChange(false)
              }
            }
          }}
        >
          <div 
            className="w-full max-w-7xl max-h-[90vh] bg-background rounded-lg border shadow-2xl flex flex-col overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b bg-background flex-shrink-0">
              <div>
                <h2 className="text-2xl font-bold">Quote Preview & Editor</h2>
                {hasUnsavedChanges() && <p className="text-amber-600 font-medium text-sm">● Unsaved changes</p>}
              </div>
              <button
                onClick={() => {
                  if (hasUnsavedChanges()) {
                    if (confirm("You have unsaved changes. Are you sure you want to close?")) {
                      onOpenChange(false)
                    }
                  } else {
                    onOpenChange(false)
                  }
                }}
                className="text-2xl cursor-pointer hover:text-gray-600"
              >
                ×
              </button>
            </div>

            {/* Main Content */}
            <div className="grid grid-cols-2 gap-6 flex-1 overflow-y-auto p-6">
              {/* Editor Panel */}
              <ScrollArea className="border rounded-lg bg-background">
                <div className="space-y-6 p-6">
                  {/* Agency Information */}
                  <div className="space-y-4">
                    <h3 className="font-bold text-base text-foreground uppercase tracking-wide">Agency Details</h3>
                    <div className="space-y-3">
                      <Label className="text-sm font-medium">Agency Name</Label>
                      <Input
                        value={agencyName}
                        onChange={(e) => setAgencyName(e.target.value)}
                        placeholder="Your agency name"
                        className="h-10 text-sm"
                      />
                    </div>
                    <div className="space-y-3">
                      <Label className="text-sm font-medium">Agency Email</Label>
                      <Input
                        value={agencyEmail}
                        onChange={(e) => setAgencyEmail(e.target.value)}
                        placeholder="contact@agency.com"
                        type="email"
                        className="h-10 text-sm"
                      />
                    </div>
                  </div>

                  {/* Client Information */}
                  <div className="space-y-4">
                    <h3 className="font-bold text-base text-foreground uppercase tracking-wide">Client Details</h3>
                    <div className="space-y-3">
                      <Label className="text-sm font-medium">Name *</Label>
                      <Input
                        value={editedClientName}
                        onChange={(e) => {
                          setEditedClientName(e.target.value)
                          setHasChanges(true)
                        }}
                        placeholder="Client name"
                        className="h-10 text-sm"
                      />
                    </div>
                    <div className="space-y-3">
                      <Label className="text-sm font-medium">Email</Label>
                      <Input
                        value={editedClientEmail}
                        onChange={(e) => {
                          setEditedClientEmail(e.target.value)
                          setHasChanges(true)
                        }}
                        placeholder="client@example.com"
                        type="email"
                        className="h-10 text-sm"
                      />
                    </div>
                    <div className="space-y-3">
                      <Label className="text-sm font-medium">Phone</Label>
                      <Input
                        value={editedClientPhone}
                        onChange={(e) => {
                          setEditedClientPhone(e.target.value)
                          setHasChanges(true)
                        }}
                        placeholder="+91 1234567890"
                        className="h-10 text-sm"
                      />
                    </div>
                  </div>

                  {/* Services */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-base text-foreground uppercase tracking-wide">Services</h3>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleAddService}
                        className="text-xs"
                      >
                        + Add Service
                      </Button>
                    </div>

                    <div className="space-y-2 max-h-48 overflow-y-auto border rounded-lg p-3 bg-secondary/20">
                      {editedServices.length === 0 ? (
                        <div className="flex items-center gap-2 text-muted-foreground text-xs p-3">
                          <AlertCircle className="h-4 w-4" />
                          No services added yet
                        </div>
                      ) : (
                        editedServices.map((service, index) => (
                          <div key={index} className="flex gap-2 items-end bg-background p-3 rounded-lg border">
                            <div className="flex-1">
                              <Label className="text-xs text-muted-foreground mb-1 block">Service Name</Label>
                              <Input
                                value={service.name}
                                onChange={(e) => handleServiceNameChange(index, e.target.value)}
                                placeholder="Service name"
                                className="text-xs h-8"
                              />
                            </div>
                            <div className="w-24">
                              <Label className="text-xs text-muted-foreground mb-1 block">Price (₹)</Label>
                              <Input
                                type="number"
                                value={service.price}
                                onChange={(e) => handleServicePriceChange(index, Number(e.target.value))}
                                placeholder="0"
                                min="0"
                                className="text-xs h-8"
                              />
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveService(index)}
                              className="text-destructive hover:text-destructive h-8 w-8 p-0 hover:bg-destructive/10"
                              title="Remove service"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Total */}
                  <div className="bg-gradient-to-br from-primary/10 to-primary/5 p-4 rounded-lg border border-primary/20">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-sm">Total Amount</span>
                      <span className="text-2xl font-bold text-primary">₹{calculateTotal().toLocaleString("en-IN")}</span>
                    </div>
                  </div>
                </div>
              </ScrollArea>

              {/* Preview Panel */}
              <ScrollArea className="border rounded-lg bg-white">
                <div className="max-w-none mx-auto space-y-4 text-foreground p-6 text-sm">
                  {/* Logo */}
                  <div className="flex justify-center mb-6">
                    <img src="/logo.svg" alt="Zocav Agency Logo" className="h-20 w-auto object-contain" />
                  </div>

                  {/* Header */}
                  <div className="text-center border-b-2 border-foreground pb-4">
                    <h1 className="text-3xl font-bold mb-2">QUOTE</h1>
                    <p className="text-xs text-muted-foreground">Quote ID: {quote.$id.substring(0, 8)}</p>
                  </div>

                  {/* Client & From */}
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <h3 className="font-bold text-sm mb-2">From:</h3>
                      <p className="font-semibold text-xs mb-0.5">{agencyName}</p>
                      <p className="text-muted-foreground text-xs">{agencyEmail}</p>
                    </div>
                    <div>
                      <h3 className="font-bold text-sm mb-2">Bill To:</h3>
                      <p className="font-semibold text-xs mb-0.5">{editedClientName || "Client Name"}</p>
                      <p className="text-muted-foreground text-xs mb-0.5">{editedClientEmail || ""}</p>
                      <p className="text-muted-foreground text-xs">{editedClientPhone || ""}</p>
                    </div>
                  </div>

                  {/* Meta Info */}
                  <div className="grid grid-cols-2 gap-4 border-t-2 border-b-2 border-foreground py-3 text-xs">
                    <div className="space-y-1">
                      <p>
                        <strong>Date:</strong> {new Date(quote.$createdAt).toLocaleDateString()}
                      </p>
                      <p>
                        <strong>Status:</strong> <span className="uppercase font-semibold">{quote.status}</span>
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p>
                        <strong>Expires:</strong> {new Date(quote.expiresAt).toLocaleDateString()}
                      </p>
                      <p>
                        <strong>Created by:</strong> {quote.createdBy}
                      </p>
                    </div>
                  </div>

                  {/* Services Table */}
                  <div>
                    <h3 className="font-bold text-sm mb-2">Services</h3>
                    {editedServices.length === 0 ? (
                      <p className="text-muted-foreground text-xs py-2">No services added</p>
                    ) : (
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="border-b-2 border-foreground">
                            <th className="text-left py-2 font-bold text-xs">Service</th>
                            <th className="text-right py-2 font-bold text-xs">Price</th>
                          </tr>
                        </thead>
                        <tbody>
                          {editedServices.map((service, index) => (
                            <tr key={index} className="border-b border-gray-200">
                              <td className="py-1 text-xs">{service.name}</td>
                              <td className="text-right py-1 text-xs">₹{service.price.toLocaleString("en-IN")}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {/* Total */}
                  {editedServices.length > 0 && (
                    <div className="flex justify-end">
                      <div className="bg-gray-100 p-3 rounded-lg text-xs w-40 border border-gray-300">
                        <div className="flex justify-between font-bold">
                          <span>Total:</span>
                          <span className="text-primary text-lg">₹{calculateTotal().toLocaleString("en-IN")}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Footer */}
                  <div className="text-xs text-muted-foreground border-t pt-3 space-y-1">
                    <p>Valid for 30 days. Please contact us with questions.</p>
                    <p className="text-center font-semibold">Thank you!</p>
                  </div>
                </div>
              </ScrollArea>
            </div>

            {/* Footer Actions */}
            <div className="flex gap-2 justify-between p-4 border-t bg-background flex-shrink-0">
              <div className="flex gap-2">
                {hasUnsavedChanges() && (
                  <Button
                    variant="outline"
                    onClick={handleReset}
                    className="gap-2 h-9 text-sm"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reset
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    if (hasUnsavedChanges()) {
                      if (confirm("You have unsaved changes. Are you sure you want to close?")) {
                        onOpenChange(false)
                      }
                    } else {
                      onOpenChange(false)
                    }
                  }}
                  className="h-9 text-sm"
                >
                  Close
                </Button>
                <ReceiptUpload documentType="quote" documentId={quote.$id} buttonSize="sm" onUploadSuccess={onReceiptUploaded} />
                <Button
                  onClick={handleDownload}
                  disabled={isDownloading}
                  className="gap-2 px-4 h-9 text-sm"
                >
                  {isDownloading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      Download PDF
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
