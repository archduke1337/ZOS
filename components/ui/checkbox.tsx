"use client"

import * as React from "react"
import { Checkbox as HeroCheckbox } from "@heroui/react"

import { cn } from "@/lib/utils"

type CheckboxProps = Omit<
  React.ComponentProps<typeof HeroCheckbox>,
  "isSelected" | "onChange"
> & {
  checked?: boolean | "indeterminate"
  onCheckedChange?: (checked: boolean) => void
}

function Checkbox({
  className,
  checked,
  onCheckedChange,
  ...props
}: CheckboxProps) {
  return (
    <HeroCheckbox
      data-slot="checkbox"
      isSelected={checked === true}
      isIndeterminate={checked === "indeterminate"}
      onChange={(isSelected) => onCheckedChange?.(isSelected)}
      className={cn(className)}
      {...props}
    >
      <HeroCheckbox.Content>
        <HeroCheckbox.Control>
          <HeroCheckbox.Indicator />
        </HeroCheckbox.Control>
      </HeroCheckbox.Content>
    </HeroCheckbox>
  )
}

export { Checkbox }
