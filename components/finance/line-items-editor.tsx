"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { formatCurrency } from "@/lib/finance/money"
import { Plus, Trash2 } from "lucide-react"

export type LineItem = { $id: string; description: string; quantity: number; unitPrice: number; amount?: number }

/**
 * Edit the lines of an issued invoice or quotation.
 *
 * The server recalculates the document totals inside the same transaction as the
 * item write, so this only has to reload the list and let the parent refresh.
 */
export function LineItemsEditor({ kind, documentId, items, onChanged }: {
  kind: "invoice" | "quotation"
  documentId: string
  items: LineItem[]
  onChanged: () => void
}) {
  const [description, setDescription] = useState("")
  const [quantity, setQuantity] = useState("1")
  const [unitPrice, setUnitPrice] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const noun = kind === "invoice" ? "invoice" : "quotation"

  function add() {
    const parsedQuantity = Number(quantity)
    const parsedPrice = Number(unitPrice)
    if (!description.trim()) return setError("Describe the line before adding it.")
    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) return setError("Quantity must be greater than zero.")
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) return setError("Unit price must be zero or more.")
    setError(null)
    startTransition(async () => {
      try {
        const data = { description: description.trim(), quantity: parsedQuantity, unitPrice: parsedPrice, sortOrder: items.length }
        if (kind === "invoice") {
          const { addInvoiceItem } = await import("@/lib/appwrite/data-actions")
          await addInvoiceItem(documentId, data)
        } else {
          const { addQuotationItem } = await import("@/lib/appwrite/data-actions")
          await addQuotationItem(documentId, data)
        }
        setDescription("")
        setQuantity("1")
        setUnitPrice("")
        onChanged()
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : `Could not add the line to this ${noun}.`)
      }
    })
  }

  function remove(id: string) {
    startTransition(async () => {
      try {
        if (kind === "invoice") {
          const { deleteInvoiceItem } = await import("@/lib/appwrite/data-actions")
          await deleteInvoiceItem(id)
        } else {
          const { deleteQuotationItem } = await import("@/lib/appwrite/data-actions")
          await deleteQuotationItem(id)
        }
        onChanged()
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : `Could not remove the line.`)
      }
    })
  }

  return (
    <div className="space-y-3">
      <Label className="text-sm text-muted-foreground">Line items</Label>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No lines on this {noun} yet.</p>
      ) : (
        <ul className="divide-y">
          {items.map(item => (
            <li key={item.$id} className="flex items-start justify-between gap-3 py-2 text-sm">
              <span className="min-w-0">
                {item.description}
                <span className="block text-xs text-muted-foreground">
                  {item.quantity} × {formatCurrency(item.unitPrice)}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {formatCurrency(item.amount ?? item.quantity * item.unitPrice)}
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Remove ${item.description}`}
                  disabled={isPending}
                  onClick={() => remove(item.$id)}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="flex flex-wrap items-end gap-2 border-t pt-3">
        <div className="min-w-[12rem] flex-1 space-y-1">
          <Label htmlFor={`${kind}-line-description`} className="text-xs">Description</Label>
          <Input
            id={`${kind}-line-description`}
            value={description}
            onChange={event => setDescription(event.target.value)}
            placeholder="Design retainer"
          />
        </div>
        <div className="w-20 space-y-1">
          <Label htmlFor={`${kind}-line-quantity`} className="text-xs">Qty</Label>
          <Input
            id={`${kind}-line-quantity`}
            type="number"
            min={0}
            step="0.01"
            value={quantity}
            onChange={event => setQuantity(event.target.value)}
          />
        </div>
        <div className="w-28 space-y-1">
          <Label htmlFor={`${kind}-line-price`} className="text-xs">Unit price</Label>
          <Input
            id={`${kind}-line-price`}
            type="number"
            min={0}
            step="0.01"
            value={unitPrice}
            onChange={event => setUnitPrice(event.target.value)}
          />
        </div>
        <Button onClick={add} disabled={isPending}>
          <Plus className="mr-1 h-4 w-4" />
          Add
        </Button>
      </div>
    </div>
  )
}
