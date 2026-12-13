"use client"

import { actionErrorMessage, reloadOnceForStaleDeployment } from "@/lib/ui/action-error"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { formatCurrency } from "@/lib/finance/money"
import type { CreatedPaymentLink, GatewayProviderId, PublicPaymentProvider } from "@/lib/payments/types"
import { Check, Copy, CreditCard, ExternalLink, MessageCircle } from "lucide-react"

function whatsappNumber(raw: string | null | undefined): string | null {
  if (!raw) return null
  const digits = raw.replace(/\D/g, "")
  if (/^\d{10}$/.test(digits)) return `91${digits}`
  if (/^91\d{10}$/.test(digits)) return digits
  return digits.length >= 10 ? digits : null
}

export function PaymentOptions({ amount, providers, showUnconfigured = false, onCreateLink, invoiceNumber, sharePhone, shareName, autoOpen = true, ctaLabel, createdHint }: {
  amount: number
  providers: PublicPaymentProvider[]
  /** Staff see disconnected gateways labelled; clients only see what works. */
  showUnconfigured?: boolean
  onCreateLink?: (provider: GatewayProviderId) => Promise<CreatedPaymentLink>
  /** Used only to compose the staff WhatsApp share text. */
  invoiceNumber?: string
  sharePhone?: string | null
  shareName?: string | null
  /** Portal: open the checkout for the payer. Staff: only create + share the link. */
  autoOpen?: boolean
  /** Button label override (staff sends a link instead of paying). */
  ctaLabel?: string
  /** Note shown under a created link (e.g. that Razorpay auto-notified the client). */
  createdHint?: string
}) {
  const [pendingProvider, setPendingProvider] = useState<GatewayProviderId | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [createdLink, setCreatedLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [, startTransition] = useTransition()

  const gateways = providers.filter(p => p.configured || showUnconfigured)

  function pay(provider: GatewayProviderId) {
    if (!onCreateLink) return
    setError(null)
    setCreatedLink(null)
    setPendingProvider(provider)
    startTransition(async () => {
      try {
        const link = await onCreateLink(provider)
        setCreatedLink(link.url)
        if (!autoOpen) return
        // The link is created by an async server action, so by the time we
        // get here the click's transient activation may be gone and popup
        // blockers swallow window.open. The created link stays on screen
        // with an explicit open button either way.
        const opened = window.open(link.url, "_blank", "noopener,noreferrer")
        if (!opened) setError("Your browser blocked the payment popup. Use “Open payment page” below.")
      } catch (cause) {
        if (!reloadOnceForStaleDeployment(cause)) setError(actionErrorMessage(cause, "The payment link could not be created."))
      } finally {
        setPendingProvider(null)
      }
    })
  }

  async function copyLink() {
    if (!createdLink) return
    try {
      await navigator.clipboard.writeText(createdLink)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  if (gateways.length === 0) return null

  const waNumber = whatsappNumber(sharePhone)
  const waHref = createdLink && waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(`Hi${shareName ? ` ${shareName}` : ""} — here is your payment link${invoiceNumber ? ` for invoice ${invoiceNumber}` : ""}: ${createdLink}`)}`
    : null

  return (
    <div className="space-y-2 border-t pt-3">
      <p className="text-sm font-medium">Pay {formatCurrency(amount)}</p>
      <div className="flex flex-wrap gap-2">
        {gateways.map(provider => (
          <Button
            key={provider.id}
            size="sm"
            variant="outline"
            disabled={!provider.configured || pendingProvider !== null}
            onClick={() => pay(provider.id)}
          >
            <CreditCard className="h-4 w-4 mr-2" aria-hidden="true" />
            {pendingProvider === provider.id ? "Creating link…" : ctaLabel ?? `Pay with ${provider.name}`}
            {!provider.configured && (
              <Badge variant="secondary" className="ml-2">Not configured</Badge>
            )}
          </Button>
        ))}
      </div>
      {createdLink && createdHint && (
        <p role="status" className="text-sm text-muted-foreground">{createdHint}</p>
      )}
      {createdLink && (
        <div className="flex flex-wrap items-center gap-2">
          <code className="max-w-full truncate rounded bg-muted-bg px-2 py-1 text-xs">{createdLink}</code>
          <Button size="sm" asChild>
            <a href={createdLink} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4 mr-1" aria-hidden="true" />
              Open payment page
            </a>
          </Button>
          <Button size="sm" variant="outline" onClick={copyLink}>
            {copied ? <Check className="h-4 w-4 mr-1" aria-hidden="true" /> : <Copy className="h-4 w-4 mr-1" aria-hidden="true" />}
            {copied ? "Copied" : "Copy link"}
          </Button>
          {waHref && (
            <Button size="sm" variant="outline" asChild>
              <a href={waHref} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="h-4 w-4 mr-1" aria-hidden="true" />
                WhatsApp
              </a>
            </Button>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
