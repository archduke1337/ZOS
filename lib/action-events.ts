import "server-only"
import { AppError, type AppErrorCode } from "@/lib/errors"

type Action = "sign_in" | "password_reset" | "record_payment" | "delete_payment"
type Outcome = "success" | AppErrorCode

export function logActionEvent(action: Action, startedAt: number, outcome: Outcome) {
  console.info(JSON.stringify({ event: "zos_action", action, outcome, durationMs: Math.round(performance.now() - startedAt) }))
}

export async function recordAction<T>(action: Action, operation: () => Promise<T>): Promise<T> {
  const startedAt = performance.now()
  try {
    const result = await operation()
    logActionEvent(action, startedAt, "success")
    return result
  } catch (error) {
    logActionEvent(action, startedAt, error instanceof AppError ? error.code : "unavailable")
    throw error
  }
}
