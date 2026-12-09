"use client"

import { useMemo, useState, useTransition, type FormEvent } from "react"
import useSWR, { mutate as globalSWRMutate } from "swr"
import { Eye, Plus } from "lucide-react"
import { createTemplate, deleteTemplate, getTemplates, updateTemplate } from "@/lib/appwrite/data-actions"
import type { DocumentTemplate, TemplateKind } from "@/lib/appwrite/types"
import { TEMPLATE_KINDS, TEMPLATE_VARIABLE_LABELS, SAMPLE_VALUES, extractTemplateVariables, renderTemplateText } from "@/lib/templates/render"
import { toastActionError } from "@/lib/ui/action-error"
import { confirmDelete } from "@/lib/ui/confirm"
import { useToast } from "@/hooks/use-toast"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageHeading } from "@/components/ui/page-heading"
import { RowActionsMenu } from "@/components/ui/row-actions-menu"
import { SelectField } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

type KindFilter = "all" | TemplateKind

const KIND_TABS: { value: KindFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "invoice", label: "Invoice" },
  { value: "quotation", label: "Quotation" },
  { value: "contract", label: "Contract" },
]

const KIND_LABELS: Record<TemplateKind, string> = {
  invoice: "Invoice",
  quotation: "Quotation",
  contract: "Contract",
}

interface TemplateFormData {
  kind: TemplateKind
  name: string
  description: string
  body: string
}

const emptyTemplateForm: TemplateFormData = { kind: "invoice", name: "", description: "", body: "" }

function VariableChips({ body }: { body: string }) {
  const variables = extractTemplateVariables(body)
  if (variables.length === 0) {
    return <p className="text-sm text-muted-foreground">No variables yet — write placeholders like {"{{due_date}}"} and they will show up here.</p>
  }
  return (
    <div className="flex flex-wrap gap-2">
      {variables.map(variable => (
        <Badge key={variable} variant="secondary">
          {`{{${variable}}}`}
          {TEMPLATE_VARIABLE_LABELS[variable] && <span className="opacity-70"> · {TEMPLATE_VARIABLE_LABELS[variable]}</span>}
        </Badge>
      ))}
    </div>
  )
}

function TemplateFormFields({ idPrefix, values, onChange }: {
  idPrefix: string
  values: TemplateFormData
  onChange: (patch: Partial<TemplateFormData>) => void
}) {
  const id = (name: string) => `${idPrefix}-${name}`
  return (
    <div className="space-y-4">
      <SelectField
        label="Kind"
        name={id("kind")}
        value={values.kind}
        onValueChange={value => onChange({ kind: value as TemplateKind })}
        options={TEMPLATE_KINDS.map(kind => ({ value: kind, label: KIND_LABELS[kind] }))}
      />
      <div className="grid gap-2">
        <Label htmlFor={id("name")}>Name *</Label>
        <Input id={id("name")} required value={values.name} onChange={e => onChange({ name: e.target.value })} placeholder="e.g. Standard payment terms" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id("description")}>Description</Label>
        <Input id={id("description")} value={values.description} onChange={e => onChange({ description: e.target.value })} placeholder="What this template is for" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id("body")}>Body *</Label>
        <Textarea id={id("body")} required className="min-h-[240px]" value={values.body} onChange={e => onChange({ body: e.target.value })} placeholder={"Write the template text. Use {{variable}} placeholders, e.g. {{amount}}."} />
        <p className="text-xs text-muted-foreground">{values.body.length}/10000 characters</p>
      </div>
      <div className="grid gap-2">
        <Label>Variables</Label>
        <VariableChips body={values.body} />
      </div>
      <div className="grid gap-2">
        <Label>Preview (sample values)</Label>
        <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-muted/40 p-4 text-sm">{renderTemplateText(values.body, SAMPLE_VALUES) || "Preview will appear here."}</pre>
      </div>
    </div>
  )
}

export function TemplatesPage() {
  const { toast } = useToast()
  const [kindFilter, setKindFilter] = useState<KindFilter>("all")
  const { data: templates = [], isLoading, error, mutate } = useSWR<DocumentTemplate[]>(
    ["templates", kindFilter],
    () => getTemplates(kindFilter === "all" ? undefined : kindFilter),
  )
  const [createOpen, setCreateOpen] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<DocumentTemplate | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [form, setForm] = useState<TemplateFormData>({ ...emptyTemplateForm })
  const [isPending, startTransition] = useTransition()

  const grouped = useMemo(() => TEMPLATE_KINDS
    .map(kind => ({ kind, items: templates.filter(t => t.kind === kind) }))
    .filter(group => kindFilter !== "all" || group.items.length > 0), [templates, kindFilter])

  function refreshTemplates() {
    mutate()
    void Promise.all(KIND_TABS.map(tab => globalSWRMutate(["templates", tab.value])))
  }

  function openCreate() {
    setForm({ ...emptyTemplateForm, kind: kindFilter === "all" ? "invoice" : kindFilter })
    setCreateOpen(true)
  }

  function openEdit(template: DocumentTemplate) {
    setEditingTemplate(template)
    setForm({ kind: template.kind, name: template.name, description: template.description ?? "", body: template.body })
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.name.trim() || !form.body.trim()) {
      toast({ title: "Validation Error", description: "Name and body are required", variant: "destructive" })
      return
    }
    startTransition(async () => {
      try {
        await createTemplate({
          kind: form.kind,
          name: form.name.trim(),
          description: form.description.trim() || undefined,
          body: form.body.trim(),
        })
        toast({ title: "Template created", description: form.name })
        setCreateOpen(false)
        setForm({ ...emptyTemplateForm })
        refreshTemplates()
      } catch (error) {
        toastActionError(toast, error, "Failed to create template")
      }
    })
  }

  function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingTemplate || !form.name.trim() || !form.body.trim()) return
    startTransition(async () => {
      try {
        await updateTemplate(editingTemplate.$id, {
          kind: form.kind,
          name: form.name.trim(),
          description: form.description.trim() || null,
          body: form.body.trim(),
        })
        toast({ title: "Template updated" })
        setEditingTemplate(null)
        setForm({ ...emptyTemplateForm })
        refreshTemplates()
      } catch (error) {
        toastActionError(toast, error, "Failed to update template")
      }
    })
  }

  function handleDelete(template: DocumentTemplate) {
    if (!confirmDelete("this template", `"${template.name}" will be removed from the library.`)) return
    startTransition(async () => {
      try {
        await deleteTemplate(template.$id)
        toast({ title: "Deleted", description: "Template removed" })
        if (previewId === template.$id) setPreviewId(null)
        refreshTemplates()
      } catch (error) {
        toastActionError(toast, error, "Failed to delete template")
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Templates" description="Reusable invoice, quotation and contract text with {{variables}} filled in when picked." />
        </div>
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />New Template</Button>
      </div>

      <FormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="New Template"
        description="Add a reusable template to the library."
        pending={isPending}
        submitLabel="Create"
        pendingLabel="Creating..."
        onSubmit={handleCreate}
        contentClassName="sm:max-w-3xl"
      >
        <TemplateFormFields idPrefix="create" values={form} onChange={patch => setForm(f => ({ ...f, ...patch }))} />
      </FormDialog>

      <div className="flex flex-wrap gap-2">
        {KIND_TABS.map(tab => (
          <Button key={tab.value} variant={kindFilter === tab.value ? "default" : "outline"} size="sm" onClick={() => setKindFilter(tab.value)}>
            {tab.label}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <TableSkeleton />
      ) : error ? (
        <EmptyState message="Could not load templates. Please try again." />
      ) : templates.length === 0 ? (
        <EmptyState message={kindFilter === "all" ? "No templates yet. Create your first template to reuse invoice, quotation and contract text." : `No ${KIND_LABELS[kindFilter].toLowerCase()} templates yet.`} />
      ) : (
        <div className="space-y-8">
          {grouped.map(group => (
            <section key={group.kind} className="space-y-3">
              <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">{KIND_LABELS[group.kind]}</h2>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {group.items.map(template => {
                  const variables = extractTemplateVariables(template.body)
                  const isPreviewOpen = previewId === template.$id
                  return (
                    <Card key={template.$id}>
                      <CardContent className="space-y-3 pt-6">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <h3 className="font-semibold">{template.name}</h3>
                            {template.description && <p className="text-sm text-muted-foreground">{template.description}</p>}
                          </div>
                          <div className="flex items-center gap-1">
                            <Badge variant="secondary">{KIND_LABELS[template.kind]}</Badge>
                            <RowActionsMenu label={`Actions for ${template.name}`} onEdit={() => openEdit(template)} onDelete={() => handleDelete(template)} />
                          </div>
                        </div>
                        <p className="whitespace-pre-wrap text-sm text-muted-foreground line-clamp-3">{template.body}</p>
                        {variables.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {variables.map(variable => (
                              <Badge key={variable} variant="outline">{`{{${variable}}}`}</Badge>
                            ))}
                          </div>
                        )}
                        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setPreviewId(isPreviewOpen ? null : template.$id)} aria-expanded={isPreviewOpen}>
                          <Eye className="h-4 w-4 mr-2" />{isPreviewOpen ? "Hide preview" : "Preview with sample values"}
                        </Button>
                        {isPreviewOpen && (
                          <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-muted/40 p-4 text-sm">{renderTemplateText(template.body, SAMPLE_VALUES)}</pre>
                        )}
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <FormDialog
        open={!!editingTemplate}
        onOpenChange={open => { if (!open) { setEditingTemplate(null); setForm({ ...emptyTemplateForm }) } }}
        title="Edit Template"
        description="Update this template. Changes apply everywhere it is picked."
        pending={isPending}
        submitLabel="Save"
        pendingLabel="Saving..."
        onSubmit={handleUpdate}
        contentClassName="sm:max-w-3xl"
      >
        <TemplateFormFields idPrefix="edit" values={form} onChange={patch => setForm(f => ({ ...f, ...patch }))} />
      </FormDialog>
    </div>
  )
}
