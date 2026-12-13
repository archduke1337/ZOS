"use client"

import * as React from "react"
import { Table as HeroTable } from "@heroui/react"

import { cn } from "@/lib/utils"

const TableSectionContext = React.createContext<"header" | "body" | null>(null)

function Table({
  className,
  children,
  "aria-label": ariaLabel,
  ...props
}: React.ComponentProps<typeof HeroTable.Content>) {
  return (
    <HeroTable data-slot="table" className={cn("w-full", className)}>
      <HeroTable.ScrollContainer>
        {/* RAC grids require an accessible name; callers may pass their own. */}
        <HeroTable.Content aria-label={ariaLabel ?? "Data table"} {...props}>{children}</HeroTable.Content>
      </HeroTable.ScrollContainer>
    </HeroTable>
  )
}

function TableHeader({
  className,
  children,
  ...props
}: React.ComponentProps<typeof HeroTable.Header>) {
  return (
    <HeroTable.Header
      data-slot="table-header"
      className={cn(className)}
      {...props}
    >
      <TableSectionContext.Provider value="header">
        {children as React.ReactNode}
      </TableSectionContext.Provider>
    </HeroTable.Header>
  )
}

function TableBody({
  className,
  children,
  ...props
}: React.ComponentProps<typeof HeroTable.Body>) {
  return (
    <HeroTable.Body data-slot="table-body" className={cn(className)} {...props}>
      <TableSectionContext.Provider value="body">
        {children as React.ReactNode}
      </TableSectionContext.Provider>
    </HeroTable.Body>
  )
}

function TableFooter({
  className,
  ...props
}: React.ComponentProps<typeof HeroTable.Footer>) {
  return (
    <HeroTable.Footer
      data-slot="table-footer"
      className={cn(className)}
      {...props}
    />
  )
}

function TableRow({
  className,
  children,
  ...props
}: React.ComponentProps<typeof HeroTable.Row>) {
  const section = React.useContext(TableSectionContext)

  if (section === "header") {
    return <>{children}</>
  }

  return (
    <HeroTable.Row data-slot="table-row" className={cn(className)} {...props}>
      {children}
    </HeroTable.Row>
  )
}

function TableHead({
  className,
  id,
  ...props
}: React.ComponentProps<typeof HeroTable.Column>) {
  const generatedId = React.useId()

  return (
    <HeroTable.Column
      data-slot="table-head"
      id={id ?? generatedId}
      className={cn(className)}
      {...props}
    />
  )
}

function TableCell({
  className,
  ...props
}: React.ComponentProps<typeof HeroTable.Cell>) {
  return (
    <HeroTable.Cell data-slot="table-cell" className={cn("tabular-nums", className)} {...props} />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("text-muted-foreground mt-4 text-sm", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
