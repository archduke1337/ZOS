"use client"

import { useState } from "react"
import useSWR from "swr"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getTemplates } from "@/lib/appwrite/data-actions"
import { renderTemplateText, TEMPLATE_KINDS } from "@/lib/templates/render"

type TemplateKindValue = typeof TEMPLATE_KINDS[number]

/**
 * Template picker for the invoice/quote builders: choosing a template
 * renders it with the current form values (falling back to sample values)
 * and hands the text to the form's notes field.
 */
export function TemplatePicker({ kind, values, onInsert, label = "Use a template" }: {
  kind: TemplateKindValue
  values: Record<string, string>
  onInsert: (text: string) => void
  label?: string
}) {
  const { data: templates } = useSWR<TemplateRow[]>(["templates", kind], () => getTemplates(kind), { revalidateOnFocus: false })
  const [pickedId, setPickedId] = useState("")
  if (!templates || templates.length === 0) return null

  return (
    <div className="space-y-2">
      <span className="text-sm font-medium">{label}</span>
      <Select
        value={pickedId || undefined}
        onValueChange={templateId => {
          const template = templates.find(t => t.$id === templateId)
          // Reset immediately so re-picking the same template fires again
          // (e.g. after the amount or due date changed).
          setPickedId("")
          if (!template) return
          // Only real form values fill placeholders — never sample data in
          // live documents. Unresolved {{vars}} stay visible for staff to fix.
          onInsert(renderTemplateText(template.body, values))
        }}
      >
        <SelectTrigger aria-label={label} className="w-full">
          <SelectValue placeholder="Choose a template…" />
        </SelectTrigger>
        <SelectContent>
          {templates.map(template => (
            <SelectItem key={template.$id} value={template.$id}>{template.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

interface TemplateRow {
  $id: string
  name: string
  body: string
}
