"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn, isActiveNavPath } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import {
  LayoutDashboard,
  FolderKanban,
  CalendarDays,
  FileSignature,
  LayoutTemplate,
  Settings as SettingsIcon,
  Users,
  UsersRound,
  FileText,
  Receipt,
  Wallet,
  BarChart3,
  Activity,
  Menu,
  ChevronLeft,
  CheckSquare,
  Flag,
  Clock,
  File,
  Briefcase,
  BookOpen,
  DollarSign,
} from "lucide-react"

// Ordered by daily workflow: glance the workspace → deliver work →
// win business → money. Projects flow project → milestone → task.
const navigation = [
  { label: "Workspace", items: [
    { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
    { name: "Team", href: "/team", icon: UsersRound },
    { name: "Activity", href: "/activity", icon: Activity },
    { name: "Reports", href: "/reports", icon: BarChart3 },
    { name: "Settings", href: "/settings", icon: SettingsIcon },
  ] },
  { label: "Delivery", items: [
    { name: "Projects", href: "/projects", icon: FolderKanban },
    { name: "Milestones", href: "/milestones", icon: Flag },
    { name: "Tasks", href: "/tasks", icon: CheckSquare },
    { name: "Time logs", href: "/time-logs", icon: Clock },
    { name: "Timeline", href: "/timeline", icon: CalendarDays },
    { name: "Documents", href: "/documents", icon: File },
  ] },
  { label: "Business", items: [
    { name: "Clients", href: "/clients", icon: Users },
    { name: "Quotes", href: "/quotes", icon: FileText },
    { name: "Contracts", href: "/contracts", icon: FileSignature },
    { name: "Services", href: "/services", icon: Briefcase },
    { name: "Case studies", href: "/case-studies", icon: BookOpen },
    { name: "Templates", href: "/templates", icon: LayoutTemplate },
  ] },
  { label: "Finance", items: [
    { name: "Invoices", href: "/invoices", icon: Receipt },
    { name: "Budgets", href: "/budgets", icon: DollarSign },
    { name: "Expenses", href: "/expenses", icon: Wallet },
  ] },
]

function Navigation({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname()
  return (
    <nav aria-label="Workspace navigation" className="space-y-4 px-2 py-4">
      {navigation.map(({ label, items }) => (
        <div key={label} role="group" aria-label={label} className="space-y-0.5">
          {!collapsed && <p aria-hidden className="px-3 pb-1 text-xs font-medium text-muted-foreground">{label}</p>}
          {items.map(({ name, href, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={isActiveNavPath(pathname, href) ? "page" : undefined}
              title={collapsed ? name : undefined}
              className={cn("flex min-h-11 items-center gap-3 rounded-md px-3 text-sm hover:bg-sidebar-accent focus-visible:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-9",
                isActiveNavPath(pathname, href) && "bg-sidebar-accent font-semibold", collapsed && "justify-center")}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span className={collapsed ? "sr-only" : undefined}>{name}</span>
            </Link>
          ))}
        </div>
      ))}
    </nav>
  )
}

interface SidebarProps {
  collapsed: boolean
  onToggle: () => void
}

export function Sidebar({ collapsed, onToggle, workspaceName }: SidebarProps & { workspaceName: string }) {
  return (
    <aside className={cn("hidden shrink-0 flex-col border-r bg-sidebar md:flex", collapsed ? "w-14" : "w-56")}>
      <div className="flex h-16 items-center justify-between gap-1 border-b px-2">
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2 px-2" aria-label={workspaceName}>
          {/* eslint-disable-next-line @next/next/no-img-element -- fixed brand asset, square logo */}
          <img src="/logo.png" alt="" className="h-9 w-9 shrink-0 rounded-md object-contain" />
          {!collapsed && <span className="truncate font-semibold">{workspaceName}</span>}
        </Link>
        <Button variant="ghost" size="icon" onClick={onToggle} aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}>
          <ChevronLeft className={cn("size-4", collapsed && "rotate-180")} />
        </Button>
      </div>
      <ScrollArea className="min-h-0 flex-1"><Navigation collapsed={collapsed} /></ScrollArea>
    </aside>
  )
}

export function MobileSidebar({ workspaceName }: { workspaceName: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open workspace navigation"><Menu className="size-5" /></Button>
      </SheetTrigger>
      <SheetContent side="left" className="flex w-64 flex-col bg-sidebar p-0">
        <SheetTitle className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- fixed brand asset, square logo */}
          <img src="/logo.png" alt="" className="h-9 w-9 rounded-md object-contain" />
          <span className="truncate">{workspaceName}</span>
        </SheetTitle>
        <ScrollArea className="min-h-0 flex-1"><Navigation onNavigate={() => setOpen(false)} /></ScrollArea>
      </SheetContent>
    </Sheet>
  )
}
