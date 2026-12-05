"use client"

import * as React from "react"
import { ProgressBar } from "@heroui/react"

import { cn } from "@/lib/utils"

function Progress({
  className,
  value,
  ...props
}: React.ComponentProps<typeof ProgressBar> & { value?: number | null }) {
  return (
    <ProgressBar
      data-slot="progress"
      value={value ?? undefined}
      isIndeterminate={value == null}
      className={cn("w-full", className)}
      {...props}
    >
      <ProgressBar.Track>
        <ProgressBar.Fill />
      </ProgressBar.Track>
    </ProgressBar>
  )
}

export { Progress }
