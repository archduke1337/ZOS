"use client"

import type * as React from "react"

import { toast as heroToast } from "@heroui/react"

type ToastVariant = "default" | "destructive"

type ToastInput = {
  title?: React.ReactNode
  description?: React.ReactNode
  variant?: ToastVariant
  action?: React.ReactNode
}

const TOAST_LIMIT = 1

function toHeroOptions(props: ToastInput) {
  return {
    description: props.description,
    variant: (props.variant === "destructive" ? "danger" : "default") as
      | "default"
      | "danger",
  }
}

function toast(props: ToastInput) {
  const id = heroToast(props.title ?? props.description ?? "", toHeroOptions(props))

  return {
    id,
    dismiss: () => heroToast.close(id),
    update: (next: ToastInput) => {
      heroToast.update(id, next.title ?? next.description ?? "", toHeroOptions(next))
    },
  }
}

function useToast() {
  return {
    toasts: [] as ToastInput[],
    toast,
    dismiss: (toastId?: string) => {
      if (toastId) {
        heroToast.close(toastId)
      } else {
        heroToast.clear()
      }
    },
  }
}

export { useToast, toast, TOAST_LIMIT }
