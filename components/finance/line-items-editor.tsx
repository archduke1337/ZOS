"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { formatCurrency } from "@/lib/finance/money"
import { ServicePickerSelect } from "@/components/finance/service-picker"
import { actionErrorMessage, reloadOnceForStaleDeployment } from "@/lib/ui/action-error"
import { confirmAction } from "@/lib/ui/confirm"
import { Plus, Trash2 } from "lucide-react"

export type LineItem = { $id: string; description: string; quantity: number; unitPrice: number; amount?: number; serviceId?: string | null }

export type DraftLineItem = { description: string; quantity: number; unitPrice: number; serviceId?: string }

/**
 * Controlled line editor for create dialogs, before lines exist on the server.
 * The invoice and quotation builders previously each hand-rolled this UI.
 */
export function DraftLineItemsEditor({ items, onChange, emptyText = "No line items yet." }: {
  items: DraftLineItem[]
  onChange: (items: DraftLineItem[]) => void
  emptyText?: string
}) {
  const addItem = () => onChange([...items, { description: "", quantity: 1, unitPrice: 0 }])
  const removeItem = (idx: number) => onChange(items.filter((_, i) => i !== idx))
  const updateItem = (idx: number, field: keyof DraftLineItem, value: string | number) => {
    const updated = [...items]
    updated[idx] = { ...updated[idx], [field]: value }
    onChange(updated)
  }

  const subtotal = items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="text-sm font-medium">Line Items</Label>
        <Button type="button" variant="outline" size="sm" onClick={addItem}>
          <Plus className="h-3 w-3 mr-1" aria-hidden="true" /> Add Item
        </Button>
      </div>
      <ServicePickerSelect onPick={service => onChange([...items, { description: service.name, quantity: 1, unitPrice: service.defaultPrice ?? 0, serviceId: service.$id }])} />
      {items.length === 0 && (
        <p className="text-sm text-muted-foreground text-center py-4">{emptyText}</p>
      )}
      {items.map((item, idx) => (
        <div key={idx} className="flex flex-wrap items-center gap-2">
          <div className="min-w-[10rem] flex-1 basis-full sm:basis-auto">
            <Input
              placeholder="Description"
              aria-label={`Line ${idx + 1} description`}
              value={item.description}
              onChange={(e) => updateItem(idx, "description", e.target.value)}
            />
          </div>
          <div className="w-20">
            <Input
              type="number"
              min={1}
              step="0.01"
              placeholder="Qty"
              aria-label={`Line ${idx + 1} quantity`}
              value={item.quantity || ""}
              onChange={(e) => updateItem(idx, "quantity", Number(e.target.value))}
            />
          </div>
          <div className="w-28">
            <Input
              type="number"
              min={0}
              step={0.01}
              placeholder="Unit Price"
              aria-label={`Line ${idx + 1} unit price`}
              value={item.unitPrice || ""}
              onChange={(e) => updateItem(idx, "unitPrice", Number(e.target.value))}
            />
          </div>
          <div className="ml-auto flex w-24 items-center justify-end text-sm font-medium sm:ml-0">
            {formatCurrency(item.quantity * item.unitPrice)}
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label={`Remove line item ${idx + 1}`} onClick={() => removeItem(idx)} className="mt-0.5">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      ))}
      {items.length > 0 && (
        <div className="text-right text-sm font-medium text-muted-foreground">
          Subtotal: {formatCurrency(subtotal)}
        </div>
      )}
    </div>
  )
}

/**
 * Edit the lines of an issued invoice or quotation.
 *
 * The server recalculates the document totals inside the same transaction as the
 * item write, so this only has to reload the list and let the parent refresh.
 */
export function LineItemsEditor({ kind, documentId, items, loading = false, onChanged }: {
  kind: "invoice" | "quotation"
  documentId: string
  items: LineItem[]
  loading?: boolean
  onChanged: () => void
}) {
  const [description, setDescription] = useState("")
  const [quantity, setQuantity] = useState("1")
  const [unitPrice, setUnitPrice] = useState("")
  const [serviceId, setServiceId] = useState<string | null>(null)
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
    const submitted = { description, quantity, unitPrice, serviceId }
    startTransition(async () => {
      try {
        const data = { description: description.trim(), quantity: parsedQuantity, unitPrice: parsedPrice, sortOrder: items.length, ...(serviceId ? { serviceId } : {}) }
        if (kind === "invoice") {
          const { addInvoiceItem } = await import("@/lib/appwrite/data-actions")
          await addInvoiceItem(documentId, data)
        } else {
          const { addQuotationItem } = await import("@/lib/appwrite/data-actions")
          await addQuotationItem(documentId, data)
        }
        // Clear only fields still holding the submitted values: anything the
        // user typed for the next line during the request must survive.
        setDescription(current => current === submitted.description ? "" : current)
        setQuantity(current => current === submitted.quantity ? "1" : current)
        setUnitPrice(current => current === submitted.unitPrice ? "" : current)
        setServiceId(current => current === submitted.serviceId ? null : current)
        onChanged()
      } catch (cause) {
        if (!reloadOnceForStaleDeployment(cause)) setError(actionErrorMessage(cause, `Could not add the line to this ${noun}.`))
      }
    })
  }

  function remove(id: string) {
    const item = items.find(row => row.$id === id)
    startTransition(async () => {
      if (!(await confirmAction(`Remove "${item?.description ?? "this line"}" from this ${noun}? Totals recalculate immediately.`))) return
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
        if (!reloadOnceForStaleDeployment(cause)) setError(actionErrorMessage(cause, "Could not remove the line."))
      }
    })
  }

  return (
    <div className="space-y-3">
      <Label className="text-sm text-muted-foreground">Line items</Label>
      {loading ? (
        <p className="text-sm text-muted-foreground" aria-busy="true">Loading line items…</p>
      ) : items.length === 0 ? (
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

      <div className="space-y-2 border-t pt-3">
        <ServicePickerSelect onPick={service => { setDescription(service.name); setUnitPrice(service.defaultPrice != null ? String(service.defaultPrice) : ""); setServiceId(service.$id) }} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[12rem] flex-1 space-y-1">
          <Label htmlFor={`${kind}-line-description`} className="text-xs">Description</Label>
          <Input
            id={`${kind}-line-description`}
            value={description}
            onChange={event => { setDescription(event.target.value); setServiceId(null) }}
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
    </div>
  )
}
