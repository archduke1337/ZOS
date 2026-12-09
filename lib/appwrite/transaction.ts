import "server-only"

import type { createAdminClient } from "./server"
import { AppError, toActionError } from "@/lib/errors"

/** Appwrite OCC abort when a competing transaction committed first. */
export function isTransactionConflict(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "")
  return /transaction has a conflict|conflict/i.test(message)
}

export type DatabasesClient = Awaited<ReturnType<typeof createAdminClient>>["databases"]

/** Abort a transaction from inside the operation and carry a result back out. */
export class TxAbort<T = unknown> extends Error {
  readonly reason: T
  constructor(reason: T) {
    super("Transaction aborted")
    this.reason = reason
  }
}

export async function withTransaction<T>(databases: DatabasesClient, operation: (id: string) => Promise<T>): Promise<T> {
  let transactionId: string | undefined
  try {
    transactionId = (await databases.createTransaction()).$id
    const result = await operation(transactionId)
    await databases.updateTransaction({ transactionId, commit: true })
    return result
  } catch (error) {
    if (transactionId) {
      await databases.updateTransaction({ transactionId, rollback: true }).catch(() => undefined)
    }
    if (error instanceof TxAbort) throw error
    if (isTransactionConflict(error)) {
      throw new AppError("conflict", "This record was just changed by someone else. Refresh the page and try again.", { cause: error })
    }
    throw toActionError(error)
  }
}
