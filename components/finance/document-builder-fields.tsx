"use client"

import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { NONE_SELECT_VALUE, NoneSelectItem, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { relationId } from "@/lib/appwrite/activity-project"
import type { Client, Project } from "@/lib/appwrite/types"

/**
 * Client + project selects shared by the invoice and quotation builders.
 * Projects narrow to the chosen client (picking a client resets the project
 * at the caller), so a document can't point at another client's project.
 */
export function ClientProjectFields({ idPrefix, clientId, projectId, clients, projects, onClientChange, onProjectChange }: {
  idPrefix: string
  clientId: string
  projectId: string
  clients: Pick<Client, "$id" | "name">[]
  projects: (Pick<Project, "$id" | "name"> & { client?: unknown })[]
  onClientChange: (value: string) => void
  onProjectChange: (value: string) => void
}) {
  const id = (name: string) => `${idPrefix}-${name}`
  const projectOptions = clientId ? projects.filter(p => relationId(p.client) === clientId) : projects
  return (
    <>
      <div className="space-y-2">
        <Label htmlFor={id("client")}>Client *</Label>
        <Select value={clientId} onValueChange={onClientChange} isDisabled={clients.length === 0}>
          <SelectTrigger id={id("client")}><SelectValue placeholder={clients.length === 0 ? "No clients yet" : "Select client"} /></SelectTrigger>
          <SelectContent>
            {clients.map(c => (
              <SelectItem key={c.$id} value={c.$id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor={id("project")}>Project</Label>
        <Select value={projectId || NONE_SELECT_VALUE} onValueChange={v => onProjectChange(v === NONE_SELECT_VALUE ? "" : v)} isDisabled={!clientId}>
          <SelectTrigger id={id("project")}><SelectValue placeholder={clientId ? "No project" : "Select a client first"} /></SelectTrigger>
          <SelectContent>
            <NoneSelectItem>No project</NoneSelectItem>
            {projectOptions.map(p => (
              <SelectItem key={p.$id} value={p.$id}>{p.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  )
}

/** Tax-rate + discount inputs shared by the invoice and quotation builders. */
export function TaxDiscountFields({ idPrefix, taxRate, discount, onTaxRate, onDiscount }: {
  idPrefix: string
  taxRate: string | number
  discount: string | number
  onTaxRate: (value: string) => void
  onDiscount: (value: string) => void
}) {
  const id = (name: string) => `${idPrefix}-${name}`
  return (
    <>
      <div className="space-y-2">
        <Label htmlFor={id("tax-rate")}>Tax Rate (%)</Label>
        <Input
          id={id("tax-rate")}
          type="number"
          min={0}
          max={100}
          step="0.01"
          placeholder="e.g., 18"
          value={taxRate}
          onChange={e => onTaxRate(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={id("discount")}>Discount (₹)</Label>
        <Input
          id={id("discount")}
          type="number"
          min={0}
          step="0.01"
          placeholder="0"
          value={discount}
          onChange={e => onDiscount(e.target.value)}
        />
      </div>
    </>
  )
}
