"use client"

import * as React from "react"
import { Tooltip as HeroTooltip } from "@heroui/react"

import { cn } from "@/lib/utils"

function TooltipProvider({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

function Tooltip(props: React.ComponentProps<typeof HeroTooltip>) {
  return <HeroTooltip data-slot="tooltip" {...props} />
}

function TooltipTrigger({
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof HeroTooltip.Trigger> & { asChild?: boolean }) {
  void asChild
  return (
    <HeroTooltip.Trigger data-slot="tooltip-trigger" {...props}>
      {children}
    </HeroTooltip.Trigger>
  )
}

function TooltipContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof HeroTooltip.Content>) {
  return (
    <HeroTooltip.Content
      data-slot="tooltip-content"
      showArrow
      className={cn("text-xs", className)}
      {...props}
    >
      {children}
    </HeroTooltip.Content>
  )
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
