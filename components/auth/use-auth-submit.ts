"use client"

import { useState } from "react"

type AuthAction = (formData: FormData) => Promise<{ success: boolean; error?: string }>

/**
 * Submit plumbing shared by the auth forms: build the FormData payload,
 * run the server action, surface its message or hand off on success.
 */
export function useAuthSubmit(action: AuthAction, fallback: string, onSuccess: () => void) {
  const [error, setError] = useState<string | null>(null)

  async function submit(build: (formData: FormData) => void) {
    setError(null)
    const formData = new FormData()
    build(formData)
    const result = await action(formData)
    if (result.success) onSuccess()
    else setError(result.error || fallback)
  }

  return { error, setError, submit }
}
