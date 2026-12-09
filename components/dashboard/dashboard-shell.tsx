"use client"

import type React from "react"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { AlertTriangle } from "lucide-react"
import { Sidebar } from "./sidebar"
import { Header } from "./header"
import { useAuth } from "@/components/auth/auth-provider"
import { Button } from "@/components/ui/button"

export function DashboardShell({ children, workspaceName }: { children: React.ReactNode; workspaceName: string }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const { user } = useAuth()
  const pathname = usePathname()
  const mustChangePassword = user?.mustChangePassword === true && pathname !== "/profile"

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <Sidebar workspaceName={workspaceName} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed(!sidebarCollapsed)} />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header workspaceName={workspaceName} />
        <main
          className="min-w-0 flex-1 overflow-auto px-4 py-6 md:px-8 md:py-9"
        >
          {mustChangePassword && (
            <div role="alert" className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-warning/50 bg-warning/10 p-4 text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              <p className="flex-1">You are using a temporary password. Change it now to secure your account.</p>
              <Button asChild size="sm"><Link href="/profile">Change password</Link></Button>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  )
}
