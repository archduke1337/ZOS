"use client"

import * as React from "react"
import { ScrollShadow } from "@heroui/react"

import { cn } from "@/lib/utils"

function ScrollArea({
  className,
  children,
  ...props
}: React.ComponentProps<typeof ScrollShadow>) {
  return (
    <ScrollShadow
      data-slot="scroll-area"
      className={cn("relative", className)}
      {...props}
    >
      {children}
    </ScrollShadow>
  )
}

function ScrollBar() {
  return null
}

export { ScrollArea, ScrollBar }
