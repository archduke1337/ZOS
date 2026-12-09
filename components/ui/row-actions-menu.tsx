"use client"

import type { ReactNode } from "react"
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

/**
 * The "⋯" row-actions menu repeated on every list table. Extra items
 * (View, Mark Paid, separators) pass through `children` before Edit/Delete.
 */
export function RowActionsMenu({ label, onEdit, onDelete, children }: {
  label: string
  onEdit?: () => void
  onDelete?: () => void
  children?: ReactNode
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={label}><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {children}
        {onEdit && <DropdownMenuItem onClick={onEdit}><Pencil className="h-4 w-4 mr-2" />Edit</DropdownMenuItem>}
        {onDelete && <DropdownMenuItem className="text-destructive" onClick={onDelete}><Trash2 className="h-4 w-4 mr-2" />Delete</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
