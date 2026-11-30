/**
 * Backfill: activities.projectId
 * ==============================
 * Fills `projectId` on existing activity documents by resolving each activity's
 * target (task, invoice, quotation, expense, milestone, budget, team, or time
 * log) to its project. Activities that already have a project, or whose target
 * no longer exists / has no project, are left untouched.
 *
 * Usage:
 *   npm run backfill:activity-projects -- --dry-run   # preview counts
 *   npm run backfill:activity-projects                # apply updates
 *
 * Run the schema migration first:
 *   npm run migrate:activity-projects
 *
 * Notes:
 * - Idempotent: re-running only touches activities still missing projectId.
 * - Updates set `$updatedAt` on the affected activity documents.
 * - The scan pages through all activities ordered by `$id`, so it is O(total
 *   activities), not just the unattributed ones.
 */

import { Client, Databases, Query } from "node-appwrite";
import * as dotenv from "dotenv";
import * as path from "path";
import {
  resolveActivityProjectId,
  type ActivityProjectContext,
} from "../lib/appwrite/activity-project";
import type { ActivityTargetType } from "../lib/appwrite/types";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const ENDPOINT =
  process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || process.env.APPWRITE_ENDPOINT;
const PROJECT_ID =
  process.env.NEXT_PUBLIC_APPWRITE_PROJECT || process.env.APPWRITE_PROJECT_ID;
const API_KEY = process.env.APPWRITE_API_KEY;
const DATABASE_ID = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

const ACTIVITIES_COLLECTION =
  process.env.NEXT_PUBLIC_AMS_ACTIVITIES_COLLECTION_ID || "activities";

const DRY_RUN = process.argv.includes("--dry-run");
const PAGE_SIZE = 100;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function validateEnv(): void {
  const missing: string[] = [];
  if (!ENDPOINT) missing.push("NEXT_PUBLIC_APPWRITE_ENDPOINT");
  if (!PROJECT_ID) missing.push("NEXT_PUBLIC_APPWRITE_PROJECT");
  if (!DATABASE_ID) missing.push("NEXT_PUBLIC_APPWRITE_DATABASE_ID");
  if (!API_KEY) missing.push("APPWRITE_API_KEY");

  if (missing.length > 0) {
    console.error(`\nMissing environment variables:\n  ${missing.join("\n  ")}\n`);
    console.error("Ensure .env.local is configured correctly.");
    process.exit(1);
  }
}

type ActivityDocument = {
  $id: string;
  projectId?: string | null;
  targetType: ActivityTargetType;
  targetId?: string | null;
};

const client = new Client()
  .setEndpoint(ENDPOINT!)
  .setProject(PROJECT_ID!)
  .setKey(API_KEY!);
const databases = new Databases(client);

const context: ActivityProjectContext = {
  databaseId: DATABASE_ID!,
  collections: {
    tasks: process.env.NEXT_PUBLIC_AMS_TASKS_COLLECTION_ID || "tasks",
    invoices: process.env.NEXT_PUBLIC_AMS_INVOICES_COLLECTION_ID || "invoices",
    quotations:
      process.env.NEXT_PUBLIC_AMS_QUOTATIONS_COLLECTION_ID || "quotations",
    expenses: process.env.NEXT_PUBLIC_AMS_EXPENSES_COLLECTION_ID || "expenses",
    milestones:
      process.env.NEXT_PUBLIC_AMS_MILESTONES_COLLECTION_ID || "milestones",
    budgets: process.env.NEXT_PUBLIC_AMS_BUDGETS_COLLECTION_ID || "budgets",
    timeLogs: process.env.NEXT_PUBLIC_AMS_TIME_LOGS_COLLECTION_ID || "time_logs",
    teams: process.env.NEXT_PUBLIC_AMS_TEAMS_COLLECTION_ID || "teams",
  },
};

async function ensureSchemaReady(): Promise<void> {
  try {
    await databases.get({ databaseId: DATABASE_ID! });
  } catch (error) {
    throw new Error(
      `Database "${DATABASE_ID}" was not found. (${errorMessage(error)})`,
    );
  }

  const attributes = await databases.listAttributes({
    databaseId: DATABASE_ID!,
    collectionId: ACTIVITIES_COLLECTION,
  });
  const attribute = attributes.attributes.find((item) => item.key === "projectId");

  if (!attribute) {
    throw new Error(
      'The "projectId" attribute is missing. Run "npm run migrate:activity-projects" first.',
    );
  }
  if (attribute.status !== "available") {
    throw new Error(
      `The "projectId" attribute is ${attribute.status}. Wait for it to become available, then retry.`,
    );
  }
}

async function main(): Promise<void> {
  console.log("\n╔══════════════════════════════════════════════╗");
  console.log("║   Backfill: activities.projectId             ║");
  console.log("╚══════════════════════════════════════════════╝\n");

  validateEnv();

  console.log(`Endpoint:   ${ENDPOINT}`);
  console.log(`Project:    ${PROJECT_ID}`);
  console.log(`Database:   ${DATABASE_ID}`);
  console.log(`Collection: ${ACTIVITIES_COLLECTION}`);
  console.log(`Mode:       ${DRY_RUN ? "DRY RUN (no writes)" : "APPLY"}\n`);

  await ensureSchemaReady();

  let cursor: string | null = null;
  let scanned = 0;
  let alreadyAttributed = 0;
  let resolved = 0;
  let unresolved = 0;
  let failed = 0;

  const unresolvedByType = new Map<string, number>();

  while (true) {
    const queries = [Query.orderAsc("$id"), Query.limit(PAGE_SIZE)];
    if (cursor) queries.push(Query.cursorAfter(cursor));

    const page = await databases.listDocuments(
      DATABASE_ID!,
      ACTIVITIES_COLLECTION,
      queries,
    );
    const documents = page.documents as unknown as ActivityDocument[];
    if (documents.length === 0) break;

    for (const document of documents) {
      scanned += 1;

      if (document.projectId) {
        alreadyAttributed += 1;
        continue;
      }

      const projectId = await resolveActivityProjectId(
        databases,
        context,
        document.targetType,
        document.targetId,
      );

      if (!projectId) {
        unresolved += 1;
        unresolvedByType.set(
          document.targetType,
          (unresolvedByType.get(document.targetType) ?? 0) + 1,
        );
        continue;
      }

      if (DRY_RUN) {
        resolved += 1;
        continue;
      }

      try {
        await databases.updateDocument(
          DATABASE_ID!,
          ACTIVITIES_COLLECTION,
          document.$id,
          { projectId },
        );
        resolved += 1;
      } catch (error) {
        failed += 1;
        console.error(`  ✗ ${document.$id}: ${errorMessage(error)}`);
      }
    }

    cursor = documents[documents.length - 1].$id;
    if (documents.length < PAGE_SIZE) break;

    console.log(
      `  … scanned ${scanned}, ${DRY_RUN ? "would update" : "updated"} ${resolved}`,
    );
  }

  console.log("\nSummary:");
  console.log(`  Scanned:             ${scanned}`);
  console.log(`  Already attributed:  ${alreadyAttributed}`);
  console.log(`  ${DRY_RUN ? "Would update:      " : "Updated:           "} ${resolved}`);
  console.log(`  Unresolved:          ${unresolved}`);
  console.log(`  Failed:              ${failed}`);

  if (unresolvedByType.size > 0) {
    console.log("\n  Unresolved by target type:");
    for (const [type, count] of [...unresolvedByType.entries()].sort()) {
      console.log(`    ${type}: ${count}`);
    }
  }

  console.log(
    DRY_RUN
      ? "\n✅ Dry run complete. Re-run without --dry-run to apply.\n"
      : "\n✅ Backfill complete.\n",
  );

  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error(`\n❌ Backfill failed: ${errorMessage(error)}\n`);
  process.exit(1);
});
