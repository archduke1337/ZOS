"use client"

import { useAuth } from "@/components/auth/auth-provider"
import { isAdminRole } from "@/lib/auth/capabilities"
import { AlertTriangle } from "lucide-react"

/**
 * Money writes are administrator-only server-side (`requireFinanceWrite`).
 * Members can still read finance screens, but every write used to fail late
 * with a forbidden toast; this makes the boundary visible up front. The
 * server remains the enforcement point — this only explains it.
 */
export function FinanceReadOnlyNotice() {
  const { user } = useAuth()
  if (!user?.role || isAdminRole(user.role)) return null

  return (
    <div role="status" className="flex items-start gap-2 rounded-lg border border-warning/50 bg-warning/10 p-4 text-sm">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
      <p>
        <span className="font-medium">View only:</span> only workspace administrators can create or change
        quotes, invoices, payments, budgets, and installments. Ask an administrator to make changes here.
      </p>
    </div>
  )
}
