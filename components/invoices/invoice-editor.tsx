"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card } from "@/components/ui/card"
import { X } from "lucide-react"
import type { Invoice, InvoiceItem } from "@/lib/appwrite/types"

interface InvoiceEditorProps {
  invoice: Invoice
  clients: any[]
  projects: any[]
  onSave: (updatedInvoice: Partial<Invoice>) => void
  onCancel: () => void
  isLoading?: boolean
}

export function InvoiceEditor({ invoice, clients, projects, onSave, onCancel, isLoading }: InvoiceEditorProps) {
  const [formData, setFormData] = useState({
    clientId: invoice.clientId,
    projectId: invoice.projectId,
    invoiceNumber: invoice.invoiceNumber,
    issueDate: invoice.issueDate.split("T")[0],
    dueDate: invoice.dueDate.split("T")[0],
    paymentMethod: invoice.paymentMethod || "",
    upi: (invoice as any).upi || "",
    notes: invoice.notes || "",
    items: invoice.items as InvoiceItem[],
  })

  const [totals, setTotals] = useState({
    subtotal: invoice.subtotal,
    tax: invoice.tax,
    total: invoice.total,
  })

  useEffect(() => {
    calculateTotals(formData.items)
  }, [formData.items])

  const calculateTotals = (items: InvoiceItem[]) => {
    const subtotal = items.reduce((sum, item) => sum + item.amount, 0)
    const tax = subtotal * 0.18
    const total = subtotal + tax

    setTotals({
      subtotal: parseFloat(subtotal.toFixed(2)),
      tax: parseFloat(tax.toFixed(2)),
      total: parseFloat(total.toFixed(2)),
    })
  }

  const handleInputChange = (field: string, value: any) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }))
  }

  const handleItemChange = (index: number, field: string, value: any) => {
    const updatedItems = [...formData.items]
    if (field === "quantity" || field === "rate") {
      updatedItems[index] = {
        ...updatedItems[index],
        [field]: Number.parseFloat(value) || 0,
      }
      updatedItems[index].amount = updatedItems[index].quantity * updatedItems[index].rate
    } else {
      updatedItems[index] = {
        ...updatedItems[index],
        [field]: value,
      }
    }

    setFormData((prev) => ({
      ...prev,
      items: updatedItems,
    }))
    calculateTotals(updatedItems)
  }

  const removeItem = (index: number) => {
    const updatedItems = formData.items.filter((_, i) => i !== index)
    setFormData((prev) => ({
      ...prev,
      items: updatedItems,
    }))
    calculateTotals(updatedItems)
  }

  const addItem = () => {
    const newItem: InvoiceItem = {
      description: "",
      quantity: 1,
      rate: 0,
      amount: 0,
    }
    setFormData((prev) => ({
      ...prev,
      items: [...prev.items, newItem],
    }))
  }

  const handleSave = async () => {
    const formDataObj = new FormData()
    formDataObj.append("clientId", formData.clientId)
    formDataObj.append("projectId", formData.projectId)
    formDataObj.append("invoiceNumber", formData.invoiceNumber)
    formDataObj.append("issueDate", formData.issueDate)
    formDataObj.append("dueDate", formData.dueDate)
    formDataObj.append("paymentMethod", formData.paymentMethod)
    formDataObj.append("upi", (formData as any).upi || "")
    formDataObj.append("notes", formData.notes)
    formDataObj.append("subtotal", totals.subtotal.toString())
    formDataObj.append("tax", totals.tax.toString())
    formDataObj.append("total", totals.total.toString())

    formData.items.forEach((item) => {
      formDataObj.append("items", JSON.stringify(item))
    })

    onSave({
      ...formData,
      items: formData.items,
      subtotal: totals.subtotal,
      tax: totals.tax,
      total: totals.total,
    })
  }

  const selectedClient = clients.find((c) => c.$id === formData.clientId)
  const selectedProject = projects.find((p) => p.$id === formData.projectId)

  return (
    <Card className="p-6 max-w-4xl">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <Label htmlFor="clientId">Client</Label>
          <select
            id="clientId"
            value={formData.clientId}
            onChange={(e) => handleInputChange("clientId", e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
          >
            <option value="">Select Client</option>
            {clients.map((client) => (
              <option key={client.$id} value={client.$id}>
                {client.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <Label htmlFor="projectId">Project</Label>
          <select
            id="projectId"
            value={formData.projectId}
            onChange={(e) => handleInputChange("projectId", e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
          >
            <option value="">Select Project</option>
            {projects.map((project) => (
              <option key={project.$id} value={project.$id}>
                {project.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <Label htmlFor="invoiceNumber">Invoice Number</Label>
          <Input
            id="invoiceNumber"
            value={formData.invoiceNumber}
            onChange={(e) => handleInputChange("invoiceNumber", e.target.value)}
            disabled
            className="bg-gray-100"
          />
        </div>

        <div>
          <Label htmlFor="issueDate">Issue Date</Label>
          <Input
            id="issueDate"
            type="date"
            value={formData.issueDate}
            onChange={(e) => handleInputChange("issueDate", e.target.value)}
          />
        </div>

        <div>
          <Label htmlFor="dueDate">Due Date</Label>
          <Input
            id="dueDate"
            type="date"
            value={formData.dueDate}
            onChange={(e) => handleInputChange("dueDate", e.target.value)}
          />
        </div>

        <div>
          <Label htmlFor="paymentMethod">Payment Method</Label>
          <select
            id="paymentMethod"
            value={formData.paymentMethod}
            onChange={(e) => handleInputChange("paymentMethod", e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
          >
            <option value="">Select Payment Method</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="UPI">UPI</option>
            <option value="Credit Card">Credit Card</option>
            <option value="Cash">Cash</option>
            <option value="Check">Check</option>
          </select>
        </div>
      </div>

      {formData.paymentMethod === "UPI" && (
        <div className="mb-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
          <Label htmlFor="upi">UPI ID (Optional Override)</Label>
          <Input
            id="upi"
            type="text"
            placeholder="username@bankcode (e.g., user@okhdfcbank)"
            value={(formData as any).upi}
            onChange={(e) => handleInputChange("upi", e.target.value)}
          />
          <p className="text-xs text-gray-600 mt-1">Leave empty to use company default UPI ID</p>
        </div>
      )}

      <div className="mb-6">
        <Label htmlFor="notes">Notes</Label>
        <textarea
          id="notes"
          value={formData.notes}
          onChange={(e) => handleInputChange("notes", e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-md"
          rows={3}
          placeholder="Additional notes or terms..."
        />
      </div>

      <div className="mb-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold">Line Items</h3>
          <Button onClick={addItem} variant="outline" size="sm">
            Add Item
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2 px-2">Description</th>
                <th className="text-right py-2 px-2">Quantity</th>
                <th className="text-right py-2 px-2">Rate</th>
                <th className="text-right py-2 px-2">Amount</th>
                <th className="w-10"></th>
              </tr>
            </thead>
            <tbody>
              {formData.items.map((item, index) => (
                <tr key={index} className="border-b hover:bg-gray-50">
                  <td className="py-2 px-2">
                    <Input
                      value={item.description}
                      onChange={(e) => handleItemChange(index, "description", e.target.value)}
                      placeholder="Description"
                      className="border-0 focus:ring-1"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <Input
                      type="number"
                      value={item.quantity}
                      onChange={(e) => handleItemChange(index, "quantity", e.target.value)}
                      className="border-0 focus:ring-1 text-right"
                      step="0.01"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <Input
                      type="number"
                      value={item.rate}
                      onChange={(e) => handleItemChange(index, "rate", e.target.value)}
                      className="border-0 focus:ring-1 text-right"
                      step="0.01"
                    />
                  </td>
                  <td className="py-2 px-2 text-right">₹{(item.amount || 0).toFixed(2)}</td>
                  <td className="py-2 px-2">
                    <Button onClick={() => removeItem(index)} variant="ghost" size="sm" className="h-8 w-8 p-0">
                      <X className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex justify-end gap-4 mb-6">
        <div className="text-right">
          <p className="text-gray-600">Subtotal:</p>
          <p className="text-gray-600">Tax (18%):</p>
          <p className="text-lg font-semibold">Total:</p>
        </div>
        <div className="text-right w-32">
          <p className="text-gray-600">₹{(totals.subtotal || 0).toFixed(2)}</p>
          <p className="text-gray-600">₹{(totals.tax || 0).toFixed(2)}</p>
          <p className="text-lg font-semibold">₹{(totals.total || 0).toFixed(2)}</p>
        </div>
      </div>

      <div className="flex justify-end gap-3">
        <Button onClick={onCancel} variant="outline" disabled={isLoading}>
          Cancel
        </Button>
        <Button onClick={handleSave} disabled={isLoading} className="bg-blue-600 hover:bg-blue-700">
          {isLoading ? "Saving..." : "Save Changes"}
        </Button>
      </div>
    </Card>
  )
}
