"use client"

import { useCallback, useEffect, useState } from "react"
import { ShieldCheck, ShieldAlert } from "lucide-react"
import { confirmMfaEnrollment, disableMfa, getMfaStatus, startMfaEnrollment, type MfaStatus } from "@/lib/appwrite/auth-actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { AuthErrorBanner } from "./auth-error-banner"
import { confirmAction } from "@/lib/ui/confirm"

/**
 * Two-factor (TOTP) enrollment for the signed-in account. Requires MFA to
 * be enabled for the Appwrite project (Console → Auth → MFA); when it is
 * not, every step fails with that explanation instead of half-working.
 */
export function MfaSettings() {
  const [status, setStatus] = useState<MfaStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [enrollSecret, setEnrollSecret] = useState<{ secret: string; uri: string } | null>(null)
  const [otp, setOtp] = useState("")
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)

  const refresh = useCallback(async () => {
    const result = await getMfaStatus()
    if (result.success && result.status) {
      setStatus(result.status)
      setError(null)
    } else {
      setError(result.error ?? "Could not load two-factor settings.")
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const result = await getMfaStatus().catch(() => null)
      if (cancelled || !result) return
      if (result.success && result.status) setStatus(result.status)
      else setError(result.error ?? "Could not load two-factor settings.")
    })()
    return () => { cancelled = true }
  }, [])

  async function start() {
    setPending(true)
    setError(null)
    try {
      const result = await startMfaEnrollment()
      if (result.success && result.secret && result.uri) {
        setEnrollSecret({ secret: result.secret, uri: result.uri })
      } else {
        setError(result.error ?? "Could not start two-factor setup.")
      }
    } catch {
      setError("Could not start two-factor setup. Try again.")
    } finally {
      setPending(false)
    }
  }

  async function confirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append("otp", otp.trim())
      const result = await confirmMfaEnrollment(formData)
      if (result.success) {
        setEnrollSecret(null)
        setOtp("")
        setRecoveryCodes(result.recoveryCodes ?? [])
        void refresh()
      } else {
        setError(result.error ?? "That code is not valid.")
      }
    } catch {
      setError("Could not confirm two-factor setup. Try again.")
    } finally {
      setPending(false)
    }
  }

  async function disable() {
    if (!(await confirmAction("Turn off two-factor authentication? Sign-in will only need your password again."))) return
    setPending(true)
    setError(null)
    try {
      const result = await disableMfa()
      if (result.success) {
        void refresh()
      } else {
        setError(result.error ?? "Could not turn off two-factor.")
      }
    } catch {
      setError("Could not turn off two-factor. Try again.")
    } finally {
      setPending(false)
    }
  }

  const enabled = status?.enabled === true

  return (
    <div className="space-y-4">
      <AuthErrorBanner error={error} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm">
          {enabled ? <ShieldCheck className="h-4 w-4 text-primary" aria-hidden /> : <ShieldAlert className="h-4 w-4 text-muted-foreground" aria-hidden />}
          Two-factor authentication is {enabled ? "on" : "off"}.
        </p>
        <Badge variant={enabled ? "default" : "secondary"}>{enabled ? "Enabled" : "Disabled"}</Badge>
      </div>

      {recoveryCodes && (
        <div role="status" className="space-y-2 rounded-lg border border-warning/50 bg-warning/10 p-4">
          <p className="text-sm font-medium">Save these recovery codes now — they are shown only once.</p>
          <ul className="grid grid-cols-2 gap-1 font-mono text-xs sm:grid-cols-3">
            {recoveryCodes.map(code => <li key={code}>{code}</li>)}
          </ul>
          <Button type="button" size="sm" variant="outline" onClick={() => setRecoveryCodes(null)}>I have saved them</Button>
        </div>
      )}

      {enrollSecret ? (
        <form onSubmit={confirm} className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Add this secret to your authenticator app (or scan the otpauth URI below), then enter the 6-digit code it shows.
          </p>
          <div className="space-y-1">
            <Label htmlFor="mfa-secret">Secret</Label>
            <Input id="mfa-secret" readOnly value={enrollSecret.secret} className="font-mono" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="mfa-uri">otpauth URI</Label>
            <Input id="mfa-uri" readOnly value={enrollSecret.uri} className="font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="mfa-otp">Verification code</Label>
            <Input id="mfa-otp" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={event => setOtp(event.target.value)} placeholder="123456" />
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending || otp.trim().length < 6}>{pending ? "Confirming..." : "Confirm and enable"}</Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => { setEnrollSecret(null); setOtp("") }}>Cancel</Button>
          </div>
        </form>
      ) : enabled ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">You will be asked for an authenticator code after entering your password.</p>
          <Button type="button" variant="outline" disabled={pending} onClick={() => void disable()}>
            Turn off two-factor
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Add an authenticator app so sign-in needs your password plus a rotating code.</p>
          <Button type="button" disabled={pending} onClick={() => void start()}>
            {pending ? "Starting..." : "Set up authenticator app"}
          </Button>
        </div>
      )}
    </div>
  )
}
