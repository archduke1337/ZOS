"use client"

import type { FormEventHandler, ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

/**
 * The create/edit dialog shell repeated on every list page: header, fields,
 * and a Cancel/submit footer. Supports form-submit handlers
 * (`onSubmit`, button type=submit) and click handlers (`onSubmitClick`).
 */
export function FormDialog({ open, onOpenChange, title, description, pending = false, submitDisabled = false, submitLabel, pendingLabel, onSubmit, onSubmitClick, trigger, children, contentClassName }: {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  title: string
  description?: string
  pending?: boolean
  submitDisabled?: boolean
  submitLabel: string
  pendingLabel?: string
  onSubmit?: FormEventHandler<HTMLFormElement>
  onSubmitClick?: () => void
  trigger?: ReactNode
  children: ReactNode
  contentClassName?: string
}) {
  // While a submit is in flight, every close path (Cancel, Escape, backdrop,
  // X) is inert: a late success must never clobber a form the user reopened.
  function handleOpenChange(open: boolean) {
    if (!open && pending) return
    onOpenChange?.(open)
  }
  const footer = (
    <DialogFooter className="pt-4">
      <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange?.(false)}>Cancel</Button>
      {onSubmit ? (
        <Button type="submit" disabled={pending || submitDisabled}>{pending ? pendingLabel ?? "Saving..." : submitLabel}</Button>
      ) : (
        <Button type="button" onClick={onSubmitClick} disabled={pending || submitDisabled}>{pending ? pendingLabel ?? "Saving..." : submitLabel}</Button>
      )}
    </DialogFooter>
  )
  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger}
      <DialogContent className={contentClassName}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {onSubmit ? (
          <form onSubmit={onSubmit}>
            {children}
            {footer}
          </form>
        ) : (
          <>
            {children}
            {footer}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
