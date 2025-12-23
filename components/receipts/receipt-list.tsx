"use client"

import { Button } from "@/components/ui/button"
import { getReceiptUrl } from "@/lib/appwrite/storage-actions"
import { deleteReceipt, unlinkReceipt } from "@/lib/appwrite/data-actions"
import { useToast } from "@/hooks/use-toast"
import { Download, Trash2, FileIcon, Loader2 } from "lucide-react"
import { useState } from "react"

interface Receipt {
  $id: string
  fileId: string
  fileName: string
  fileSize: number
  mimeType: string
  documentType: string
  documentId: string
  uploadedAt: string
}

interface ReceiptListProps {
  receipts: Receipt[]
  onReceiptDeleted?: () => void
  showUnlink?: boolean
  documentType?: string
  documentId?: string
}

export function ReceiptList({ receipts, onReceiptDeleted, showUnlink = false, documentType, documentId }: ReceiptListProps) {
  const { toast } = useToast()
  const [deletingId, setDeletingId] = useState<string | null>(null)

  if (!receipts || receipts.length === 0) {
    return <p className="text-sm text-gray-500">No receipts uploaded yet</p>
  }

  const handleDownload = async (receipt: Receipt) => {
    try {
      const url = await getReceiptUrl(receipt.fileId)
      if (url) {
        window.open(url, "_blank")
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to download receipt",
        variant: "destructive",
      })
    }
  }

  const handleDelete = async (receipt: Receipt) => {
    setDeletingId(receipt.$id)
    try {
      await deleteReceipt(receipt.$id, receipt.fileId)
      toast({
        title: "Success",
        description: "Receipt deleted successfully",
      })
      onReceiptDeleted?.()
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete receipt",
        variant: "destructive",
      })
    } finally {
      setDeletingId(null)
    }
  }

  const handleUnlink = async (receipt: Receipt) => {
    if (!documentType || !documentId) return
    
    try {
      await unlinkReceipt(receipt.$id, documentType, documentId)
      toast({
        title: "Success",
        description: "Receipt unlinked successfully",
      })
      onReceiptDeleted?.()
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to unlink receipt",
        variant: "destructive",
      })
    }
  }

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes"
    const k = 1024
    const sizes = ["Bytes", "KB", "MB"]
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + " " + sizes[i]
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  }

  return (
    <div className="space-y-2">
      {receipts.map((receipt) => (
        <div key={receipt.$id} className="flex items-center justify-between p-3 border rounded-lg bg-gray-50 hover:bg-gray-100 transition">
          <div className="flex items-center gap-3 flex-1">
            <FileIcon className="h-5 w-5 text-blue-500 flex-shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium truncate">{receipt.fileName}</p>
              <p className="text-xs text-gray-500">{formatFileSize(receipt.fileSize)} • {formatDate(receipt.uploadedAt)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleDownload(receipt)}
              title="Download receipt"
            >
              <Download className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleDelete(receipt)}
              disabled={deletingId === receipt.$id}
              title="Delete receipt"
              className="text-red-600 hover:text-red-700 hover:bg-red-50"
            >
              {deletingId === receipt.$id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}
