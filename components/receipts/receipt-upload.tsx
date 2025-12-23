"use client"

import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { useToast } from "@/hooks/use-toast"
import { uploadReceipt } from "@/lib/appwrite/storage-actions"
import { createReceipt, linkReceiptToExpense, linkReceiptToInvoice, linkReceiptToQuote } from "@/lib/appwrite/data-actions"
import { Upload, Loader2 } from "lucide-react"

interface ReceiptUploadProps {
  documentType: "expense" | "invoice" | "quote"
  documentId: string
  onUploadSuccess?: () => void
  buttonVariant?: "default" | "outline" | "ghost"
  buttonSize?: "default" | "sm" | "lg"
}

export function ReceiptUpload({ documentType, documentId, onUploadSuccess, buttonVariant = "outline", buttonSize = "sm" }: ReceiptUploadProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsLoading(true)
    try {
      // Upload file to storage
      const formData = new FormData()
      formData.append("file", file)
      const fileId = await uploadReceipt(formData)

      if (!fileId) {
        throw new Error("Failed to upload receipt file")
      }

      // Create receipt record in database
      const receipt = await createReceipt(
        fileId,
        file.name,
        file.size,
        file.type,
        documentType,
        documentId
      )

      // Link receipt to document
      if (documentType === "expense") {
        await linkReceiptToExpense(receipt.$id, documentId)
      } else if (documentType === "invoice") {
        await linkReceiptToInvoice(receipt.$id, documentId)
      } else if (documentType === "quote") {
        await linkReceiptToQuote(receipt.$id, documentId)
      }

      toast({
        title: "Success",
        description: `Receipt "${file.name}" uploaded successfully`,
      })

      setIsOpen(false)
      onUploadSuccess?.()
    } catch (error) {
      console.error("Error uploading receipt:", error)
      toast({
        title: "Error",
        description: "Failed to upload receipt",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant={buttonVariant} size={buttonSize} disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Uploading...
            </>
          ) : (
            <>
              <Upload className="mr-2 h-4 w-4" />
              Add Receipt
            </>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload Receipt</DialogTitle>
          <DialogDescription>Upload a receipt file for this {documentType}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.gif"
            onChange={handleFileSelect}
            disabled={isLoading}
            className="block w-full text-sm text-gray-500
              file:mr-4 file:py-2 file:px-4
              file:rounded-md file:border-0
              file:text-sm file:font-semibold
              file:bg-blue-50 file:text-blue-700
              hover:file:bg-blue-100
              disabled:opacity-50"
          />
          <p className="text-sm text-gray-500">Supported formats: PDF, JPG, PNG, GIF (Max 10MB)</p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
