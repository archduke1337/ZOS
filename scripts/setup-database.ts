/**
 * AMS Database Setup Script
 * =========================
 * Creates all Appwrite collections, attributes, relationships, and indexes
 * for the Agency Management System.
 *
 * Usage:
 *   npm run setup-db          # Create missing collections only
 *   npm run setup-db:reset    # Delete all & recreate from scratch
 */

import {
  Client,
  Databases,
  ID,
  Permission,
  Role,
  AttributeStatus,
  IndexType,
  RelationshipType,
  RelationMutate,
} from "node-appwrite";
import * as dotenv from "dotenv";
import * as path from "path";
import {
  COLLECTIONS,
  RELATIONSHIPS,
  INDEXES,
  DEFAULT_ROLES,
  type AttrDef,
  type RelDef,
  type IdxDef,
} from "../lib/appwrite/schema";

// Load environment variables from .env.local, falling back to .env
dotenv.config({
  path: [
    path.resolve(process.cwd(), ".env.local"),
    path.resolve(process.cwd(), ".env"),
  ],
});

// ============================================================================
// Configuration
// ============================================================================

const ENDPOINT =
  process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || process.env.APPWRITE_ENDPOINT;
const PROJECT_ID =
  process.env.NEXT_PUBLIC_APPWRITE_PROJECT || process.env.APPWRITE_PROJECT_ID;
const API_KEY = process.env.APPWRITE_API_KEY;
const DATABASE_ID = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;
const IS_RESET = process.argv.includes("--reset");

// ============================================================================
// Helpers
// ============================================================================

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function log(msg: string) {
  console.log(msg);
}

function logSuccess(msg: string) {
  console.log(`  ✓ ${msg}`);
}

function logSkip(msg: string) {
  console.log(`  → ${msg} (skipped)`);
}

function logError(msg: string) {
  console.error(`  ✗ ${msg}`);
}

function mapRelType(type: RelDef["type"]): RelationshipType {
  const map: Record<RelDef["type"], RelationshipType> = {
    oneToOne: RelationshipType.OneToOne,
    oneToMany: RelationshipType.OneToMany,
    manyToOne: RelationshipType.ManyToOne,
    manyToMany: RelationshipType.ManyToMany,
  };
  return map[type];
}

function mapOnDelete(onDelete: RelDef["onDelete"]): RelationMutate {
  const map: Record<RelDef["onDelete"], RelationMutate> = {
    cascade: RelationMutate.Cascade,
    setNull: RelationMutate.SetNull,
    restrict: RelationMutate.Restrict,
  };
  return map[onDelete];
}

function mapIndexType(type: IdxDef["type"]): IndexType {
  const map: Record<IdxDef["type"], IndexType> = {
    key: IndexType.Key,
    fulltext: IndexType.Fulltext,
    unique: IndexType.Unique,
  };
  return map[type];
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function errorCode(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "number" ? code : undefined;
  }
  return undefined;
}

// ============================================================================
// Validation
// ============================================================================

function validateEnv() {
  const missing: string[] = [];
  if (!ENDPOINT) missing.push("NEXT_PUBLIC_APPWRITE_ENDPOINT");
  if (!PROJECT_ID) missing.push("NEXT_PUBLIC_APPWRITE_PROJECT");
  if (!API_KEY) missing.push("APPWRITE_API_KEY");
  if (!DATABASE_ID) missing.push("NEXT_PUBLIC_APPWRITE_DATABASE_ID");

  if (missing.length > 0) {
    console.error(
      `\nMissing environment variables:\n  ${missing.join("\n  ")}\n`
    );
    console.error("Ensure .env.local is configured correctly.");
    process.exit(1);
  }
}

// ============================================================================
// Appwrite Client
// ============================================================================

let databases: Databases;

function initClient() {
  const client = new Client()
    .setEndpoint(ENDPOINT!)
    .setProject(PROJECT_ID!)
    .setKey(API_KEY!);
  databases = new Databases(client);
}

// ============================================================================
// Database Operations
// ============================================================================

async function ensureDatabase() {
  try {
    await databases.get({ databaseId: DATABASE_ID! });
    log(`Database "${DATABASE_ID}" exists.`);
  } catch {
    log(`Creating database "${DATABASE_ID}"...`);
    await databases.create({
      databaseId: DATABASE_ID!,
      name: "AMS Database",
      enabled: true,
    });
    logSuccess("Database created.");
  }
}

async function cleanDatabase() {
  log("\n🗑  Cleaning existing collections...");
  try {
    const result = await databases.listCollections({
      databaseId: DATABASE_ID!,
    });
    for (const col of result.collections) {
      try {
        await databases.deleteCollection({
          databaseId: DATABASE_ID!,
          collectionId: col.$id,
        });
        logSuccess(`Deleted collection: ${col.name}`);
      } catch (e) {
        logError(`Failed to delete ${col.name}: ${errorMessage(e)}`);
      }
    }
    // Wait for deletions to propagate
    await sleep(2000);
  } catch (e) {
    logError(`Failed to list collections: ${errorMessage(e)}`);
  }
}

// ============================================================================
// Collection Creation
// ============================================================================

function collectionId(schemaId: string): string {
  const envName = schemaId === "task_dependencies" ? "TASK_DEPS" : schemaId.toUpperCase();
  return process.env[`NEXT_PUBLIC_AMS_${envName}_COLLECTION_ID`] || schemaId;
}

async function createCollections() {
  log("\n📦 Creating collections...");
  for (const col of COLLECTIONS) {
    try {
      await databases.createCollection({
        databaseId: DATABASE_ID!,
        collectionId: collectionId(col.id),
        name: col.name,
        permissions: [],
        documentSecurity: false,
        enabled: true,
      });
      logSuccess(col.name);
    } catch (e) {
      if (errorCode(e) === 409) {
        await databases.updateCollection({
          databaseId: DATABASE_ID!,
          collectionId: collectionId(col.id),
          name: col.name,
          permissions: [],
          documentSecurity: false,
        });
        logSuccess(col.name);
      } else {
        throw e;
      }
    }
  }
}

// ============================================================================
// Attribute Creation
// ============================================================================

async function createAttributeForCollection(
  collectionId: string,
  attr: AttrDef
) {
  const base = {
    databaseId: DATABASE_ID!,
    collectionId,
    key: attr.key,
    required: attr.required,
  };

  switch (attr.type) {
    case "string":
      await databases.createStringAttribute({
        ...base,
        size: attr.size || 255,
        ...(attr.defaultValue !== undefined && !attr.required
          ? { default: attr.defaultValue as string }
          : {}),
        ...(attr.array ? { array: true } : {}),
      });
      break;


    case "integer":
      await databases.createIntegerAttribute({
        ...base,
        ...(attr.min !== undefined ? { min: attr.min } : {}),
        ...(attr.max !== undefined ? { max: attr.max } : {}),
        ...(attr.defaultValue !== undefined && !attr.required
          ? { default: attr.defaultValue as number }
          : {}),
      });
      break;

    case "float":
      await databases.createFloatAttribute({
        ...base,
        ...(attr.min !== undefined ? { min: attr.min } : {}),
        ...(attr.max !== undefined ? { max: attr.max } : {}),
        ...(attr.defaultValue !== undefined && !attr.required
          ? { default: attr.defaultValue as number }
          : {}),
      });
      break;

    case "boolean":
      await databases.createBooleanAttribute({
        ...base,
        ...(attr.defaultValue !== undefined && !attr.required
          ? { default: attr.defaultValue as boolean }
          : {}),
      });
      break;

    case "datetime":
      await databases.createDatetimeAttribute(base);
      break;

    case "email":
      await databases.createEmailAttribute(base);
      break;

    case "url":
      await databases.createUrlAttribute(base);
      break;

    case "enum":
      await databases.createEnumAttribute({
        ...base,
        elements: attr.elements || [],
        ...(attr.defaultValue !== undefined && !attr.required
          ? { default: attr.defaultValue as string }
          : {}),
      });
      break;
  }
}

async function createAttributes() {
  log("\n📝 Creating attributes...");
  for (const col of COLLECTIONS) {
    if (col.attributes.length === 0) continue;
    log(`  ${col.name}:`);
    for (const attr of col.attributes) {
      try {
        await createAttributeForCollection(collectionId(col.id), attr);
        logSuccess(`  ${attr.key} (${attr.type})`);
      } catch (e) {
        if (errorCode(e) === 409) {
          logSkip(`  ${attr.key}`);
        } else {
          logError(`  ${attr.key}: ${errorMessage(e)}`);
        }
      }
    }
  }
}

// ============================================================================
// Wait for attributes to process
// ============================================================================

async function waitForCollectionAttributes(collectionId: string): Promise<boolean> {
  const maxWait = 60_000;
  const start = Date.now();

  while (Date.now() - start < maxWait) {
    try {
      const result = await databases.listAttributes({
        databaseId: DATABASE_ID!,
        collectionId,
      });
      const pending = result.attributes.filter(
        (a) => a.status === AttributeStatus.Processing
      );
      if (pending.length === 0) return true;
      await sleep(1000);
    } catch {
      await sleep(1000);
    }
  }
  return false;
}

async function waitForAllAttributes() {
  log("\n⏳ Waiting for attributes to process...");
  for (const col of COLLECTIONS) {
    const ready = await waitForCollectionAttributes(collectionId(col.id));
    if (ready) {
      logSuccess(`${col.name} attributes ready`);
    } else {
      logError(`${col.name} attributes timed out`);
    }
  }
}

// ============================================================================
// Relationship Creation
// ============================================================================

async function createRelationships() {
  log("\n🔗 Creating relationships...");
  for (const rel of RELATIONSHIPS) {
    try {
      await databases.createRelationshipAttribute({
        databaseId: DATABASE_ID!,
        collectionId: collectionId(rel.from),
        relatedCollectionId: collectionId(rel.to),
        type: mapRelType(rel.type),
        twoWay: rel.twoWay,
        key: rel.key,
        twoWayKey: rel.twoWayKey,
        onDelete: mapOnDelete(rel.onDelete),
      });
      logSuccess(`${rel.from}.${rel.key} → ${rel.to} (${rel.type})`);
    } catch (e) {
      if (errorCode(e) === 409) {
        logSkip(`${rel.from}.${rel.key} → ${rel.to}`);
      } else {
        logError(`${rel.from}.${rel.key} → ${rel.to}: ${errorMessage(e)}`);
      }
    }
  }
}

// ============================================================================
// Index Creation
// ============================================================================

async function createIndexes() {
  log("\n📇 Creating indexes...");
  for (const idx of INDEXES) {
    try {
      await databases.createIndex({
        databaseId: DATABASE_ID!,
        collectionId: collectionId(idx.collection),
        key: idx.key,
        type: mapIndexType(idx.type),
        attributes: idx.attributes,
        ...(idx.orders ? { orders: idx.orders } : {}),
      });
      logSuccess(`${idx.collection}.${idx.key} (${idx.type})`);
    } catch (e) {
      if (errorCode(e) === 409) {
        logSkip(`${idx.collection}.${idx.key}`);
      } else {
        logError(`${idx.collection}.${idx.key}: ${errorMessage(e)}`);
      }
    }
  }
}

// ============================================================================
// Seed Data
// ============================================================================

async function seedDefaultData() {
  log("\n🌱 Seeding default data...");

  // Seed roles
  for (const role of DEFAULT_ROLES) {
    try {
      // Check if role already exists by listing and filtering
      const existing = await databases.listDocuments(
        DATABASE_ID!,
        collectionId("roles")
      );
      const exists = existing.documents.some(
        (doc) => (doc as { name?: string }).name === role.name
      );
      if (exists) {
        logSkip(`Role: ${role.name}`);
        continue;
      }

      await databases.createDocument(
        DATABASE_ID!,
        collectionId("roles"),
        ID.unique(),
        role
      );
      logSuccess(`Role: ${role.name}`);
    } catch (e) {
      logError(`Role ${role.name}: ${errorMessage(e)}`);
    }
  }
}

// ============================================================================
// Storage Buckets
// ============================================================================

async function ensureBuckets() {
  log("\n🪣 Ensuring storage buckets...");

  const { Storage } = await import("node-appwrite");
  const client = new Client()
    .setEndpoint(ENDPOINT!)
    .setProject(PROJECT_ID!)
    .setKey(API_KEY!);
  const storage = new Storage(client);

  const buckets = [
    {
      id: process.env.NEXT_PUBLIC_AMS_AVATARS_BUCKET_ID || "avatars",
      name: "Avatars",
      maxFileSize: 5 * 1024 * 1024,
    },
    {
      id: process.env.NEXT_PUBLIC_AMS_DOCUMENTS_BUCKET_ID || "documents",
      name: "Documents",
      maxFileSize: 50 * 1024 * 1024,
    },
    {
      id: process.env.NEXT_PUBLIC_AMS_RECEIPTS_BUCKET_ID || "receipts",
      name: "Receipts",
      maxFileSize: 10 * 1024 * 1024,
    },
  ];

  for (const bucket of buckets) {
    try {
      await storage.createBucket({
        bucketId: bucket.id,
        name: bucket.name,
        permissions: [
          Permission.read(Role.users()),
          Permission.write(Role.users()),
        ],
        maximumFileSize: bucket.maxFileSize,
        enabled: true,
      });
      logSuccess(`Bucket: ${bucket.name}`);
    } catch (e) {
      if (errorCode(e) === 409) {
        logSkip(`Bucket: ${bucket.name}`);
      } else {
        logError(`Bucket ${bucket.name}: ${errorMessage(e)}`);
      }
    }
  }
}

// ============================================================================
// Main
// ============================================================================

async function main() {
  console.log("\n╔══════════════════════════════════════════╗");
  console.log("║   AMS Database Setup                     ║");
  console.log("╚══════════════════════════════════════════╝\n");

  log(`Endpoint:  ${ENDPOINT}`);
  log(`Project:   ${PROJECT_ID}`);
  log(`Database:  ${DATABASE_ID}`);
  log(`Mode:      ${IS_RESET ? "RESET (clean rebuild)" : "Provision and enforce collection permissions"}`);
  log(`Collections: ${COLLECTIONS.length}`);
  log(`Relationships: ${RELATIONSHIPS.length}`);
  log(`Indexes: ${INDEXES.length}`);

  validateEnv();
  initClient();
  await ensureDatabase();

  if (IS_RESET) {
    await cleanDatabase();
  }

  await createCollections();
  await createAttributes();
  await waitForAllAttributes();
  await createRelationships();
  await waitForAllAttributes();
  await createIndexes();
  await ensureBuckets();
  await seedDefaultData();

  console.log("\n╔══════════════════════════════════════════╗");
  console.log("║   ✅ Setup complete!                     ║");
  console.log("╚══════════════════════════════════════════╝\n");

  log("Summary:");
  log(`  ${COLLECTIONS.length} collections configured`);
  log(`  ${RELATIONSHIPS.length} relationships established`);
  log(`  ${INDEXES.length} indexes created`);
  log(`  ${DEFAULT_ROLES.length} default roles seeded`);
  log(`  3 storage buckets ensured\n`);
}

main().catch((err) => {
  console.error("\n❌ Setup failed:", errorMessage(err));
  process.exit(1);
});
