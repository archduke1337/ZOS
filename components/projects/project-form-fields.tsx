"use client"

import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { NONE_SELECT_VALUE, NoneSelectItem, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Client } from "@/lib/appwrite/types"

export type ProjectFormData = {
  name: string
  description: string
  internalNotes: string
  clientId: string
  priority: string
  startDate: string
  expectedEndDate: string
}

export const emptyProjectForm: ProjectFormData = {
  name: "",
  description: "",
  internalNotes: "",
  clientId: "",
  priority: "medium",
  startDate: "",
  expectedEndDate: "",
}

/** Fields shared by the create and edit project dialogs; `idPrefix` keeps label associations unique. */
export function ProjectFormFields({ idPrefix, values, onChange, clients }: {
  idPrefix: string
  values: ProjectFormData
  onChange: (patch: Partial<ProjectFormData>) => void
  clients: Pick<Client, "$id" | "name">[]
}) {
  const id = (name: string) => `${idPrefix}${name}`

  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor={id("name")}>Project Name *</Label>
        <Input
          id={id("name")}
          placeholder="Enter project name"
          required
          value={values.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor={id("description")}>Description</Label>
        <textarea
          id={id("description")}
          placeholder="Project description"
          className="w-full px-3 py-2 border rounded-md text-sm resize-none bg-transparent"
          rows={2}
          value={values.description}
          onChange={(e) => onChange({ description: e.target.value })}
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor={id("internalNotes")}>Internal notes (staff only)</Label>
        <textarea
          id={id("internalNotes")}
          placeholder="Working notes — never shown in the client portal"
          className="w-full px-3 py-2 border rounded-md text-sm resize-none bg-transparent"
          rows={2}
          value={values.internalNotes}
          onChange={(e) => onChange({ internalNotes: e.target.value })}
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor={id("client")}>Client</Label>
        <Select
          value={values.clientId || NONE_SELECT_VALUE}
          onValueChange={(value) => onChange({ clientId: value === NONE_SELECT_VALUE ? "" : value })}
        >
          <SelectTrigger id={id("client")}>
            <SelectValue placeholder="No client" />
          </SelectTrigger>
          <SelectContent>
            <NoneSelectItem>No Client</NoneSelectItem>
            {clients.map((client) => (
              <SelectItem key={client.$id} value={client.$id}>
                {client.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor={id("priority")}>Priority</Label>
          <Select value={values.priority} onValueChange={(v) => onChange({ priority: v })}>
            <SelectTrigger id={id("priority")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="low">Low</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="urgent">Urgent</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={id("startDate")}>Start Date</Label>
          <Input
            id={id("startDate")}
            type="date"
            value={values.startDate}
            onChange={(e) => onChange({ startDate: e.target.value })}
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor={id("expectedEndDate")}>Expected End Date</Label>
        <Input
          id={id("expectedEndDate")}
          type="date"
          value={values.expectedEndDate}
          onChange={(e) => onChange({ expectedEndDate: e.target.value })}
        />
      </div>
    </>
  )
}
