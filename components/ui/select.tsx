"use client"

import * as React from "react"
import { ListBox, Select as HeroSelect } from "@heroui/react"

import { Label } from "./label"
import { cn } from "@/lib/utils"

type SelectProps = React.ComponentProps<typeof HeroSelect> & {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
}

function Select({
  value,
  defaultValue,
  onValueChange,
  ...props
}: SelectProps) {
  const selectedKey = value === "" ? null : value

  return (
    <HeroSelect
      data-slot="select"
      selectedKey={selectedKey}
      defaultSelectedKey={defaultValue}
      onSelectionChange={(key) => onValueChange?.(key == null ? "" : String(key))}
      {...props}
    />
  )
}

function SelectGroup({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

function SelectValue({
  className,
  placeholder,
  children,
  ...props
}: Omit<React.ComponentProps<typeof HeroSelect.Value>, "children"> & {
  placeholder?: string
  children?: React.ReactNode
}) {
  return (
    <HeroSelect.Value
      data-slot="select-value"
      className={cn(className)}
      {...props}
    >
      {(renderProps: unknown): React.ReactNode => {
        const { isPlaceholder, defaultChildren } = renderProps as {
          isPlaceholder?: boolean
          defaultChildren?: React.ReactNode
        }
        if (children) return children
        if (isPlaceholder) {
          return placeholder ?? defaultChildren
        }
        return defaultChildren
      }}
    </HeroSelect.Value>
  )
}

function SelectTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof HeroSelect.Trigger>) {
  return (
    <HeroSelect.Trigger
      data-slot="select-trigger"
      className={cn("min-w-[8rem] justify-between", className)}
      {...props}
    >
      {children as React.ReactNode}
      <HeroSelect.Indicator />
    </HeroSelect.Trigger>
  )
}

function SelectContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof HeroSelect.Popover>) {
  return (
    <HeroSelect.Popover
      data-slot="select-content"
      data-lenis-prevent
      className={cn("min-w-[8rem]", className)}
      {...props}
    >
      <ListBox>{children}</ListBox>
    </HeroSelect.Popover>
  )
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="select-label"
      className={cn("text-muted-foreground px-2 py-1.5 text-xs", className)}
      {...props}
    />
  )
}

function SelectItem({
  className,
  children,
  value,
  ...props
}: React.ComponentProps<typeof ListBox.Item> & { value: string }) {
  return (
    <ListBox.Item
      data-slot="select-item"
      id={value}
      textValue={typeof children === "string" ? children : undefined}
      className={cn(className)}
      {...props}
    >
      {children as React.ReactNode}
      <ListBox.ItemIndicator />
    </ListBox.Item>
  )
}

function SelectSeparator() {
  return null
}

function SelectScrollUpButton() {
  return null
}

function SelectScrollDownButton() {
  return null
}

/** Sentinel key for "no selection" options that need an explicit item. */
export const NONE_SELECT_VALUE = "none"

export function NoneSelectItem({ children = "None" }: { children?: React.ReactNode }) {
  return <SelectItem value={NONE_SELECT_VALUE}>{children}</SelectItem>
}

export function SelectField({ label, options, ...props }: SelectProps & {
  label: string
  options: { value: string; label: string }[]
}) {
  return (
    <Select className="w-full" {...props}>
      <Label>{label}</Label>
      <SelectTrigger className="w-full"><SelectValue placeholder="Select an option" /></SelectTrigger>
      <SelectContent>
        {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
