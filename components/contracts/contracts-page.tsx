"use client"

import { useMemo, useState, useTransition, type FormEvent } from "react"
import useSWR from "swr"
import { Eye, Mail, Plus, Send } from "lucide-react"
import {
  createContractDraft,
  deleteContract,
  getContractDetail,
  getContracts,
  getTemplates,
  resendContractNotification,
  sendContractForSignature,
} from "@/lib/appwrite/data-actions"
import type { ContractStatus, DocumentTemplate } from "@/lib/appwrite/types"
import { TEMPLATE_VARIABLE_LABELS, extractTemplateVariables, renderTemplateText } from "@/lib/templates/render"
import { toastActionError } from "@/lib/ui/action-error"
import { confirmDelete } from "@/lib/ui/confirm"
import { humanizeStatus } from "@/lib/ui/status"
import { useToast } from "@/hooks/use-toast"
import { useClients, useDeliverables, useServices } from "@/hooks/use-data"
import { formatDate, formatDateTime } from "@/lib/dates"
import { formatWholeRupees } from "@/lib/finance/money"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DataLoadError } from "@/components/ui/data-load-error"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { EmptyState } from "@/components/ui/empty-state"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { PageHeading } from "@/components/ui/page-heading"
import { RowActionsMenu } from "@/components/ui/row-actions-menu"
import { SelectField } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"

type ContractRow = Awaited<ReturnType<typeof getContracts>>[number]
type ContractDetail = Awaited<ReturnType<typeof getContractDetail>>

const STATUS_BADGES: Record<ContractStatus, { label: string; variant: "outline" | "default" | "secondary" | "destructive" }> = {
  draft: { label: "Draft", variant: "outline" },
  sent: { label: "Sent", variant: "default" },
  accepted: { label: "Accepted", variant: "secondary" },
  declined: { label: "Declined", variant: "destructive" },
}

const LONG_VARIABLES = new Set(["scope_of_services", "deliverables", "purpose_note"])

function variableLabel(name: string) {
  return TEMPLATE_VARIABLE_LABELS[name] ?? humanizeStatus(name)
}

function StatusBadge({ status }: { status: ContractStatus }) {
  const meta = STATUS_BADGES[status]
  return <Badge variant={meta.variant}>{meta.label}</Badge>
}

interface ContractFormData {
  templateId: string
  clientId: string
  title: string
  amount: string
  sendImmediately: boolean
  variables: Record<string, string>
}

const emptyForm: ContractFormData = { templateId: "", clientId: "", title: "", amount: "", sendImmediately: false, variables: {} }

export function ContractsPage() {
  const { toast } = useToast()
  const { data: contracts = [], isLoading, error, mutate } = useSWR<ContractRow[]>(["contracts"], () => getContracts())
  const { data: templates = [] } = useSWR<DocumentTemplate[]>(["templates", "contract"], () => getTemplates("contract"))
  const { clients } = useClients()
  const { services } = useServices()
  const [deliverablesServiceId, setDeliverablesServiceId] = useState("")
  const { deliverables: serviceDeliverables } = useDeliverables(deliverablesServiceId || undefined)
  const activeServices = services.filter(service => service.isActive)

  function insertServiceDeliverables() {
    if (!deliverablesServiceId || serviceDeliverables.length === 0) return
    const text = serviceDeliverables
      .map(item => `- ${item.name}${item.estimatedHours ? ` (${item.estimatedHours}h)` : ""}${item.description ? ` — ${item.description}` : ""}`)
      .join("\n")
    setForm(f => ({ ...f, variables: { ...f.variables, deliverables: text } }))
  }
  const [createOpen, setCreateOpen] = useState(false)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [form, setForm] = useState<ContractFormData>({ ...emptyForm })
  const [isPending, startTransition] = useTransition()

  const { data: detail, isLoading: detailLoading, error: detailError } = useSWR<ContractDetail>(
    detailId ? ["contractDetail", detailId] : null,
    () => getContractDetail(detailId!),
  )

  const selectedTemplate = useMemo(
    () => templates.find(template => template.$id === form.templateId) ?? null,
    [templates, form.templateId],
  )
  const variableNames = useMemo(
    () => (selectedTemplate ? extractTemplateVariables(selectedTemplate.body) : []),
    [selectedTemplate],
  )
  const preview = useMemo(
    () => (selectedTemplate ? renderTemplateText(selectedTemplate.body, form.variables) : ""),
    [selectedTemplate, form.variables],
  )

  function resetForm() {
    setForm({ ...emptyForm, variables: {} })
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.templateId) {
      toast({ title: "Validation Error", description: "Choose a contract template", variant: "destructive" })
      return
    }
    if (!form.clientId) {
      toast({ title: "Validation Error", description: "Choose a client", variant: "destructive" })
      return
    }
    const amountText = form.amount.trim()
    const amount = amountText ? Number(amountText) : undefined
    if (amount !== undefined && (!Number.isFinite(amount) || amount <= 0)) {
      toast({ title: "Validation Error", description: "Amount must be greater than 0", variant: "destructive" })
      return
    }
    startTransition(async () => {
      try {
        const created = await createContractDraft({
          templateId: form.templateId,
          clientId: form.clientId,
          title: form.title.trim() || undefined,
          amount,
          variables: form.variables,
        })
        if (form.sendImmediately) {
          const result = await sendContractForSignature(created.$id)
          toast({
            title: "Contract sent for signature",
            description: result.emailed ? created.title : "The client has no email on record — the contract is in their portal, but no email was sent.",
          })
        } else {
          toast({ title: "Contract draft saved", description: created.title })
        }
        setCreateOpen(false)
        resetForm()
        void mutate()
      } catch (caught) {
        toastActionError(toast, caught, "Failed to create contract")
      }
    })
  }

  function handleSend(contract: ContractRow) {
    startTransition(async () => {
      try {
        const result = await sendContractForSignature(contract.$id)
        toast({
          title: "Contract sent for signature",
          description: result.emailed ? contract.title : "The client has no email on record — the contract is waiting in their portal.",
        })
        void mutate()
      } catch (caught) {
        toastActionError(toast, caught, "Failed to send contract")
      }
    })
  }

  function handleResend(contract: ContractRow) {
    startTransition(async () => {
      try {
        const result = await resendContractNotification(contract.$id)
        toast({
          title: result.emailed ? "Notification resent" : "No email sent",
          description: result.emailed ? contract.title : "The client has no email on record, so no notification could be emailed.",
        })
        void mutate()
      } catch (caught) {
        toastActionError(toast, caught, "Failed to resend notification")
      }
    })
  }

  function handleDelete(contract: ContractRow) {
    startTransition(async () => {
      if (!(await confirmDelete("this contract draft", `"${contract.title}" will be removed.`))) return
      try {
        await deleteContract(contract.$id)
        toast({ title: "Deleted", description: "Contract draft removed" })
        void mutate()
      } catch (caught) {
        toastActionError(toast, caught, "Failed to delete contract")
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <PageHeading title="Contracts" description="Send contract templates to clients for signature in their portal. The filled-in text is stored exactly as sent." />
        <Button onClick={() => { resetForm(); setCreateOpen(true) }}><Plus className="h-4 w-4 mr-2" />New Contract</Button>
      </div>

      <FormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="New Contract"
        description="Pick a contract template, fill in its variables, then save a draft or send it straight for signature."
        pending={isPending}
        submitLabel="Save draft"
        pendingLabel="Saving..."
        onSubmit={handleCreate}
        contentClassName="sm:max-w-3xl"
      >
        <div className="space-y-4">
          <SelectField
            label="Template *"
            name="contract-template"
            value={form.templateId}
            onValueChange={value => setForm(f => ({ ...f, templateId: value, variables: {} }))}
            options={templates.map(template => ({ value: template.$id, label: template.name }))}
          />
          <SelectField
            label="Client *"
            name="contract-client"
            value={form.clientId}
            onValueChange={value => setForm(f => ({ ...f, clientId: value }))}
            options={clients.map(client => ({ value: client.$id, label: client.name }))}
          />
          <div className="grid gap-2">
            <Label htmlFor="contract-title">Title</Label>
            <Input id="contract-title" maxLength={200} value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Defaults to the template name and client" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="contract-amount">Amount (optional)</Label>
            <Input id="contract-amount" type="number" min="0" step="0.01" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} placeholder="Contract value in rupees" />
          </div>

          {selectedTemplate && variableNames.length > 0 && (
            <div className="space-y-3">
              {variableNames.map(name => (
                <div key={name} className="grid gap-2">
                  <Label htmlFor={`contract-var-${name}`}>{variableLabel(name)}</Label>
                  {LONG_VARIABLES.has(name) ? (
                    <>
                      {name === "deliverables" && activeServices.length > 0 && (
                        <div className="flex flex-wrap items-end gap-2">
                          <div className="min-w-0 flex-1">
                            <SelectField
                              label="Service catalogue"
                              value={deliverablesServiceId}
                              onValueChange={setDeliverablesServiceId}
                              options={activeServices.map(service => ({ value: service.$id, label: service.name }))}
                            />
                          </div>
                          <Button type="button" variant="outline" size="sm" disabled={!deliverablesServiceId || serviceDeliverables.length === 0} onClick={insertServiceDeliverables}>
                            Insert deliverables
                          </Button>
                        </div>
                      )}
                      <Textarea id={`contract-var-${name}`} rows={3} value={form.variables[name] ?? ""} onChange={e => setForm(f => ({ ...f, variables: { ...f.variables, [name]: e.target.value } }))} />
                    </>
                  ) : (
                    <Input id={`contract-var-${name}`} value={form.variables[name] ?? ""} onChange={e => setForm(f => ({ ...f, variables: { ...f.variables, [name]: e.target.value } }))} />
                  )}
                </div>
              ))}
            </div>
          )}

          {selectedTemplate && (
            <div className="grid gap-2">
              <Label>Preview</Label>
              <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-muted-bg/40 p-4 text-sm">{preview || "Preview will appear here."}</pre>
              <p className="text-xs text-muted-foreground">{preview.length}/10000 characters</p>
            </div>
          )}

          <Checkbox
            isSelected={form.sendImmediately}
            onChange={checked => setForm(f => ({ ...f, sendImmediately: checked }))}
          >
            <span className="text-sm">Send for signature immediately after saving</span>
          </Checkbox>
          {templates.length === 0 && (
            <p className="text-sm text-muted-foreground">No contract templates yet. Add one under Templates with kind “Contract” first.</p>
          )}
        </div>
      </FormDialog>

      {isLoading ? (
        <TableSkeleton />
      ) : error ? (
        <DataLoadError message="Could not load contracts." onRetry={() => { void mutate() }} />
      ) : contracts.length === 0 ? (
        <EmptyState message="No contracts yet. Create one from a contract template to send it for signature." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead isRowHeader>Title</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contracts.map(contract => (
                  <TableRow key={contract.$id}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <p className="font-medium">{contract.title}</p>
                        {contract.status === "accepted" && contract.signerName && (
                          <p className="text-xs text-muted-foreground">
                            Signed by {contract.signerName}{contract.acceptedAt ? ` · ${formatDate(contract.acceptedAt)}` : ""}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{contract.clientName}</TableCell>
                    <TableCell className="text-right">{contract.amount != null ? formatWholeRupees(contract.amount) : "—"}</TableCell>
                    <TableCell><StatusBadge status={contract.status} /></TableCell>
                    <TableCell>{formatDate(contract.$createdAt)}</TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => setDetailId(contract.$id)} aria-label={`View ${contract.title}`}>
                          <Eye className="h-4 w-4 mr-1" />View
                        </Button>
                        <RowActionsMenu
                          label={`Actions for ${contract.title}`}
                          onDelete={contract.status === "draft" ? () => handleDelete(contract) : undefined}
                        >
                          {contract.status === "draft" && (
                            <DropdownMenuItem onClick={() => handleSend(contract)}><Send className="h-4 w-4 mr-2" />Send for signature</DropdownMenuItem>
                          )}
                          {contract.status === "sent" && (
                            <DropdownMenuItem onClick={() => handleResend(contract)}><Mail className="h-4 w-4 mr-2" />Resend notification</DropdownMenuItem>
                          )}
                        </RowActionsMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Dialog open={detailId !== null} onOpenChange={open => { if (!open) setDetailId(null) }}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{detail?.contract.title ?? "Contract"}</DialogTitle>
            <DialogDescription>{detail ? `${detail.clientName} · ${STATUS_BADGES[detail.contract.status].label}` : "Contract details"}</DialogDescription>
          </DialogHeader>
          {detailLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground">Loading contract…</div>
          ) : detailError || !detail ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Could not load this contract. Close and try again.</p>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div>
                  <span className="text-muted-foreground">Client</span>
                  <p className="font-medium">{detail.clientName}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Amount</span>
                  <p className="font-medium">{detail.contract.amount != null ? formatWholeRupees(detail.contract.amount) : "—"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Created</span>
                  <p className="font-medium">{formatDate(detail.contract.$createdAt)}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Sent</span>
                  <p className="font-medium">{detail.contract.sentAt ? formatDate(detail.contract.sentAt) : "—"}</p>
                </div>
              </div>

              <pre className="max-h-[45vh] overflow-y-auto whitespace-pre-wrap rounded-lg border bg-muted-bg/40 p-4 text-sm">{detail.contract.body}</pre>

              {detail.acceptance ? (
                <div className="space-y-3 rounded-lg border p-4">
                  <h3 className="font-medium">Signature &amp; evidence</h3>
                  <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-muted-foreground">Signed by</dt>
                      <dd className="font-medium">
                        {detail.acceptance.signerName}
                        {detail.acceptance.signerDesignation ? `, ${detail.acceptance.signerDesignation}` : ""}
                        {detail.acceptance.signerCompany ? ` · ${detail.acceptance.signerCompany}` : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Accepted at</dt>
                      <dd className="font-medium">{formatDateTime(detail.acceptance.acceptedAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Signer email</dt>
                      <dd>{detail.acceptance.signerEmail}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Signer phone</dt>
                      <dd>{detail.acceptance.signerPhone ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Typed signature</dt>
                      <dd>{detail.acceptance.signatureText}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">IP address</dt>
                      <dd>{detail.acceptance.ipAddress ?? "—"}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-muted-foreground">User agent</dt>
                      <dd className="break-all text-xs">{detail.acceptance.userAgent ?? "—"}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-muted-foreground">Body hash (SHA-256)</dt>
                      <dd className="break-all font-mono text-xs">{detail.acceptance.bodyHash}</dd>
                    </div>
                  </dl>
                  <p className="text-xs text-muted-foreground">
                    {detail.acceptance.signedCopyDocumentId
                      ? "A signed copy of this contract is filed under Documents, linked to this client."
                      : "No signed-copy file was filed automatically (the acceptance record above is still authoritative)."}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {detail.contract.status === "draft" ? "This draft has not been sent yet." : "Not signed yet."}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
