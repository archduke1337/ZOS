"use client"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

export type BudgetFormData = {
  projectId: string
  totalAmount: string
  currency: string
  notes: string
}

export const emptyBudgetForm: BudgetFormData = { projectId: "", totalAmount: "", currency: "INR", notes: "" }

/** Fields shared by the create and edit budget dialogs. */
export function BudgetFormFields({ idPrefix, values, onChange }: {
  idPrefix: string
  values: BudgetFormData
  onChange: (patch: Partial<BudgetFormData>) => void
}) {
  const id = (name: string) => `${idPrefix}-${name}`
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={id("total-amount")}>Total Amount *</Label>
          <Input type="number" id={id("total-amount")} required min={0.01} step={0.01} value={values.totalAmount} onChange={e => onChange({ totalAmount: e.target.value })} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={id("currency")}>Currency</Label>
          <Input id={id("currency")} required maxLength={3} value={values.currency} onChange={e => onChange({ currency: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") })} placeholder="INR" />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id("notes")}>Notes</Label>
        <Textarea id={id("notes")} value={values.notes} onChange={e => onChange({ notes: e.target.value })} />
      </div>
    </>
  )
}
