import { NextResponse } from "next/server"
import { workspaceSlot } from "@/lib/workspaces/resources"
import type { NextRequest } from "next/server"

// Routes that require authentication
const protectedRoutes = [
  "/access",
  "/dashboard",
  "/clients",
  "/projects",
  "/tasks",
  "/milestones",
  "/time-logs",
  "/team",
  "/services",
  "/quotes",
  "/invoices",
  "/budgets",
  "/expenses",
  "/documents",
  "/case-studies",
  "/reports",
  "/activity",
  "/profile",
  "/portal",
  "/organizations",
  "/templates",
  "/contracts",
  "/settings",
  "/timeline",
]

function appwriteConnectSrc(): string {
  const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || ""
  try {
    const origin = new URL(endpoint).origin
    return `${origin} ${origin.replace(/^http/, "ws")}`
  } catch {
    return ""
  }
}

/**
 * Per-request CSP with a script nonce. Next stamps the `x-nonce` request
 * header value onto its own script tags; `'strict-dynamic'` then trusts
 * scripts those load, so no 'unsafe-inline' is needed for scripts. Styles
 * keep 'unsafe-inline' because HeroUI/React Aria emit inline styles.
 */
function contentSecurityPolicy(nonce: string): string {
  const connectSrc = appwriteConnectSrc()
  return [
    "default-src 'self'",
    `script-src 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self'${connectSrc ? ` ${connectSrc}` : ""}`,
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join("; ")
}

function withSecurityHeaders(request: NextRequest): NextResponse {
  const nonce = crypto.randomUUID()
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("x-nonce", nonce)
  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set("Content-Security-Policy", contentSecurityPolicy(nonce))
  return response
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  try {
    workspaceSlot(request.headers.get("host") ?? "", process.env.ZOS_WORKSPACE_DOMAIN)
  } catch {
    return new NextResponse("Workspace not found", { status: 404 })
  }

  // Presence-only UX gate (real session validation happens in server
  // actions/guards); a forged value buys a redirect to a login wall, nothing more.
  const sessionCookie = request.cookies.get("zocav-session")
  const isAuthenticated = !!sessionCookie?.value

  // Allow home page for everyone
  if (pathname === "/") {
    return withSecurityHeaders(request)
  }

  // Check if trying to access a protected route without auth
  const isProtectedRoute = protectedRoutes.some((route) =>
    pathname === route || pathname.startsWith(`${route}/`)
  )

  if (isProtectedRoute && !isAuthenticated) {
    const loginUrl = new URL("/login", request.url)
    loginUrl.searchParams.set("redirect", pathname)
    return NextResponse.redirect(loginUrl)
  }

  return withSecurityHeaders(request)
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public files (assets)
     */
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.svg$|.*\\.jpg$|.*\\.webp$).*)",
  ],
}
