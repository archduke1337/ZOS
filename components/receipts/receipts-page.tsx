"use client"

import { useState, useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useReceipts } from "@/hooks/use-data"
import { deleteReceipt } from "@/lib/appwrite/data-actions"
import { getReceiptUrl } from "@/lib/appwrite/storage-actions"
import { useToast } from "@/hooks/use-toast"
import { Download, Trash2, Filter, FileIcon, Loader2 } from "lucide-react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export function ReceiptsPage() {
  const { receipts, isLoading, mutate } = useReceipts()
  const [filterType, setFilterType] = useState<string>("all")
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const { toast } = useToast()

  const filteredReceipts = useMemo(() => {
    if (filterType === "all") {
      return receipts
    }
    return receipts.filter((r) => r.documentType === filterType)
  }, [receipts, filterType])

  const stats = useMemo(() => {
    return {
      total: receipts.length,
      expenses: receipts.filter((r) => r.documentType === "expense").length,
      invoices: receipts.filter((r) => r.documentType === "invoice").length,
      quotes: receipts.filter((r) => r.documentType === "quote").length,
    }
  }, [receipts])

  const handleDownload = async (receipt: any) => {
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

  const handleDelete = async (receipt: any) => {
    setDeletingId(receipt.$id)
    try {
      await deleteReceipt(receipt.$id, receipt.fileId)
      toast({
        title: "Success",
        description: `Receipt "${receipt.fileName}" deleted`,
      })
      await mutate()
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
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const getDocumentLabel = (type: string) => {
    return type.charAt(0).toUpperCase() + type.slice(1)
  }

  if (isLoading) {
    return <TableSkeleton />
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Receipts</h1>
        <p className="text-gray-600 mt-2">Manage all uploaded receipts and documents</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Receipts</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Expenses</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.expenses}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Invoices</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.invoices}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Quotes</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.quotes}</div>
          </CardContent>
        </Card>
      </div>

      {/* Receipts Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>All Receipts</CardTitle>
              <CardDescription>View and manage your uploaded receipts</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-gray-600" />
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Filter by type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="expense">Expenses</SelectItem>
                  <SelectItem value="invoice">Invoices</SelectItem>
                  <SelectItem value="quote">Quotes</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filteredReceipts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <FileIcon className="h-12 w-12 text-gray-300 mb-4" />
              <p className="text-gray-500 text-lg">No receipts found</p>
              <p className="text-gray-400 text-sm">Upload receipts from expenses, invoices, or quotes</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>File Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Document Type</TableHead>
                    <TableHead>Size</TableHead>
                    <TableHead>Uploaded</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredReceipts.map((receipt: any) => (
                    <TableRow key={receipt.$id}>
                      <TableCell className="max-w-xs">
                        <div className="flex items-center gap-2">
                          <FileIcon className="h-4 w-4 text-blue-500 flex-shrink-0" />
                          <span className="truncate font-medium">{receipt.fileName}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {receipt.mimeType.split("/")[1].toUpperCase()}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className="capitalize"
                        >
                          {getDocumentLabel(receipt.documentType)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {formatFileSize(receipt.fileSize)}
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {formatDate(receipt.uploadedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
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
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
