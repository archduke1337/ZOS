/**
 * One way to turn a thrown server-action error into toast copy.
 *
 * Server actions throw `AppError` with precise, user-safe messages (e.g.
 * "Payment exceeds the remaining invoice balance."). Pages used to discard
 * those behind bare `catch {}` blocks and generic copy, so the rules built
 * server-side were invisible when they fired.
 */
export function actionErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

type ToastInput = { title: string; description?: string; variant?: "destructive" }

/** `actionErrorMessage` plus the destructive error toast most handlers end with. */
export function toastActionError(toast: (input: ToastInput) => void, error: unknown, fallback: string, title = "Error") {
  toast({ title, description: actionErrorMessage(error, fallback), variant: "destructive" })
}
