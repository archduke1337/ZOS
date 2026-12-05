"use client"

import * as React from "react"
import { TextArea as HeroTextArea } from "@heroui/react"

import { cn } from "@/lib/utils"

export type TextareaProps = React.ComponentProps<typeof HeroTextArea>

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <HeroTextArea
        ref={ref}
        data-slot="textarea"
        className={cn("min-h-[80px] w-full", className)}
        {...props}
      />
    )
  },
)
Textarea.displayName = "Textarea"

export { Textarea }
