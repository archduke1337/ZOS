"use client"

import type React from "react"

import { useState } from "react"
import { Sidebar } from "./sidebar"
import { Header } from "./header"

export function DashboardShell({ children, workspaceName }: { children: React.ReactNode; workspaceName: string }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <Sidebar workspaceName={workspaceName} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed(!sidebarCollapsed)} />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header workspaceName={workspaceName} />
        <main
          className="min-w-0 flex-1 overflow-auto px-4 py-6 md:px-8 md:py-9"
        >
          {children}
        </main>
      </div>
    </div>
  )
}
