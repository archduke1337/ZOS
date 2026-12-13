"use client"

import { useState } from "react"
import { useServices } from "@/hooks/use-data"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatCurrency } from "@/lib/finance/money"
import type { Service } from "@/lib/appwrite/types"

/**
 * Catalogue picker for the invoice/quotation line builders: choosing a
 * service hands its name + default price to the caller, which fills the
 * line (and keeps the serviceId link for traceability). Renders nothing
 * until the catalogue has active services.
 */
export function ServicePickerSelect({ onPick }: { onPick: (service: Service) => void }) {
  const { services } = useServices()
  const [pickedId, setPickedId] = useState("")
  const active = services.filter(service => service.isActive)
  if (active.length === 0) return null

  return (
    <Select
      value={pickedId || undefined}
      onValueChange={id => {
        setPickedId("")
        const service = active.find(row => row.$id === id)
        if (service) onPick(service)
      }}
    >
      <SelectTrigger aria-label="Add a line from your services catalogue" className="w-full sm:w-64">
        <SelectValue placeholder="Add from services…" />
      </SelectTrigger>
      <SelectContent>
        {active.map(service => (
          <SelectItem key={service.$id} value={service.$id}>
            {service.name}{service.defaultPrice != null ? ` — ${formatCurrency(service.defaultPrice)}` : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
