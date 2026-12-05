import * as React from "react"
import { Chip, chipVariants as heroChipVariants } from "@heroui/react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva("", {
  variants: {
    variant: {
      default: "",
      secondary: "",
      destructive: "",
      outline: "",
    },
  },
  defaultVariants: {
    variant: "default",
  },
})

const badgeColorMap = {
  default: "accent",
  secondary: "default",
  destructive: "danger",
  outline: "default",
} as const

const badgeVariantMap = {
  default: "primary",
  secondary: "secondary",
  destructive: "soft",
  outline: "tertiary",
} as const

type BadgeProps = Omit<React.ComponentProps<typeof Chip>, "color" | "variant"> &
  VariantProps<typeof badgeVariants> & {
    asChild?: boolean
  }

function Badge({
  className,
  variant = "default",
  asChild = false,
  children,
  ...props
}: BadgeProps) {
  const resolvedVariant = variant ?? "default"

  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<{ className?: string }>
    return React.cloneElement(child, {
      className: cn(
        heroChipVariants({
          color: badgeColorMap[resolvedVariant],
          variant: badgeVariantMap[resolvedVariant],
        }),
        child.props.className,
      ),
    })
  }

  return (
    <Chip
      data-slot="badge"
      color={badgeColorMap[resolvedVariant]}
      variant={badgeVariantMap[resolvedVariant]}
      className={cn(className)}
      {...props}
    >
      {children}
    </Chip>
  )
}

export { Badge, badgeVariants }
