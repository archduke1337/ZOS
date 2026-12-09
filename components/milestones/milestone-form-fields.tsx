"use client"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export type MilestoneFormData = {
  name: string
  description: string
  dueDate: string
  sortOrder: string
  status: string
}

export const emptyMilestoneForm: MilestoneFormData = { name: "", description: "", dueDate: "", sortOrder: "0", status: "pending" }

/** Fields shared by the create and edit milestone dialogs. */
export function MilestoneFormFields({ idPrefix, values, onChange, showStatus = false }: {
  idPrefix: string
  values: MilestoneFormData
  onChange: (patch: Partial<MilestoneFormData>) => void
  showStatus?: boolean
}) {
  const id = (name: string) => `${idPrefix}-${name}`
  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor={id("name")}>Name *</Label>
        <Input id={id("name")} value={values.name} onChange={e => onChange({ name: e.target.value })} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id("description")}>Description</Label>
        <Textarea id={id("description")} value={values.description} onChange={e => onChange({ description: e.target.value })} />
      </div>
      <div className={showStatus ? "grid grid-cols-1 gap-4 sm:grid-cols-3" : "grid grid-cols-1 gap-4 sm:grid-cols-2"}>
        <div className="grid gap-2">
          <Label htmlFor={id("dueDate")}>Due Date</Label>
          <Input id={id("dueDate")} type="date" value={values.dueDate} onChange={e => onChange({ dueDate: e.target.value })} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={id("sortOrder")}>Sort Order</Label>
          <Input id={id("sortOrder")} type="number" value={values.sortOrder} onChange={e => onChange({ sortOrder: e.target.value })} />
        </div>
        {showStatus && (
          <div className="grid gap-2">
            <Label htmlFor={id("status")}>Status</Label>
            <Select value={values.status} onValueChange={v => onChange({ status: v })}>
              <SelectTrigger id={id("status")}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
    </>
  )
}
