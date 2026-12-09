import "server-only"

import type { createAdminClient } from "./server"
import { toActionError } from "@/lib/errors"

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
    throw error instanceof TxAbort ? error : toActionError(error)
  }
}
