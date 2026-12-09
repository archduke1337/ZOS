"use client"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Client } from "@/lib/appwrite/types"

/**
 * Client fields shared by the add and edit dialogs (uncontrolled inputs;
 * handlers read them back with `readClientForm`). `idPrefix` keeps label
 * associations unique when both dialogs exist in the tree.
 */
export function ClientFormFields({ idPrefix, client }: { idPrefix: string; client?: Client | null }) {
  const id = (name: string) => `${idPrefix}-${name}`
  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor={id("name")}>Client Name</Label>
        <Input id={id("name")} name="name" placeholder="Enter client name" required defaultValue={client?.name || ""} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={id("industry")}>Industry</Label>
          <Input id={id("industry")} name="industry" placeholder="e.g., Technology" defaultValue={client?.industry || ""} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={id("status")}>Status</Label>
          <Select name="status" defaultValue={client?.status || "active"}>
            <SelectTrigger id={id("status")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="lead">Lead</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id("leadStage")}>Lead Stage</Label>
        <Select name="leadStage" defaultValue={client?.leadStage || "none"}>
          <SelectTrigger id={id("leadStage")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No stage</SelectItem>
            <SelectItem value="new">New</SelectItem>
            <SelectItem value="contacted">Contacted</SelectItem>
            <SelectItem value="proposal">Proposal</SelectItem>
            <SelectItem value="negotiation">Negotiation</SelectItem>
            <SelectItem value="won">Won</SelectItem>
            <SelectItem value="lost">Lost</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id("description")}>Description</Label>
        <Input id={id("description")} name="description" placeholder="Brief description" defaultValue={client?.description || ""} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={id("email")}>Email</Label>
          <Input id={id("email")} name="email" type="email" autoComplete="email" placeholder="contact@company.com" defaultValue={client?.email || ""} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={id("phone")}>Phone</Label>
          <Input id={id("phone")} name="phone" type="tel" autoComplete="tel" placeholder="+1 555-0100" defaultValue={client?.phone || ""} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={id("website")}>Website</Label>
          <Input id={id("website")} name="website" type="url" autoComplete="url" placeholder="https://example.com" defaultValue={client?.website || ""} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={id("address")}>Address</Label>
          <Input id={id("address")} name="address" autoComplete="street-address" placeholder="City, Country" defaultValue={client?.address || ""} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={id("state")}>State</Label>
          <Input id={id("state")} name="state" placeholder="e.g., Maharashtra" defaultValue={client?.state || ""} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={id("gstin")}>GSTIN</Label>
          <Input id={id("gstin")} name="gstin" placeholder="22AAAAA0000A1Z5" maxLength={15} defaultValue={client?.gstin || ""} />
        </div>
      </div>
    </>
  )
}

/** Trimmed create/update payload from the shared fields (optionals undefined). */
export function readClientForm(formData: FormData) {
  const value = (key: string) => ((formData.get(key) as string) || "").trim()
  const optional = (key: string) => value(key) || undefined
  const leadStage = value("leadStage")
  return {
    name: value("name"),
    email: optional("email"),
    phone: optional("phone"),
    industry: optional("industry"),
    description: optional("description"),
    website: optional("website"),
    address: optional("address"),
    state: optional("state"),
    gstin: optional("gstin")?.toUpperCase(),
    status: value("status") || "active",
    leadStage: leadStage && leadStage !== "none" ? leadStage : undefined,
  }
}
