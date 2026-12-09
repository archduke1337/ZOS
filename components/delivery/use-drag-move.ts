"use client"

import { useState, useTransition } from "react"
import { useToast } from "@/hooks/use-toast"
import { toastActionError } from "@/lib/ui/action-error"

/**
 * Board drag-and-drop shared by the projects, tasks and team boards:
 * track the dragged item, accept drops, ignore no-op drops, run the move
 * in a transition and toast the server's message on failure.
 */
export function useDragMove<T, K>(options: {
  onMove: (item: T, target: K) => Promise<void>
  isCurrent: (item: T, target: K) => boolean
  disabled?: boolean
  failureTitle: string
}) {
  const [dragged, setDragged] = useState<T | null>(null)
  const { toast } = useToast()
  const [, startTransition] = useTransition()

  function handleDragStart(event: React.DragEvent, item: T) {
    setDragged(item)
    event.dataTransfer.effectAllowed = "move"
    event.dataTransfer.setData("text/plain", String((item as { $id?: string })?.$id ?? item))
  }

  function handleDragOver(event: React.DragEvent) {
    event.preventDefault()
    event.dataTransfer.dropEffect = "move"
  }

  function clearDragged() {
    setDragged(null)
  }

  function handleDrop(event: React.DragEvent, target: K) {
    event.preventDefault()
    const item = dragged
    setDragged(null)
    if (!item || options.disabled || options.isCurrent(item, target)) return
    startTransition(async () => {
      try {
        await options.onMove(item, target)
      } catch (error) {
        toastActionError(toast, error, options.failureTitle, options.failureTitle)
      }
    })
  }

  return { dragged, handleDragStart, handleDragOver, handleDrop, clearDragged }
}
