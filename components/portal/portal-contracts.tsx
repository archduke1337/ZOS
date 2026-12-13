"use client"

import { useState, useTransition, type FormEvent } from "react"
import useSWR from "swr"
import { ArrowLeft, CheckCircle2, Download, Eye, FileSignature } from "lucide-react"
import { acceptPortalContract, createPortalDocumentDownloadUrl, getPortalContractDetail, getPortalContracts } from "@/lib/appwrite/data-actions"
import { toastActionError } from "@/lib/ui/action-error"
import { useToast } from "@/hooks/use-toast"
import { usePortalClient } from "@/hooks/use-data"
import { formatDate, formatDateTime } from "@/lib/dates"
import { formatWholeRupees } from "@/lib/finance/money"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DataLoadError } from "@/components/ui/data-load-error"
import { EmptyState } from "@/components/ui/empty-state"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { PageHeading } from "@/components/ui/page-heading"
import { Skeleton } from "@/components/ui/skeleton"

type PortalContracts = Awaited<ReturnType<typeof getPortalContracts>>
type PortalContractDetail = Awaited<ReturnType<typeof getPortalContractDetail>>

interface SignerFormData {
  signerName: string
  signerDesignation: string
  signerCompany: string
  signerEmail: string
  signerPhone: string
  signatureText: string
  agreed: boolean
}

const emptySignerForm: SignerFormData = {
  signerName: "",
  signerDesignation: "",
  signerCompany: "",
  signerEmail: "",
  signerPhone: "",
  signatureText: "",
  agreed: false,
}

function shortHash(hash: string) {
  return hash.length > 16 ? `${hash.slice(0, 16)}…` : hash
}

export function PortalContracts() {
  const { toast } = useToast()
  const { data, isLoading, error, mutate } = useSWR<PortalContracts>(["portalContracts"], () => getPortalContracts())
  const { client: portalClient } = usePortalClient()
  const viewOnly = portalClient?.role === "viewer"
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [form, setForm] = useState<SignerFormData>({ ...emptySignerForm })
  const [isPending, startTransition] = useTransition()

  const { data: detail, isLoading: detailLoading, error: detailError, mutate: mutateDetail } = useSWR<PortalContractDetail>(
    selectedId ? ["portalContractDetail", selectedId] : null,
    () => getPortalContractDetail(selectedId!),
  )

  // Reset the signer form when switching contracts (render-phase adjust,
  // the pattern React recommends instead of setState in an effect).
  const [prevSelectedId, setPrevSelectedId] = useState(selectedId)
  if (selectedId !== prevSelectedId) {
    setPrevSelectedId(selectedId)
    setForm({ ...emptySignerForm })
  }

  const awaiting = data?.awaiting ?? []
  const signed = data?.signed ?? []

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.signerEmail.trim())
  const formValid = form.signerName.trim().length > 0 && form.signatureText.trim().length > 0 && emailValid && form.agreed

  const [downloadingCopy, setDownloadingCopy] = useState(false)

  async function handleDownloadSignedCopy(documentId: string) {
    if (downloadingCopy) return
    setDownloadingCopy(true)
    try {
      const url = await createPortalDocumentDownloadUrl(documentId)
      if (!url) throw new Error("Download unavailable")
      const opened = window.open(url, "_blank", "noopener,noreferrer")
      if (!opened) {
        toast({ title: "Popup blocked", description: "Your browser blocked the download. Allow popups for this site, then tap Download again.", variant: "destructive" })
      }
    } catch (caught) {
      toastActionError(toast, caught, "Download unavailable. Refresh and try again.", "Download failed")
    } finally {
      setDownloadingCopy(false)
    }
  }

  function handleSign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!detail || detail.contract.status !== "sent" || !formValid) return
    startTransition(async () => {
      try {
        await acceptPortalContract(detail.contract.$id, {
          signerName: form.signerName.trim(),
          signerDesignation: form.signerDesignation.trim() || undefined,
          signerCompany: form.signerCompany.trim() || undefined,
          signerEmail: form.signerEmail.trim(),
          signerPhone: form.signerPhone.trim() || undefined,
          signatureText: form.signatureText.trim(),
        })
      } catch (caught) {
        toastActionError(toast, caught, "Could not sign this contract. Please try again.", "Signing failed")
        return
      }
      toast({ title: "Contract signed", description: "Thank you — your acceptance has been recorded." })
      void mutate()
      void mutateDetail()
    })
  }

  if (selectedId) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)}>
            <ArrowLeft className="h-4 w-4 mr-1" />Back to contracts
          </Button>
        </div>

        <PageHeading title={detail?.contract.title ?? "Contract"} />

        {detailLoading ? (
          <Skeleton className="h-96" />
        ) : detailError || !detail ? (
          <DataLoadError message="Could not load this contract." onRetry={() => { void mutateDetail() }} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {detail.contract.status === "accepted" ? (
                <Badge variant="secondary">Signed</Badge>
              ) : (
                <Badge variant="default">Awaiting your signature</Badge>
              )}
              {detail.contract.amount != null && <span>{formatWholeRupees(detail.contract.amount)}</span>}
              {detail.contract.sentAt && <span>Sent {formatDate(detail.contract.sentAt)}</span>}
            </div>

            <div className="max-h-[480px] overflow-y-auto whitespace-pre-wrap rounded-lg border bg-muted-bg/40 p-4 text-sm leading-relaxed sm:p-6">
              {detail.contract.body}
            </div>

            {detail.contract.status === "accepted" && detail.acceptance ? (
              <Card>
                <CardContent className="space-y-3 pt-6">
                  <div className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="h-5 w-5 text-success" aria-hidden />
                    Signed by {detail.acceptance.signerName}
                  </div>
                  <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-muted-foreground">Signed on</dt>
                      <dd>{formatDateTime(detail.acceptance.acceptedAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Typed signature</dt>
                      <dd>{detail.acceptance.signatureText}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-muted-foreground">Confirmation hash</dt>
                      <dd className="break-all font-mono text-xs" title={detail.acceptance.bodyHash}>{shortHash(detail.acceptance.bodyHash)}</dd>
                    </div>
                  </dl>
                  {detail.acceptance.signedCopyDocumentId ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="text-xs text-muted-foreground">A signed copy of this contract is filed with your documents.</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11 sm:min-h-8"
                        disabled={downloadingCopy}
                        onClick={() => { void handleDownloadSignedCopy(detail.acceptance!.signedCopyDocumentId as string) }}
                      >
                        <Download className="mr-1 h-4 w-4" aria-hidden /> {downloadingCopy ? "Preparing…" : "Download signed copy"}
                      </Button>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Your acceptance is recorded above. A signed-copy file could not be filed automatically — contact your agency if you need a copy.
                    </p>
                  )}
                </CardContent>
              </Card>
            ) : detail.contract.status === "sent" && (viewOnly || !detail.canSign) ? (
              <Card>
                <CardContent className="flex items-center gap-2 pt-6 text-sm text-muted-foreground">
                  <Eye className="h-4 w-4 shrink-0" aria-hidden />
                  Your portal access is view-only, so you can’t sign this contract. Ask someone with signing access at your company, or contact your agency.
                </CardContent>
              </Card>
            ) : detail.contract.status === "sent" ? (
              <Card>
                <CardContent className="pt-6">
                  <form onSubmit={handleSign} className="space-y-4">
                    <h2 className="text-lg font-medium">Sign this contract</h2>
                    <p className="text-sm text-muted-foreground">Fill in your details and type your signature exactly as you would sign it. This records your acceptance.</p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="signer-name">Full name *</Label>
                        <Input id="signer-name" required maxLength={200} value={form.signerName} onChange={e => setForm(f => ({ ...f, signerName: e.target.value }))} autoComplete="name" />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="signer-email">Email *</Label>
                        <Input id="signer-email" name="email" type="email" autoComplete="email" required maxLength={254} value={form.signerEmail} onChange={e => setForm(f => ({ ...f, signerEmail: e.target.value }))} />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="signer-designation">Designation</Label>
                        <Input id="signer-designation" maxLength={200} value={form.signerDesignation} onChange={e => setForm(f => ({ ...f, signerDesignation: e.target.value }))} />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="signer-company">Company</Label>
                        <Input id="signer-company" maxLength={200} value={form.signerCompany} onChange={e => setForm(f => ({ ...f, signerCompany: e.target.value }))} autoComplete="organization" />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="signer-phone">Phone</Label>
                        <Input id="signer-phone" name="phone" type="tel" autoComplete="tel" maxLength={20} value={form.signerPhone} onChange={e => setForm(f => ({ ...f, signerPhone: e.target.value }))} />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="signer-signature">Typed signature *</Label>
                        <Input id="signer-signature" required maxLength={200} value={form.signatureText} onChange={e => setForm(f => ({ ...f, signatureText: e.target.value }))} placeholder="Type your full name" className="font-medium" />
                      </div>
                    </div>
                    <Checkbox
                      isSelected={form.agreed}
                      onChange={checked => setForm(f => ({ ...f, agreed: checked }))}
                    >
                      <span className="text-sm">I have read and agree to this contract.</span>
                    </Checkbox>
                    <Button type="submit" disabled={!formValid || isPending}>
                      {isPending ? "Signing…" : "Accept & sign contract"}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            ) : null}
          </>
        )
        }
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <PageHeading title="Contracts" description="Contracts sent to you for signature, and the ones you have signed." />

      {isLoading ? (
        <Skeleton className="h-64" />
      ) : error ? (
        <DataLoadError message="Could not load your contracts." onRetry={() => { void mutate() }} />
      ) : awaiting.length === 0 && signed.length === 0 ? (
        <EmptyState message="No contracts yet. Contracts sent for your signature will appear here." />
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-medium">Awaiting your signature</h2>
            {awaiting.length === 0 ? (
              <EmptyState message="Nothing is waiting for your signature right now." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {awaiting.map(contract => (
                  <Card key={contract.$id}>
                    <CardContent className="space-y-3 pt-6">
                      <div className="flex items-start gap-2">
                        <FileSignature className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                        <div className="min-w-0 space-y-1">
                          <p className="font-medium">{contract.title}</p>
                          <p className="text-sm text-muted-foreground">
                            {contract.sentAt ? `Sent ${formatDate(contract.sentAt)}` : `Created ${formatDate(contract.$createdAt)}`}
                            {contract.amount != null ? ` · ${formatWholeRupees(contract.amount)}` : ""}
                          </p>
                        </div>
                      </div>
                      <Badge variant="default">Awaiting signature</Badge>
                      <div>
                        <Button size="sm" onClick={() => setSelectedId(contract.$id)}>Open &amp; sign</Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-medium">Signed</h2>
            {signed.length === 0 ? (
              <EmptyState message="You haven’t signed any contracts yet." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {signed.map(contract => (
                  <Card key={contract.$id}>
                    <CardContent className="space-y-3 pt-6">
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
                        <div className="min-w-0 space-y-1">
                          <p className="font-medium">{contract.title}</p>
                          <p className="text-sm text-muted-foreground">
                            {contract.acceptedAt ? `Signed ${formatDate(contract.acceptedAt)}` : `Sent ${formatDate(contract.sentAt ?? contract.$createdAt)}`}
                            {contract.signerName ? ` by ${contract.signerName}` : ""}
                            {contract.amount != null ? ` · ${formatWholeRupees(contract.amount)}` : ""}
                          </p>
                        </div>
                      </div>
                      <Badge variant="secondary">Signed</Badge>
                      <div>
                        <Button size="sm" variant="outline" onClick={() => setSelectedId(contract.$id)}>View</Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
