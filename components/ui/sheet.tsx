"use client"

import * as React from "react"
import { Drawer } from "@heroui/react"

import { cn } from "@/lib/utils"

function Sheet({
  open,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof Drawer> & {
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  return (
    <Drawer
      data-slot="sheet"
      isOpen={open}
      onOpenChange={onOpenChange}
      {...props}
    />
  )
}

function SheetTrigger({
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof Drawer.Trigger> & { asChild?: boolean }) {
  if (asChild) {
    return <>{children}</>
  }
  return (
    <Drawer.Trigger data-slot="sheet-trigger" {...props}>
      {children}
    </Drawer.Trigger>
  )
}

function SheetClose({
  children,
  ...props
}: React.ComponentProps<typeof Drawer.CloseTrigger>) {
  return <Drawer.CloseTrigger {...props}>{children}</Drawer.CloseTrigger>
}

function SheetContent({
  className,
  children,
  side = "right",
  ...props
}: React.ComponentProps<typeof Drawer.Content> & {
  side?: "top" | "right" | "bottom" | "left"
}) {
  return (
    <Drawer.Backdrop data-slot="sheet-portal">
      <Drawer.Content
        data-slot="sheet-content"
        placement={side}
        className={cn(className)}
        {...props}
      >
        <Drawer.Dialog aria-label="Sheet" className="h-full overflow-y-auto">
          {children as React.ReactNode}
          <Drawer.CloseTrigger />
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1.5 p-4", className)}
      {...props}
    />
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  )
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof Drawer.Heading>) {
  return (
    <Drawer.Heading
      data-slot="sheet-title"
      className={cn("text-foreground font-semibold", className)}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="sheet-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
