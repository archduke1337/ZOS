"use client"

import type React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import { usePortalClient } from "@/hooks/use-data"
import { signOut } from "@/lib/appwrite/auth-actions"
import { useState } from "react"
import { isActiveNavPath } from "@/lib/utils"
import { mutate as globalSWRMutate } from "swr"
import {
  LayoutDashboard,
  FolderKanban,
  Receipt,
  FileText,
  FileSignature,
  LogOut,
  UserRound,
} from "lucide-react"

const portalNav = [
  { name: "Overview", href: "/portal", icon: LayoutDashboard },
  { name: "Projects", href: "/portal/projects", icon: FolderKanban },
  { name: "Invoices", href: "/portal/invoices", icon: Receipt },
  { name: "Quotes", href: "/portal/quotes", icon: FileText },
  { name: "Contracts", href: "/portal/contracts", icon: FileSignature },
  { name: "Account", href: "/portal/account", icon: UserRound },
]

export function PortalLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { client } = usePortalClient()

  const [signingOut, setSigningOut] = useState(false)
  const handleSignOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    await globalSWRMutate(() => true, undefined, { revalidate: false })
    await signOut()
  }

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-50 border-b bg-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="flex h-14 items-center justify-between gap-3">
            <Link href="/portal" className="flex min-w-0 items-center gap-2 font-semibold">
              {/* eslint-disable-next-line @next/next/no-img-element -- fixed brand asset, square logo */}
              <img src="/logo.png" alt="" className="h-9 w-9 shrink-0 rounded-md object-contain" />
              <span className="truncate">{client?.name ?? "Client portal"}</span>
            </Link>
            <Button variant="ghost" size="sm" disabled={signingOut} onClick={handleSignOut}>
              <LogOut className="size-4" aria-hidden /> Sign out
            </Button>
          </div>
          <nav aria-label="Client portal navigation" className="flex gap-1 overflow-x-auto pb-2">
            {portalNav.map(({ name, href, icon: Icon }) => (
              <Button asChild key={href} variant={isActiveNavPath(pathname, href) ? "secondary" : "ghost"} size="sm" className="shrink-0">
                <Link href={href} aria-current={isActiveNavPath(pathname, href) ? "page" : undefined}>
                  <Icon className="hidden size-4 sm:block" aria-hidden /> {name}
                </Link>
              </Button>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-9">{children}</main>
    </div>
  )
}
