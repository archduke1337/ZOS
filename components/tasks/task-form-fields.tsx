"use client"

import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Project } from "@/lib/appwrite/types"

export type TaskFormData = {
  projectId: string
  name: string
  description: string
  assigneeId: string
  dueDate: string
  startDate: string
  priority: string
  estimatedHours: string
}

type StaffOption = { userId: string; name: string; role: string }

/**
 * The task fields shared by the create and edit dialogs, which previously
 * duplicated this whole grid (with a second set of ids). `idPrefix` keeps
 * label associations unique when both dialogs exist in the tree.
 */
export function TaskFormFields({ idPrefix, values, onChange, projects, staff }: {
  idPrefix: string
  values: TaskFormData
  onChange: (patch: Partial<TaskFormData>) => void
  projects: Pick<Project, "$id" | "name">[]
  staff: StaffOption[]
}) {
  const id = (name: string) => `${idPrefix}${name}`

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor={id("project")}>Project *</Label>
        <Select value={values.projectId} onValueChange={(v) => onChange({ projectId: v })}>
          <SelectTrigger id={id("project")}>
            <SelectValue placeholder="Select a project" />
          </SelectTrigger>
          <SelectContent>
            {projects.map((p) => (
              <SelectItem key={p.$id} value={p.$id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor={id("name")}>Task Name *</Label>
        <Input
          id={id("name")}
          placeholder="e.g., Design homepage mockup"
          value={values.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={id("description")}>Description</Label>
        <textarea
          id={id("description")}
          placeholder="Task description"
          className="w-full px-3 py-2 border rounded-md text-sm resize-none bg-transparent"
          rows={2}
          value={values.description}
          onChange={(e) => onChange({ description: e.target.value })}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={id("assignee")}>Assign To</Label>
        <Select
          value={values.assigneeId || "unassigned"}
          onValueChange={(v) => onChange({ assigneeId: v === "unassigned" ? "" : v })}
        >
          <SelectTrigger id={id("assignee")}>
            <SelectValue placeholder="Select team member" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="unassigned">Unassigned</SelectItem>
            {staff.map((m) => (
              <SelectItem key={m.userId} value={m.userId}>
                {m.name} ({m.role})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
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

        <div className="space-y-2">
          <Label htmlFor={id("estimatedHours")}>Estimated Hours</Label>
          <Input
            id={id("estimatedHours")}
            type="number"
            step="0.5"
            min="0"
            placeholder="0"
            value={values.estimatedHours}
            onChange={(e) => onChange({ estimatedHours: e.target.value })}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor={id("startDate")}>Start Date</Label>
          <Input
            id={id("startDate")}
            type="date"
            value={values.startDate}
            onChange={(e) => onChange({ startDate: e.target.value })}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={id("dueDate")}>Due Date</Label>
          <Input
            id={id("dueDate")}
            type="date"
            value={values.dueDate}
            onChange={(e) => onChange({ dueDate: e.target.value })}
          />
        </div>
      </div>
    </>
  )
}
