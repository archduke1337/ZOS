"use client"

import * as React from "react"
import { Button as HeroButton, buttonVariants as heroButtonVariants } from "@heroui/react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva("", {
  variants: {
    variant: {
      default: "",
      destructive: "",
      outline: "",
      secondary: "",
      ghost: "",
      link: "underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-sm",
    },
    size: {
      default: "",
      sm: "",
      lg: "",
      icon: "",
      "icon-sm": "",
      "icon-lg": "",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
})

const variantMap = {
  default: "primary",
  destructive: "danger",
  outline: "outline",
  secondary: "secondary",
  ghost: "ghost",
  link: "ghost",
} as const

const sizeMap = {
  default: "md",
  sm: "sm",
  lg: "lg",
  icon: "md",
  "icon-sm": "sm",
  "icon-lg": "lg",
} as const

type ButtonProps = Omit<
  React.ComponentProps<typeof HeroButton>,
  "variant" | "size" | "isDisabled"
> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    disabled?: boolean
  }

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const resolvedVariant = variant ?? "default"
  const resolvedSize = size ?? "default"

  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<{ className?: string }>
    return React.cloneElement(child, {
      className: cn(
        heroButtonVariants({
          variant: variantMap[resolvedVariant],
          size: sizeMap[resolvedSize],
          isIconOnly: resolvedSize.startsWith("icon"),
        }),
        resolvedVariant === "link" && "underline-offset-4 hover:underline",
        "max-md:min-h-11",
        child.props.className,
        className,
      ),
    })
  }

  return (
    <HeroButton
      data-slot="button"
      variant={variantMap[resolvedVariant]}
      size={sizeMap[resolvedSize]}
      isIconOnly={resolvedSize.startsWith("icon")}
      isDisabled={disabled}
      // Touch targets: below md every button meets the 44px minimum;
      // desktop keeps HeroUI's dense heights. Callers can still override.
      className={cn("max-md:min-h-11", className)}
      {...props}
    >
      {children}
    </HeroButton>
  )
}

export { Button, buttonVariants }
