/**
 * Shared error contract for server actions.
 *
 * Actions throw `AppError` for expected failures (auth, validation, conflicts)
 * so callers can distinguish them from infrastructure failures. Anything
 * unexpected is logged with context and reported as a generic `unavailable`
 * error, so Appwrite internals never leak to the browser.
 */

export type AppErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "invalid"
  | "not_found"
  | "conflict"
  | "unavailable"

const DEFAULT_MESSAGES: Record<AppErrorCode, string> = {
  unauthenticated: "Your session has expired. Please sign in again.",
  forbidden: "You do not have permission to do that.",
  invalid: "That request was not valid.",
  not_found: "The requested record no longer exists.",
  conflict: "That record already exists.",
  unavailable: "Something went wrong. Please try again.",
}

export class AppError extends Error {
  readonly code: AppErrorCode

  constructor(code: AppErrorCode, message?: string, options?: { cause?: unknown }) {
    super(message ?? DEFAULT_MESSAGES[code], options)
    this.name = "AppError"
    this.code = code
  }
}

function appwriteCode(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === "number" ? code : undefined
}

export function isNotFoundError(error: unknown): boolean {
  return appwriteCode(error) === 404
}

/**
 * Normalize anything thrown in a server action into an AppError.
 * Existing AppErrors are returned untouched so guards keep their meaning.
 */
export function toActionError(error: unknown, context?: string): AppError {
  if (error instanceof AppError) return error

  const code = appwriteCode(error)
  if (code === 401) return new AppError("unauthenticated", undefined, { cause: error })
  if (code === 403) return new AppError("forbidden", undefined, { cause: error })
  if (code === 404) return new AppError("not_found", undefined, { cause: error })
  if (code === 409) return new AppError("conflict", undefined, { cause: error })

  console.error(`[action] ${context ?? "unexpected failure"}`, error)
  return new AppError("unavailable", undefined, { cause: error })
}
