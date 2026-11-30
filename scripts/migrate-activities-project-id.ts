/**
 * Migration: activities.projectId
 * ===============================
 * Adds the optional `projectId` attribute and its `idx_projectId` index to the
 * existing `activities` collection, then waits for Appwrite to finish building
 * them. Safe to re-run: existing attributes/indexes are skipped.
 *
 * Usage:
 *   npm run migrate:activity-projects
 *
 * Requires the same .env.local values as setup-database.ts:
 *   NEXT_PUBLIC_APPWRITE_ENDPOINT, NEXT_PUBLIC_APPWRITE_PROJECT,
 *   NEXT_PUBLIC_APPWRITE_DATABASE_ID, APPWRITE_API_KEY
 */

import { Client, Databases } from "node-appwrite";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const ENDPOINT =
  process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || process.env.APPWRITE_ENDPOINT;
const PROJECT_ID =
  process.env.NEXT_PUBLIC_APPWRITE_PROJECT || process.env.APPWRITE_PROJECT_ID;
const API_KEY = process.env.APPWRITE_API_KEY;
const DATABASE_ID = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;
const COLLECTION_ID =
  process.env.NEXT_PUBLIC_AMS_ACTIVITIES_COLLECTION_ID || "activities";

const ATTRIBUTE_KEY = "projectId";
const ATTRIBUTE_SIZE = 36;
const INDEX_KEY = "idx_projectId";
const WAIT_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 1_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errorCode(error: unknown): number | undefined {
  return typeof error === "object" && error !== null
    ? (error as { code?: number }).code
    : undefined;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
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

const client = new Client()
  .setEndpoint(ENDPOINT!)
  .setProject(PROJECT_ID!)
  .setKey(API_KEY!);
const databases = new Databases(client);

type SchemaItem = { key: string; status: string };

async function listAttributes(): Promise<SchemaItem[]> {
  const result = await databases.listAttributes({
    databaseId: DATABASE_ID!,
    collectionId: COLLECTION_ID,
  });
  return result.attributes as unknown as SchemaItem[];
}

async function listIndexes(): Promise<SchemaItem[]> {
  const result = await databases.listIndexes({
    databaseId: DATABASE_ID!,
    collectionId: COLLECTION_ID,
  });
  return result.indexes as unknown as SchemaItem[];
}

async function waitForAttribute(): Promise<void> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < WAIT_TIMEOUT_MS) {
    const attribute = (await listAttributes()).find((item) => item.key === ATTRIBUTE_KEY);
    if (!attribute) {
      await sleep(POLL_INTERVAL_MS);
      continue;
    }
    if (attribute.status === "available") return;
    if (attribute.status === "failed") {
      throw new Error(`Attribute "${ATTRIBUTE_KEY}" failed to build in Appwrite.`);
    }
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`Timed out waiting for attribute "${ATTRIBUTE_KEY}" to become available.`);
}

async function waitForIndex(): Promise<void> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < WAIT_TIMEOUT_MS) {
    const index = (await listIndexes()).find((item) => item.key === INDEX_KEY);
    if (!index) {
      await sleep(POLL_INTERVAL_MS);
      continue;
    }
    if (index.status === "available") return;
    if (index.status === "failed") {
      throw new Error(`Index "${INDEX_KEY}" failed to build in Appwrite.`);
    }
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`Timed out waiting for index "${INDEX_KEY}" to become available.`);
}

async function ensureAttribute(): Promise<void> {
  const existing = (await listAttributes()).find((item) => item.key === ATTRIBUTE_KEY);

  if (existing) {
    console.log(`  → ${COLLECTION_ID}.${ATTRIBUTE_KEY} already exists (skipped)`);
    if (existing.status !== "available") await waitForAttribute();
    return;
  }

  console.log(`  Creating ${COLLECTION_ID}.${ATTRIBUTE_KEY} (string, ${ATTRIBUTE_SIZE}, optional)...`);
  try {
    await databases.createStringAttribute({
      databaseId: DATABASE_ID!,
      collectionId: COLLECTION_ID,
      key: ATTRIBUTE_KEY,
      size: ATTRIBUTE_SIZE,
      required: false,
    });
    console.log("  ✓ Attribute created");
  } catch (error) {
    if (errorCode(error) === 409) {
      console.log("  → Attribute already exists (skipped)");
    } else {
      throw error;
    }
  }

  await waitForAttribute();
  console.log("  ✓ Attribute is available");
}

async function ensureIndex(): Promise<void> {
  const existing = (await listIndexes()).find((item) => item.key === INDEX_KEY);

  if (existing) {
    console.log(`  → ${COLLECTION_ID}.${INDEX_KEY} already exists (skipped)`);
    if (existing.status !== "available") await waitForIndex();
    return;
  }

  console.log(`  Creating index ${INDEX_KEY} on ${ATTRIBUTE_KEY}...`);
  try {
    await databases.createIndex({
      databaseId: DATABASE_ID!,
      collectionId: COLLECTION_ID,
      key: INDEX_KEY,
      type: "key" as never,
      attributes: [ATTRIBUTE_KEY],
    });
    console.log("  ✓ Index created");
  } catch (error) {
    if (errorCode(error) === 409) {
      console.log("  → Index already exists (skipped)");
    } else {
      throw error;
    }
  }

  await waitForIndex();
  console.log("  ✓ Index is available");
}

async function main(): Promise<void> {
  console.log("\n╔══════════════════════════════════════════════╗");
  console.log("║   Migrate: activities.projectId              ║");
  console.log("╚══════════════════════════════════════════════╝\n");

  validateEnv();

  console.log(`Endpoint:   ${ENDPOINT}`);
  console.log(`Project:    ${PROJECT_ID}`);
  console.log(`Database:   ${DATABASE_ID}`);
  console.log(`Collection: ${COLLECTION_ID}\n`);

  try {
    await databases.get({ databaseId: DATABASE_ID! });
  } catch (error) {
    throw new Error(
      `Database "${DATABASE_ID}" was not found. Run "npm run setup-db" first. (${errorMessage(error)})`,
    );
  }

  try {
    await databases.getCollection({
      databaseId: DATABASE_ID!,
      collectionId: COLLECTION_ID,
    });
  } catch (error) {
    throw new Error(
      `Collection "${COLLECTION_ID}" was not found. Run "npm run setup-db" first. (${errorMessage(error)})`,
    );
  }

  await ensureAttribute();
  await ensureIndex();

  console.log("\n✅ Migration complete: activities.projectId is ready.\n");
}

main().catch((error) => {
  console.error(`\n❌ Migration failed: ${errorMessage(error)}\n`);
  process.exit(1);
});
