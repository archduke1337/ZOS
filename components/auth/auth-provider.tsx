"use client"

import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react"
import { usePathname } from "next/navigation"
import { getAccount } from "@/lib/appwrite/client"
import type { Models } from "appwrite"

interface AuthContextType {
  user: Models.User<Models.Preferences> | null
  loading: boolean
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  refresh: async () => {},
})

const publicRoutes = ["/", "/login", "/signup"]

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Models.User<Models.Preferences> | null>(null)
  const [loading, setLoading] = useState(true)
  const pathname = usePathname()

  const refresh = useCallback(async () => {
    const isPublicRoute = publicRoutes.some((route) => pathname === route || pathname.startsWith(route))

    if (isPublicRoute) {
      setUser(null)
      setLoading(false)
      return
    }

    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 5000)

      const account = getAccount()
      const currentUser = await account.get()

      clearTimeout(timeoutId)
      setUser(currentUser)
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") {
        // Silent fail for authentication errors
      }
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [pathname])

  useEffect(() => {
    refresh()
  }, [refresh])

  return <AuthContext.Provider value={{ user, loading, refresh }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
