"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { AlertDialog } from "@heroui/react"
import { Button } from "@/components/ui/button"

/**
 * One destructive-action confirmation for the whole app, rendered as a
 * HeroUI AlertDialog by ConfirmProvider (mounted in the root layout).
 *
 * This used to be synchronous `window.confirm`; the dialog version keeps
 * the same single swap point (copy + "cannot be undone" wording live here)
 * but is promise-based, so call sites `await` it. The imperative API is
 * dispatched over a window event so callers do not need context plumbing:
 * `if (!(await confirmDelete("this item"))) return`.
 *
 * Status changes (cancelling an invoice, for example) are not deletions and
 * are confirmed separately where they happen via confirmAction.
 */

type ConfirmOptions = {
  title: string
  body?: string
  confirmLabel: string
  danger: boolean
}

type PendingConfirm = ConfirmOptions & { resolve: (value: boolean) => void }

const CONFIRM_EVENT = "zos-confirm"

let providerMounted = false

function splitTitleBody(message: string): { title: string; body?: string } {
  const idx = message.indexOf("? ")
  if (idx > 0 && idx < 90) return { title: message.slice(0, idx + 1), body: message.slice(idx + 2) }
  return { title: message }
}

function requestConfirm(options: ConfirmOptions): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false)
  if (!providerMounted) return Promise.resolve(window.confirm(options.body ? `${options.title} ${options.body}` : options.title))
  return new Promise<boolean>((resolve) => {
    window.dispatchEvent(new CustomEvent<PendingConfirm>(CONFIRM_EVENT, { detail: { ...options, resolve } }))
  })
}

export function confirmAction(message: string): Promise<boolean> {
  return requestConfirm({ ...splitTitleBody(message), confirmLabel: "Confirm", danger: false })
}

export function confirmDelete(subject: string, detail?: string): Promise<boolean> {
  const body = detail ? `${detail} This cannot be undone.` : "This cannot be undone."
  return requestConfirm({ title: `Delete ${subject}?`, body, confirmLabel: "Delete", danger: true })
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<PendingConfirm | null>(null)
  const queueRef = useRef<PendingConfirm[]>([])

  useEffect(() => {
    providerMounted = true
    const onConfirm = (event: Event) => {
      const item = (event as CustomEvent<PendingConfirm>).detail
      queueRef.current.push(item)
      setActive(prev => prev ?? item)
    }
    window.addEventListener(CONFIRM_EVENT, onConfirm)
    return () => {
      providerMounted = false
      window.removeEventListener(CONFIRM_EVENT, onConfirm)
    }
  }, [])

  const settle = (value: boolean) => {
    setActive(prev => {
      if (!prev) return prev
      prev.resolve(value)
      queueRef.current = queueRef.current.filter(item => item !== prev)
      return queueRef.current[0] ?? null
    })
  }

  return (
    <>
      {children}
      <AlertDialog
        isOpen={active !== null}
        onOpenChange={(open: boolean) => { if (!open) settle(false) }}
      >
        <AlertDialog.Backdrop>
          <AlertDialog.Container>
            <AlertDialog.Dialog>
              <AlertDialog.Header>
                {active?.danger && <AlertDialog.Icon status="danger" />}
                <AlertDialog.Heading>{active?.title}</AlertDialog.Heading>
              </AlertDialog.Header>
              {active?.body && (
                <AlertDialog.Body>
                  <p>{active.body}</p>
                </AlertDialog.Body>
              )}
              <AlertDialog.Footer>
                <Button variant="secondary" autoFocus onPress={() => settle(false)}>Cancel</Button>
                <Button variant={active?.danger ? "destructive" : "default"} onPress={() => settle(true)}>
                  {active?.confirmLabel ?? "Confirm"}
                </Button>
              </AlertDialog.Footer>
            </AlertDialog.Dialog>
          </AlertDialog.Container>
        </AlertDialog.Backdrop>
      </AlertDialog>
    </>
  )
}
