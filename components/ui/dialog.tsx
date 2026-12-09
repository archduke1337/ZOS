"use client"

import * as React from "react"
import { Modal } from "@heroui/react"

import { cn } from "@/lib/utils"

const DialogStateContext = React.createContext<{
  open?: boolean
  onOpenChange?: (open: boolean) => void
}>({})

function Dialog({
  open,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof Modal> & {
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  return (
    <DialogStateContext.Provider value={{ open, onOpenChange }}>
      <Modal data-slot="dialog" isOpen={open} onOpenChange={onOpenChange} {...props} />
    </DialogStateContext.Provider>
  )
}

function DialogTrigger({
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof Modal.Trigger> & { asChild?: boolean }) {
  if (asChild) {
    return <>{children}</>
  }
  return (
    <Modal.Trigger data-slot="dialog-trigger" {...props}>
      {children}
    </Modal.Trigger>
  )
}

function DialogPortal({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof Modal.Backdrop>) {
  return (
    <Modal.Backdrop
      data-slot="dialog-overlay"
      className={cn(className)}
      {...props}
    />
  )
}

function DialogClose({
  children,
  ...props
}: React.ComponentProps<typeof Modal.CloseTrigger>) {
  return <Modal.CloseTrigger {...props}>{children}</Modal.CloseTrigger>
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: React.ComponentProps<typeof Modal.Dialog> & {
  showCloseButton?: boolean
}) {
  const { open, onOpenChange } = React.useContext(DialogStateContext)
  return (
    <Modal.Backdrop isOpen={open} onOpenChange={onOpenChange} data-slot="dialog-portal" data-lenis-prevent>
      {/* scroll="inside": HeroUI caps the dialog at the viewport height and
          makes Modal.Body the internal scroll region. Without a Body the
          content simply overflows the popup on small screens and the
          footer/submit button becomes unreachable. DialogHeader/Footer
          stick inside the Body scrollport (see their components). */}
      <Modal.Container scroll="inside" className={cn("sm:max-w-lg", className)}>
        <Modal.Dialog data-slot="dialog-content" {...props}>
          {/* Neutralize Body's inherited text styles: dialog content carries
              its own typography, Body is only the scroll region here. */}
          <Modal.Body className="text-base leading-normal text-foreground">{children as React.ReactNode}</Modal.Body>
          {showCloseButton && <Modal.CloseTrigger />}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("sticky top-0 z-10 flex flex-col gap-2 bg-popover pb-3 text-center sm:text-left", className)}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "sticky bottom-0 z-10 flex flex-col-reverse gap-2 bg-popover pt-3 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof Modal.Heading>) {
  return (
    <Modal.Heading
      data-slot="dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="dialog-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
