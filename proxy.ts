import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

// Routes that require authentication
const protectedRoutes = [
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
]

// Routes that should redirect to dashboard if authenticated
const authRoutes = ["/login", "/signup"]

// Public routes accessible to everyone
const publicRoutes = ["/"]

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Get session cookie (check both possible names)
  const sessionCookie = request.cookies.get("appwrite-session") || request.cookies.get("zocav-session")
  const isAuthenticated = !!sessionCookie?.value

  // Allow home page for everyone
  if (pathname === "/") {
    return NextResponse.next()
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

  // Redirect authenticated users away from auth pages
  const isAuthRoute = authRoutes.some((route) => pathname === route)

  if (isAuthRoute && isAuthenticated) {
    return NextResponse.redirect(new URL("/dashboard", request.url))
  }

  return NextResponse.next()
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
