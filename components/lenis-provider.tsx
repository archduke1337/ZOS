"use client"

import { type ReactNode, useEffect, useRef } from "react"
import Lenis from "lenis"

export function LenisProvider({ children }: { children: ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null)

  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 2,
      infinite: false,
    })

    lenisRef.current = lenis

    // Add lenis class to html element
    document.documentElement.classList.add("lenis", "lenis-smooth")

    function raf(time: number) {
      lenis.raf(time)
      requestAnimationFrame(raf)
    }

    requestAnimationFrame(raf)

      // Store lenis instance globally for external access
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ; (window as any).__lenis = lenis

    return () => {
      lenis.destroy()
      document.documentElement.classList.remove("lenis", "lenis-smooth")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (window as any).__lenis
    }
  }, [])

  return <>{children}</>
}

