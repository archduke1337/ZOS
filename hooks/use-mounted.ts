"use client"

import { useSyncExternalStore } from "react"

const subscribe = () => () => {}

/** Hydration-safe mounted flag without setState-in-effect. */
export function useMounted(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
}
