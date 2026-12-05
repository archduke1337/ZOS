"use client"

import type React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import { usePortalClient } from "@/hooks/use-data"
import { signOut } from "@/lib/appwrite/auth-actions"
import {
  LayoutDashboard,
  FolderKanban,
  Receipt,
  FileText,
  LogOut,
} from "lucide-react"

const portalNav = [
  { name: "Overview", href: "/portal", icon: LayoutDashboard },
  { name: "Projects", href: "/portal/projects", icon: FolderKanban },
  { name: "Invoices", href: "/portal/invoices", icon: Receipt },
  { name: "Quotes", href: "/portal/quotes", icon: FileText },
]

export function PortalLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { client } = usePortalClient()

  const handleSignOut = async () => {
    await signOut()
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
          <Link href="/portal" className="font-bold text-lg">
            ZOS <span className="text-muted-foreground text-sm font-normal">Portal</span>
          </Link>

          <nav className="flex items-center gap-1 ml-6">
            {portalNav.map((item) => {
              const isActive = pathname === item.href || (item.href !== "/portal" && pathname.startsWith(item.href))
              return (
                <Button asChild key={item.href}
                    variant={isActive ? "secondary" : "ghost"}
                    size="sm"
                    className="gap-2"
                  >
                    <Link href={item.href} aria-label={item.name} aria-current={isActive ? "page" : undefined}>
                    <item.icon className="h-4 w-4" />
                    <span className="hidden sm:inline">{item.name}</span>
                    </Link>
                  </Button>
              )
            })}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            {client && (
              <span className="text-sm text-muted-foreground hidden md:inline">
                {client.name}
              </span>
            )}
            <Button variant="ghost" size="sm" aria-label="Sign out" onClick={handleSignOut}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="mx-auto max-w-7xl p-4 md:p-6">
        {children}
      </main>
    </div>
  )
}
