import type React from "react"
import type { Metadata, Viewport } from "next"
import { Analytics } from "@vercel/analytics/next"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { AuthProvider } from "@/components/auth/auth-provider"
import { Toaster } from "@/components/ui/toaster"
import { ErrorBoundary } from "@/components/error-boundary"
import { DataErrorProvider } from "@/components/data-error-provider"
import { ConfirmProvider } from "@/lib/ui/confirm"
import { DeploymentUpdateHandler } from "@/components/deployment-update-handler"

export const metadata: Metadata = {
  referrer: "no-referrer",
  title: "ZOS · Agency management",
  description: "Manage client projects, team delivery and billing with ZOS by Zocav Studios.",
  openGraph: {
    title: "ZOS · Agency management",
    description: "Manage client projects, team delivery and billing with ZOS by Zocav Studios.",
    siteName: "ZOS",
    type: "website",
  },
}

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#101010" }],
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased">
        <ErrorBoundary>
          <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
              <DataErrorProvider>
                <AuthProvider><ConfirmProvider>{children}</ConfirmProvider></AuthProvider>
              </DataErrorProvider>
            <Toaster />
            <DeploymentUpdateHandler />
          </ThemeProvider>
        </ErrorBoundary>
        {/* Vendor beacon only where it can work: off Vercel the insights
            endpoint is unreachable and CSP blocks it anyway. */}
        {process.env.VERCEL ? <Analytics /> : null}
      </body>
    </html>
  )
}

