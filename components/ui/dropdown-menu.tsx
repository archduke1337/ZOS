"use client"

import * as React from "react"
import { Dropdown } from "@heroui/react"
import { CheckIcon, CircleIcon } from "lucide-react"

import { cn } from "@/lib/utils"

function DropdownMenu(props: React.ComponentProps<typeof Dropdown>) {
  return <Dropdown data-slot="dropdown-menu" {...props} />
}

function DropdownMenuTrigger({
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof Dropdown.Trigger> & { asChild?: boolean }) {
  if (asChild) {
    return <>{children}</>
  }
  return (
    <Dropdown.Trigger data-slot="dropdown-menu-trigger" {...props}>
      {children}
    </Dropdown.Trigger>
  )
}

type MenuGroup = {
  items: React.ReactNode[]
}

function groupMenuChildren(children: React.ReactNode): MenuGroup[] {
  const groups: MenuGroup[] = [{ items: [] }]

  React.Children.forEach(children, (child) => {
    if (React.isValidElement(child) && child.type === DropdownMenuSeparator) {
      if (groups[groups.length - 1].items.length > 0) {
        groups.push({ items: [] })
      }
      return
    }

    groups[groups.length - 1].items.push(child)
  })

  return groups.filter((group) => group.items.length > 0)
}

function DropdownMenuContent({
  className,
  children,
  align,
  ...props
}: React.ComponentProps<typeof Dropdown.Popover> & {
  align?: "start" | "center" | "end"
}) {
  const groups = React.useMemo(() => groupMenuChildren(children), [children])

  return (
    <Dropdown.Popover
      data-slot="dropdown-menu-content"
      data-lenis-prevent
      placement={align === "end" ? "bottom end" : undefined}
      className={cn("min-w-[8rem]", className)}
      {...props}
    >
      <Dropdown.Menu>
        {groups.map((group, index) => (
          <Dropdown.Section key={index}>{group.items}</Dropdown.Section>
        ))}
      </Dropdown.Menu>
    </Dropdown.Popover>
  )
}

function DropdownMenuGroup({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

type DropdownMenuItemProps = Omit<
  React.ComponentProps<typeof Dropdown.Item>,
  "onAction" | "variant" | "children"
> & {
  inset?: boolean
  variant?: "default" | "destructive"
  asChild?: boolean
  disabled?: boolean
  children?: React.ReactNode
  onClick?: React.MouseEventHandler
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  asChild,
  disabled,
  children,
  onClick,
  ...props
}: DropdownMenuItemProps) {
  const action = onClick ? () => onClick({} as React.MouseEvent) : undefined

  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<{
      href?: string
      className?: string
      children?: React.ReactNode
    }>

    return (
      <Dropdown.Item
        data-inset={inset}
        data-variant={variant}
        href={child.props.href}
        isDisabled={disabled}
        className={cn(
          variant === "destructive" && "text-danger",
          child.props.className,
          className,
        )}
        onAction={action}
      >
        {child.props.children}
      </Dropdown.Item>
    )
  }

  return (
    <Dropdown.Item
      data-slot="dropdown-menu-item"
      data-inset={inset}
      data-variant={variant}
      isDisabled={disabled}
      className={cn(variant === "destructive" && "text-danger", className)}
      onAction={action}
      {...props}
    >
      {children}
    </Dropdown.Item>
  )
}

function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  onCheckedChange,
  ...props
}: Omit<
  React.ComponentProps<typeof Dropdown.Item>,
  "onAction" | "children"
> & {
  checked?: boolean
  onCheckedChange?: (checked: boolean) => void
  children?: React.ReactNode
}) {
  return (
    <Dropdown.Item
      data-slot="dropdown-menu-checkbox-item"
      className={cn("gap-2", className)}
      onAction={() => onCheckedChange?.(!checked)}
      {...props}
    >
      <span className="flex size-4 items-center justify-center">
        {checked && <CheckIcon className="size-4" />}
      </span>
      {children}
    </Dropdown.Item>
  )
}

function DropdownMenuRadioGroup({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof Dropdown.Item>) {
  return (
    <Dropdown.Item
      data-slot="dropdown-menu-radio-item"
      className={cn("gap-2", className)}
      {...props}
    >
      <CircleIcon className="size-2 fill-current" />
      {children as React.ReactNode}
    </Dropdown.Item>
  )
}

function DropdownMenuLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<"div"> & { inset?: boolean }) {
  return (
    <Dropdown.Item
      data-slot="dropdown-menu-label"
      data-inset={inset}
      isDisabled
      className={cn(
        "px-2 py-1.5 text-sm font-medium text-muted-foreground",
        className,
      )}
      {...(props as object)}
    />
  )
}

function DropdownMenuSeparator({ className }: { className?: string }) {
  return <div className={cn("hidden", className)} />
}

function DropdownMenuShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn(
        "text-muted-foreground ml-auto text-xs tracking-widest",
        className,
      )}
      {...props}
    />
  )
}

function DropdownMenuSub({
  children,
}: {
  children?: React.ReactNode
}) {
  return <>{children}</>
}

function DropdownMenuSubTrigger({
  children,
}: {
  children?: React.ReactNode
}) {
  return <>{children}</>
}

function DropdownMenuSubContent({
  children,
}: {
  children?: React.ReactNode
  className?: string
}) {
  return <>{children}</>
}

function DropdownMenuPortal({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
}
