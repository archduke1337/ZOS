import type { ReactNode } from "react"
import Link from "next/link"

export function AccountPage({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr]">
      <header className="border-b px-5 py-5 sm:px-10">
        <Link href="/" className="font-semibold tracking-tight">ZOS</Link>
      </header>
      <main className="grid place-items-center px-5 py-12">{children}</main>
    </div>
  )
}
