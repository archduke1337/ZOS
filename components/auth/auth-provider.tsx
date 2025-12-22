"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Models.User<Models.Preferences> | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = async () => {
    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 5000)

      const account = getAccount()
      const currentUser = await account.get()

      clearTimeout(timeoutId)
      setUser(currentUser)
    } catch (error: any) {
      // These are normal when users aren't logged in on public pages
      const is401Error = error?.code === 401 || error?.status === 401
      const isUnauthorized = error?.type === "general_unauthorized_scope"
      const isAborted = error?.message?.includes("aborted") || error?.name === "AbortError"
      const isFetchError = error?.message?.includes("Failed to fetch")

      // Only log truly unexpected errors
      if (!is401Error && !isUnauthorized && !isAborted && !isFetchError) {
        console.error("[v0] Unexpected auth error:", error)
      }

      setUser(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  return <AuthContext.Provider value={{ user, loading, refresh }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
