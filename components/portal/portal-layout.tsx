"use client"

import type React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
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
  const router = useRouter()
  const { client } = usePortalClient()

  const handleSignOut = async () => {
    await signOut()
    router.push("/login")
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
          <Link href="/portal" className="font-bold text-lg">
            Zocav <span className="text-muted-foreground text-sm font-normal">Portal</span>
          </Link>

          <nav className="flex items-center gap-1 ml-6">
            {portalNav.map((item) => {
              const isActive = pathname === item.href || (item.href !== "/portal" && pathname.startsWith(item.href))
              return (
                <Link key={item.href} href={item.href}>
                  <Button
                    variant={isActive ? "secondary" : "ghost"}
                    size="sm"
                    className="gap-2"
                  >
                    <item.icon className="h-4 w-4" />
                    <span className="hidden sm:inline">{item.name}</span>
                  </Button>
                </Link>
              )
            })}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            {client && (
              <span className="text-sm text-muted-foreground hidden md:inline">
                {client.name}
              </span>
            )}
            <Button variant="ghost" size="sm" onClick={handleSignOut}>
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
