import type { ReactNode } from "react"
import Link from "next/link"

export function AccountPage({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr]">
      <header className="border-b px-5 py-5 sm:px-10">
        <Link href="/" className="inline-flex items-center gap-2 font-semibold tracking-tight">
          {/* eslint-disable-next-line @next/next/no-img-element -- fixed brand asset, square logo */}
          <img src="/logo.png" alt="" className="h-9 w-9 rounded-md object-contain" />
          ZOS
        </Link>
      </header>
      <main className="grid place-items-center px-5 py-12">{children}</main>
    </div>
  )
}
