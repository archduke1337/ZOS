"use client"

import * as React from "react"
import { Toast as HeroToast } from "@heroui/react"

const ToastProvider = HeroToast.Provider
const ToastViewport = () => null
const Toast = HeroToast
const ToastTitle = HeroToast.Title
const ToastDescription = HeroToast.Description
const ToastClose = HeroToast.CloseButton
const ToastAction = HeroToast.ActionButton

type ToastProps = React.ComponentProps<typeof HeroToast>

type ToastActionElement = React.ReactElement

export {
  type ToastProps,
  type ToastActionElement,
  ToastProvider,
  ToastViewport,
  Toast,
  ToastTitle,
  ToastDescription,
  ToastClose,
  ToastAction,
}
