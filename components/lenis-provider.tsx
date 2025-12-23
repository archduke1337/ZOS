"use client"

import { type ReactNode, useEffect, useRef, useState } from "react"
import Lenis from "lenis"

export function LenisProvider({ children }: { children: ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null)
  const rafRef = useRef<number | null>(null)
  const [isMounted, setIsMounted] = useState(false)

  // Only run after hydration is complete
  useEffect(() => {
    setIsMounted(true)
  }, [])

  useEffect(() => {
    // Don't initialize Lenis until after hydration
    if (!isMounted) return

    // Create Lenis instance with proper configuration
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 2,
      infinite: false,
      // Prevent Lenis from capturing scroll on specific elements
      prevent: (node) => {
        // Don't apply smooth scroll to elements with data-lenis-prevent
        if (node.hasAttribute && node.hasAttribute('data-lenis-prevent')) {
          return true
        }
        // Don't apply to elements inside modals/dialogs
        if (node.closest && node.closest('[role="dialog"]')) {
          return true
        }
        // Don't apply to scrollable containers
        if (node.closest && node.closest('[data-radix-scroll-area-viewport]')) {
          return true
        }
        return false
      },
    })

    lenisRef.current = lenis

    // Add lenis class to html element (after hydration)
    document.documentElement.classList.add("lenis", "lenis-smooth")

    // Animation frame loop
    function raf(time: number) {
      lenis.raf(time)
      rafRef.current = requestAnimationFrame(raf)
    }

    rafRef.current = requestAnimationFrame(raf)

    return () => {
      // Cancel animation frame
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
      }
      // Destroy lenis
      lenis.destroy()
      // Remove classes
      document.documentElement.classList.remove("lenis", "lenis-smooth")
    }
  }, [isMounted])

  return <>{children}</>
}
