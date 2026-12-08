"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { formatCurrency } from "@/lib/finance/money"
import { buildUpiDeepLink, isValidUpiId } from "@/lib/payments/upi"
import type { CreatedPaymentLink, GatewayProviderId, PublicPaymentProvider } from "@/lib/payments/types"
import { Check, Copy, CreditCard, Smartphone } from "lucide-react"

/** POST an Easebuzz hosted form the same-origin way a browser redirect would. */
function submitEasebuzzForm(link: Extract<CreatedPaymentLink, { provider: "easebuzz" }>) {
  const form = document.createElement("form")
  form.method = "POST"
  form.action = link.url
  for (const [name, value] of Object.entries(link.fields)) {
    const input = document.createElement("input")
    input.type = "hidden"
    input.name = name
    input.value = value
    form.appendChild(input)
  }
  document.body.appendChild(form)
  form.submit()
  form.remove()
}

export function PaymentOptions({ invoiceNumber, amount, upiId, providers, showUnconfigured = false, onCreateLink }: {
  invoiceNumber: string
  amount: number
  upiId?: string | null
  providers: PublicPaymentProvider[]
  /** Staff see disconnected gateways labelled; clients only see what works. */
  showUnconfigured?: boolean
  onCreateLink?: (provider: GatewayProviderId) => Promise<CreatedPaymentLink>
}) {
  const [pendingProvider, setPendingProvider] = useState<GatewayProviderId | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [, startTransition] = useTransition()

  const gateways = providers.filter(p => p.id !== "upi" && (p.configured || showUnconfigured))
  const upiDeepLink = upiId && isValidUpiId(upiId) ? buildUpiDeepLink({ upiId, amount, invoiceNumber }) : null

  function pay(provider: GatewayProviderId) {
    if (!onCreateLink) return
    setError(null)
    setPendingProvider(provider)
    startTransition(async () => {
      try {
        const link = await onCreateLink(provider)
        if (link.provider === "razorpay") {
          window.open(link.url, "_blank", "noopener,noreferrer")
        } else if (link.provider === "easebuzz") {
          submitEasebuzzForm(link)
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "The payment link could not be created.")
      } finally {
        setPendingProvider(null)
      }
    })
  }

  async function copyUpiId() {
    if (!upiId) return
    try {
      await navigator.clipboard.writeText(upiId)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  if (!upiDeepLink && gateways.length === 0) return null

  return (
    <div className="space-y-2 border-t pt-3">
      <p className="text-sm font-medium">Pay {formatCurrency(amount)}</p>
      <div className="flex flex-wrap gap-2">
        {upiDeepLink && (
          <>
            <Button size="sm" asChild>
              <a href={upiDeepLink}>
                <Smartphone className="h-4 w-4 mr-2" aria-hidden="true" />
                Pay with UPI app
              </a>
            </Button>
            <Button size="sm" variant="outline" onClick={copyUpiId} aria-label="Copy UPI ID">
              {copied ? <Check className="h-4 w-4 mr-2" aria-hidden="true" /> : <Copy className="h-4 w-4 mr-2" aria-hidden="true" />}
              {copied ? "Copied" : upiId}
            </Button>
          </>
        )}
        {gateways.map(provider => (
          <Button
            key={provider.id}
            size="sm"
            variant="outline"
            disabled={!provider.configured || pendingProvider !== null}
            onClick={() => pay(provider.id as GatewayProviderId)}
          >
            <CreditCard className="h-4 w-4 mr-2" aria-hidden="true" />
            {pendingProvider === provider.id ? "Creating link…" : `Pay with ${provider.name}`}
            {!provider.configured && (
              <Badge variant="secondary" className="ml-2">Not configured</Badge>
            )}
          </Button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
