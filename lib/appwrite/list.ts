import "server-only"

import { Query } from "node-appwrite"
import { workspaceDatabaseId } from "@/lib/workspaces/current"
import { plainAppwriteData } from "./plain-data"
import type { DatabasesClient } from "./transaction"

const COLLECTION_PAGE_SIZE = 100

/** Read every matching row (cursor-paginated), normalised to plain data. */
export async function listAllDocuments<T>(
  databases: DatabasesClient,
  collectionId: string,
  queries: string[] = [],
  transactionId?: string,
): Promise<T[]> {
  const documents: T[] = []
  let cursor: string | undefined
  const databaseId = await workspaceDatabaseId()
  do {
    const page = await databases.listRows({
      databaseId,
      tableId: collectionId,
      queries: [...queries, Query.limit(COLLECTION_PAGE_SIZE), ...(cursor ? [Query.cursorAfter(cursor)] : [])],
      transactionId,
      total: false,
    })
    documents.push(...(page.rows as unknown as T[]))
    cursor = page.rows.length === COLLECTION_PAGE_SIZE ? page.rows.at(-1)?.$id : undefined
  } while (cursor)
  return plainAppwriteData(documents)
}
