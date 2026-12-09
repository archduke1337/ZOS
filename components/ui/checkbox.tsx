"use client"

import * as React from "react"
import { Checkbox as HeroCheckbox } from "@heroui/react"

import { cn } from "@/lib/utils"

type CheckboxProps = Omit<React.ComponentProps<typeof HeroCheckbox.Root>, "children"> & {
  children?: React.ReactNode
}

/**
 * HeroUI Checkbox with the standard anatomy pre-assembled: children become
 * the clickable label content next to the control. `isSelected`/`onChange`
 * (boolean) follow HeroUI controlled semantics; pass `aria-label` when the
 * checkbox has no visible label (table row selection).
 */
function Checkbox({ className, children, ...props }: CheckboxProps) {
  return (
    <HeroCheckbox
      data-slot="checkbox"
      // RAC Table provides a slot context ({selection}) to everything inside
      // rows/cells; without an explicit opt-out, CheckboxField's slot lookup
      // throws ("A slot prop is required") and the whole page crashes into
      // the error boundary. Callers can still override with their own slot.
      slot={null}
      className={cn(className)}
      {...props}
    >
      <HeroCheckbox.Content>
        <HeroCheckbox.Control>
          <HeroCheckbox.Indicator />
        </HeroCheckbox.Control>
        {children}
      </HeroCheckbox.Content>
    </HeroCheckbox>
  )
}

export { Checkbox }
export type { CheckboxProps }
