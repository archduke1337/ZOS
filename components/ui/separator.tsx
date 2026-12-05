"use client"

import * as React from "react"
import { Separator as HeroSeparator } from "@heroui/react"

import { cn } from "@/lib/utils"

function Separator({
  className,
  orientation = "horizontal",
  decorative = true,
  ...props
}: React.ComponentProps<typeof HeroSeparator> & {
  decorative?: boolean
}) {
  return (
    <HeroSeparator
      data-slot="separator"
      orientation={orientation}
      isDecorative={decorative}
      className={cn(className)}
      {...props}
    />
  )
}

export { Separator }
