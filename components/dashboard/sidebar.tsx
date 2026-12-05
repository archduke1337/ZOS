"use client"

import { useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import {
  LayoutDashboard,
  FolderKanban,
  Users,
  UsersRound,
  FileText,
  Receipt,
  Wallet,
  BarChart3,
  Activity,
  Menu,
  ChevronLeft,
  User,
  CheckSquare,
  Flag,
  Clock,
  File,
  Briefcase,
  BookOpen,
  DollarSign,
} from "lucide-react"

const navItems = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Projects", href: "/projects", icon: FolderKanban },
  { name: "Tasks", href: "/tasks", icon: CheckSquare },
  { name: "Milestones", href: "/milestones", icon: Flag },
  { name: "Time Logs", href: "/time-logs", icon: Clock },
  { name: "Clients", href: "/clients", icon: Users },
  { name: "Team", href: "/team", icon: UsersRound },
  { name: "Services", href: "/services", icon: Briefcase },
  { name: "Quotes", href: "/quotes", icon: FileText },
  { name: "Invoices", href: "/invoices", icon: Receipt },
  { name: "Budgets", href: "/budgets", icon: DollarSign },
  { name: "Expenses", href: "/expenses", icon: Wallet },
  { name: "Documents", href: "/documents", icon: File },
  { name: "Case Studies", href: "/case-studies", icon: BookOpen },
  { name: "Reports", href: "/reports", icon: BarChart3 },
  { name: "Activity Log", href: "/activity", icon: Activity },
  { name: "Profile", href: "/profile", icon: User },
]

interface SidebarProps {
  collapsed: boolean
  onToggle: () => void
}

export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const pathname = usePathname()

  return (
    <aside
      className={cn(
        "hidden md:flex flex-col border-r border-border bg-sidebar transition-all duration-300",
        collapsed ? "w-16" : "w-64",
      )}
    >
      <div className="flex h-16 items-center justify-between px-4 border-b border-sidebar-border">
        {!collapsed && (
          <Link href="/" className="flex items-center gap-2">
            <Image src="/logo.png" alt="Zocav" width={32} height={32} className="h-8 w-8" />
            <span className="text-xl font-bold text-sidebar-foreground">Zocav</span>
          </Link>
        )}
        {collapsed && <Image src="/logo.png" alt="Zocav" width={32} height={32} className="h-8 w-8 mx-auto" />}
        <Button variant="ghost" size="icon" onClick={onToggle} className={cn("h-8 w-8", collapsed && "hidden")}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
      </div>

      <ScrollArea className="flex-1 py-4">
        <nav className="flex flex-col gap-1 px-2">
          {navItems.map((item) => {
            const isActive = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-primary"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  collapsed && "justify-center px-2",
                )}
              >
                <item.icon className={cn("h-5 w-5 flex-shrink-0", isActive && "text-primary")} />
                {!collapsed && <span>{item.name}</span>}
              </Link>
            )
          })}
        </nav>
      </ScrollArea>

      {collapsed && (
        <div className="p-2 border-t border-sidebar-border">
          <Button variant="ghost" size="icon" onClick={onToggle} className="w-full h-8">
            <ChevronLeft className="h-4 w-4 rotate-180" />
          </Button>
        </div>
      )}
    </aside>
  )
}

export function MobileSidebar() {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden">
          <Menu className="h-5 w-5" />
          <span className="sr-only">Toggle menu</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-64 p-0 bg-sidebar">
        <div className="flex h-16 items-center px-4 border-b border-sidebar-border">
          <Link href="/" className="flex items-center gap-2" onClick={() => setOpen(false)}>
            <Image src="/logo.png" alt="Zocav" width={32} height={32} className="h-8 w-8" />
            <span className="text-xl font-bold text-sidebar-foreground">Zocav</span>
          </Link>
        </div>
        <ScrollArea className="flex-1 py-4">
          <nav className="flex flex-col gap-1 px-2">
            {navItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-primary"
                      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  )}
                >
                  <item.icon className={cn("h-5 w-5", isActive && "text-primary")} />
                  <span>{item.name}</span>
                </Link>
              )
            })}
          </nav>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  )
}
