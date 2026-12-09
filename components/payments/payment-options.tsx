"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { formatCurrency } from "@/lib/finance/money"
import type { CreatedPaymentLink, GatewayProviderId, PublicPaymentProvider } from "@/lib/payments/types"
import { CreditCard } from "lucide-react"

export function PaymentOptions({ amount, providers, showUnconfigured = false, onCreateLink }: {
  amount: number
  providers: PublicPaymentProvider[]
  /** Staff see disconnected gateways labelled; clients only see what works. */
  showUnconfigured?: boolean
  onCreateLink?: (provider: GatewayProviderId) => Promise<CreatedPaymentLink>
}) {
  const [pendingProvider, setPendingProvider] = useState<GatewayProviderId | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const gateways = providers.filter(p => p.configured || showUnconfigured)

  function pay(provider: GatewayProviderId) {
    if (!onCreateLink) return
    setError(null)
    setPendingProvider(provider)
    startTransition(async () => {
      try {
        const link = await onCreateLink(provider)
        window.open(link.url, "_blank", "noopener,noreferrer")
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "The payment link could not be created.")
      } finally {
        setPendingProvider(null)
      }
    })
  }

  if (gateways.length === 0) return null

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
