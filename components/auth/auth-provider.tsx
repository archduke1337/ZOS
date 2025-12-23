"use client"

import { createContext, useContext, useEffect, useState, useCallback, useRef, type ReactNode } from "react"
import { getCurrentUserAction } from "@/lib/appwrite/auth-actions"
import type { Models } from "appwrite"

interface AuthContextType {
  user: Models.User<Models.Preferences> | null
  loading: boolean
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  refresh: async () => { },
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Models.User<Models.Preferences> | null>(null)
  const [loading, setLoading] = useState(true)
  const initializingRef = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const result = await getCurrentUserAction()
      if (result.success && result.user) {
        setUser(result.user)
      } else {
        setUser(null)
      }
    } catch {
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  // Initialize user on mount only
  useEffect(() => {
    if (initializingRef.current) return
    initializingRef.current = true
    refresh()
  }, [refresh])

  return <AuthContext.Provider value={{ user, loading, refresh }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
