"use client"

import { useState } from "react"
import { actionErrorMessage, reloadOnceForStaleDeployment } from "@/lib/ui/action-error"

type AuthActionResult = { success: boolean; error?: string; mfaRequired?: boolean; pendingFactor?: string }
type AuthAction = (formData: FormData) => Promise<AuthActionResult>

/**
 * Submit plumbing shared by the auth forms: build the FormData payload,
 * run the server action, surface its message or hand off on success.
 * A thrown action (stale deployment hash, network, masked prod error)
 * must never escape: before this guard, a rejected sign-in left the
 * submit button spinning forever with no feedback.
 */
export function useAuthSubmit(action: AuthAction, fallback: string, onSuccess: () => void, onResult?: (result: AuthActionResult) => void) {
  const [error, setError] = useState<string | null>(null)

  async function submit(build: (formData: FormData) => void) {
    setError(null)
    const formData = new FormData()
    build(formData)
    try {
      const result = await action(formData)
      if (result.success) onSuccess()
      else {
        onResult?.(result)
        // MFA step has no error text by design; the form swaps to the OTP step.
        if (!result.mfaRequired) setError(result.error || fallback)
      }
    } catch (error) {
      if (!reloadOnceForStaleDeployment(error)) setError(actionErrorMessage(error, fallback))
    }
  }

  return { error, setError, submit }
}
