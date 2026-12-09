"use client"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export type ServiceFormData = {
  name: string
  description: string
  category: string
  defaultPrice: string
}

export const emptyServiceForm: ServiceFormData = { name: "", description: "", category: "", defaultPrice: "" }

/** Fields shared by the create and edit service dialogs. */
export function ServiceFormFields({ idPrefix, values, onChange }: {
  idPrefix: string
  values: ServiceFormData
  onChange: (patch: Partial<ServiceFormData>) => void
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
        <Input id={id("description")} value={values.description} onChange={e => onChange({ description: e.target.value })} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={id("category")}>Category</Label>
          <Input id={id("category")} value={values.category} onChange={e => onChange({ category: e.target.value })} placeholder="e.g. Design, Development" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={id("defaultPrice")}>Default Price</Label>
          <Input id={id("defaultPrice")} type="number" value={values.defaultPrice} onChange={e => onChange({ defaultPrice: e.target.value })} />
        </div>
      </div>
    </>
  )
}
