"use client"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Project } from "@/lib/appwrite/types"

export type CaseStudyFormData = {
  title: string
  description: string
  projectId: string
  industry: string
  liveUrl: string
  status: string
}

export const emptyCaseStudyForm: CaseStudyFormData = { title: "", description: "", projectId: "", industry: "", liveUrl: "", status: "draft" }

/** Fields shared by the create and edit case-study dialogs. */
export function CaseStudyFormFields({ idPrefix, values, onChange, projects, showStatus = false }: {
  idPrefix: string
  values: CaseStudyFormData
  onChange: (patch: Partial<CaseStudyFormData>) => void
  projects: Pick<Project, "$id" | "name">[]
  showStatus?: boolean
}) {
  const id = (name: string) => `${idPrefix}-${name}`
  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor={id("title")}>Title *</Label>
        <Input id={id("title")} value={values.title} onChange={e => onChange({ title: e.target.value })} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id("description")}>Description</Label>
        <Textarea id={id("description")} rows={4} value={values.description} onChange={e => onChange({ description: e.target.value })} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={id("projectId")}>Project</Label>
          <Select value={values.projectId} onValueChange={v => onChange({ projectId: v })}>
            <SelectTrigger id={id("projectId")}><SelectValue placeholder="Link to project" /></SelectTrigger>
            <SelectContent>
              {projects.map(p => <SelectItem key={p.$id} value={p.$id}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={id("industry")}>Industry</Label>
          <Input id={id("industry")} value={values.industry} onChange={e => onChange({ industry: e.target.value })} placeholder="e.g. SaaS, Healthcare" />
        </div>
      </div>
      {showStatus ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor={id("liveUrl")}>Live URL</Label>
            <Input id={id("liveUrl")} type="url" autoComplete="url" value={values.liveUrl} onChange={e => onChange({ liveUrl: e.target.value })} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={id("status")}>Status</Label>
            <Select value={values.status} onValueChange={v => onChange({ status: v })}>
              <SelectTrigger id={id("status")}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="published">Published</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : (
        <div className="grid gap-2">
          <Label htmlFor={id("liveUrl")}>Live URL</Label>
          <Input id={id("liveUrl")} type="url" autoComplete="url" value={values.liveUrl} onChange={e => onChange({ liveUrl: e.target.value })} placeholder="https://..." />
        </div>
      )}
    </>
  )
}
