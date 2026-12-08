"use client"

import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { SelectField } from "@/components/ui/select"
import { actionErrorMessage } from "@/lib/ui/action-error"

export function BoardChangeDialog<T extends string>({ title, itemName, label, options, onApply, onClose }: {
  title: string
  itemName: string
  label: string
  options: { value: T; label: string }[]
  onApply: (value: T) => Promise<void>
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [value, setValue] = useState("")

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const option = options.find(option => option.value === value)
    if (busy || !option) return
    setError("")
    setBusy(true)
    try {
      await onApply(option.value)
      onClose()
    } catch (error) {
      setError(actionErrorMessage(error, "The change could not be saved. Try again."))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
      <DialogContent showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{itemName}</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <SelectField label={label} options={options} value={value} onValueChange={setValue} isDisabled={busy} isRequired />
          {error && <p role="alert" className="text-sm">{error}</p>}
          <DialogFooter>
            <Button variant="outline" type="button" disabled={busy} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!value || busy}>{busy ? "Saving…" : "Save change"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
