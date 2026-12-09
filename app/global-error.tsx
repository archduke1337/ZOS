"use client"

import { useEffect } from "react"

/**
 * Last-resort boundary for failures in the root layout itself, which
 * `app/error.tsx` cannot catch. Must render its own `<html>`/`<body>` and
 * cannot rely on the app stylesheet, so styling is inline.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[app] unhandled root error", error)
  }, [error])

  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0 }}>
        <main
          style={{
            display: "flex",
            minHeight: "100dvh",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "16px",
            padding: "0 24px",
            textAlign: "center",
          }}
        >
          <h1 style={{ fontSize: "30px", fontWeight: 600, margin: 0 }}>Something went wrong</h1>
          <p style={{ maxWidth: "448px", color: "#737373", margin: 0 }}>
            The page could not finish loading. Your data was not changed by this.
          </p>
          {error.digest && (
            <p style={{ fontFamily: "monospace", fontSize: "12px", color: "#737373", margin: 0 }}>
              Reference: {error.digest}
            </p>
          )}
          <button
            onClick={reset}
            style={{
              borderRadius: "6px",
              border: "1px solid #111827",
              background: "#111827",
              color: "#fff",
              padding: "8px 16px",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  )
}
