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
  TablesDB,
  ID,
  ColumnStatus,
  TablesDBIndexType,
  OrderBy,
  Query,
  IndexStatus,
  Users,
  Storage,
  RelationshipType,
  RelationMutate,
} from "node-appwrite";
import { organizationsTable, slotsTable, slotResources, validateSlot } from "../lib/workspaces/resources";
import * as dotenv from "dotenv";
import * as path from "path";
import {
  COLLECTIONS as agencyTables,
  RELATIONSHIPS,
  INDEXES as agencyIndexes,
  DEFAULT_ROLES,
  WORKSPACE_REGISTRY_TABLES,
  WORKSPACE_REGISTRY_INDEXES,
  type AttrDef,
  type RelDef,
  type IdxDef,
} from "../lib/appwrite/schema";
import { DEFAULT_TEMPLATES } from "../lib/templates/seeds";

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
const SETUP_KEY = process.env.APPWRITE_SETUP_API_KEY?.trim();
const API_KEY = SETUP_KEY || process.env.APPWRITE_API_KEY?.trim();
const API_KEY_VARIABLE = SETUP_KEY ? "APPWRITE_SETUP_API_KEY" : "APPWRITE_API_KEY";
const legacyDatabase = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;
const slotArg = process.argv.indexOf("--slot");
const slot = slotArg < 0 ? null : validateSlot(process.argv[slotArg + 1] || "");
const resources = slot ? slotResources(slot) : null;
const DATABASE_ID = resources?.databaseId ?? legacyDatabase;
const registryEnabled = !slot && !!process.env.ZOS_WORKSPACE_DOMAIN;
const COLLECTIONS = registryEnabled ? [...agencyTables, ...WORKSPACE_REGISTRY_TABLES] : agencyTables;
const INDEXES = registryEnabled ? [...agencyIndexes, ...WORKSPACE_REGISTRY_INDEXES] : agencyIndexes;
const BOOTSTRAP_ADMIN_USER_ID = process.env.APPWRITE_BOOTSTRAP_ADMIN_USER_ID?.trim();
const IS_RESET = process.argv.includes("--reset");
const FORCE_RESET = process.argv.includes("--force");
const PRUNE_OBSOLETE = process.argv.includes("--prune");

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

function failSetup(msg: string): never {
  throw new Error(msg);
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

function mapIndexType(type: IdxDef["type"]): TablesDBIndexType {
  const map: Record<IdxDef["type"], TablesDBIndexType> = {
    key: TablesDBIndexType.Key,
    fulltext: TablesDBIndexType.Fulltext,
    unique: TablesDBIndexType.Unique,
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
  if (!API_KEY) missing.push("APPWRITE_SETUP_API_KEY (or APPWRITE_API_KEY)");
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

let databases: TablesDB;
let users: Users;
let storage: Storage;

function initClient() {
  const client = new Client()
    .setEndpoint(ENDPOINT!)
    .setProject(PROJECT_ID!)
    .setKey(API_KEY!);
  databases = new TablesDB(client);
  users = new Users(client);
  storage = new Storage(client);
}

function bucketDefs() {
  return [
    {
      id: resources?.buckets.avatars || process.env.NEXT_PUBLIC_AMS_AVATARS_BUCKET_ID || "avatars",
      name: "Avatars",
      maxFileSize: 5 * 1024 * 1024,
    },
    {
      id: resources?.buckets.documents || process.env.NEXT_PUBLIC_AMS_DOCUMENTS_BUCKET_ID || "documents",
      name: "Documents",
      maxFileSize: 50 * 1024 * 1024,
    },
    {
      id: resources?.buckets.receipts || process.env.NEXT_PUBLIC_AMS_RECEIPTS_BUCKET_ID || "receipts",
      name: "Receipts",
      maxFileSize: 10 * 1024 * 1024,
    },
  ];
}

// ============================================================================
// Database Operations
// ============================================================================

async function ensureDatabase() {
  try {
    await databases.get({ databaseId: DATABASE_ID! });
    log(`Database "${DATABASE_ID}" exists.`);
  } catch (error) {
    if (errorCode(error) !== 404) throw error;
    log(`Creating database "${DATABASE_ID}"...`);
    await databases.create({
      databaseId: DATABASE_ID!,
      name: "AMS Database",
      enabled: true,
    });
    logSuccess("Database created.");
  }
}

/**
 * RESET mode: delete the target database wholesale (every table, row and
 * index, registry tables included) plus the storage buckets, files and all.
 * The normal flow below then recreates everything empty from schema.ts.
 */
async function resetEverything() {
  log("\n🗑  RESET: deleting database and storage buckets — all data in them will be lost...");
  try {
    await databases.delete({ databaseId: DATABASE_ID! });
    logSuccess(`Deleted database: ${DATABASE_ID}`);
  } catch (e) {
    if (errorCode(e) === 404) {
      logSkip(`Database ${DATABASE_ID} does not exist`);
    } else if (errorCode(e) === 401 || errorCode(e) === 403) {
      throw e;
    } else {
      failSetup(`Failed to delete database ${DATABASE_ID}: ${errorMessage(e)}`);
    }
  }
  for (const bucket of bucketDefs()) {
    try {
      await storage.deleteBucket({ bucketId: bucket.id });
      logSuccess(`Deleted bucket: ${bucket.name}`);
    } catch (e) {
      if (errorCode(e) === 404) {
        logSkip(`Bucket ${bucket.name} does not exist`);
      } else if (errorCode(e) === 401 || errorCode(e) === 403) {
        throw e;
      } else {
        failSetup(`Failed to delete bucket ${bucket.name}: ${errorMessage(e)}`);
      }
    }
  }
  // Wait for deletions to propagate before recreating with the same ids.
  await sleep(2000);
}

// ============================================================================
// Collection Creation
// ============================================================================

function collectionId(schemaId: string): string {
  if (schemaId === organizationsTable || schemaId === slotsTable) return schemaId;
  const envName = schemaId === "task_dependencies" ? "TASK_DEPS" : schemaId.toUpperCase();
  return process.env[`NEXT_PUBLIC_AMS_${envName}_COLLECTION_ID`] || schemaId;
}

async function createCollections() {
  log("\n📦 Creating collections...");
  for (const col of COLLECTIONS) {
    try {
      await databases.createTable({
        databaseId: DATABASE_ID!,
        tableId: collectionId(col.id),
        name: col.name,
        permissions: [],
        rowSecurity: false,
        enabled: true,
      });
      logSuccess(col.name);
    } catch (e) {
      if (errorCode(e) === 409) {
        await databases.updateTable({
          databaseId: DATABASE_ID!,
          tableId: collectionId(col.id),
          name: col.name,
          permissions: [],
          rowSecurity: false,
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
    tableId: collectionId,
    key: attr.key,
    required: attr.required,
  };

  switch (attr.type) {
    case "string":
      await databases.createStringColumn({
        ...base,
        size: attr.size || 255,
        ...(attr.defaultValue !== undefined && !attr.required
          ? { default: attr.defaultValue as string }
          : {}),
        ...(attr.array ? { array: true } : {}),
      });
      break;


    case "integer":
      await databases.createIntegerColumn({
        ...base,
        ...(attr.min !== undefined ? { min: attr.min } : {}),
        ...(attr.max !== undefined ? { max: attr.max } : {}),
        ...(attr.defaultValue !== undefined && !attr.required
          ? { default: attr.defaultValue as number }
          : {}),
      });
      break;

    case "float":
      await databases.createFloatColumn({
        ...base,
        ...(attr.min !== undefined ? { min: attr.min } : {}),
        ...(attr.max !== undefined ? { max: attr.max } : {}),
        ...(attr.defaultValue !== undefined && !attr.required
          ? { default: attr.defaultValue as number }
          : {}),
      });
      break;

    case "boolean":
      await databases.createBooleanColumn({
        ...base,
        ...(attr.defaultValue !== undefined && !attr.required
          ? { default: attr.defaultValue as boolean }
          : {}),
      });
      break;

    case "datetime":
      await databases.createDatetimeColumn(base);
      break;

    case "email":
      await databases.createEmailColumn(base);
      break;

    case "url":
      await databases.createUrlColumn(base);
      break;

    case "enum":
      await databases.createEnumColumn({
        ...base,
        elements: attr.elements || [],
        ...(attr.defaultValue !== undefined && !attr.required
          ? { default: attr.defaultValue as string }
          : {}),
      });
      break;
  }
}

/**
 * Delete columns (and their indexes) that are no longer in schema.ts.
 * Appwrite caps tables at ~29 attributes and sync setup never removed
 * obsolete ones, so long-lived tables eventually fail with
 * COLUMN_LIMIT_EXCEEDED when a new attribute is added. Pruning runs before
 * attribute creation so the space is freed first. Obsolete columns are by
 * definition unread by the app; their stored values are discarded.
 */
async function pruneObsoleteSchema() {
  log("\n🧹 Pruning obsolete columns and indexes...");
  for (const col of COLLECTIONS) {
    const tableId = collectionId(col.id);
    const desired = new Set(col.attributes.map((attr) => attr.key));
    for (const rel of RELATIONSHIPS) {
      if (rel.from === col.id) desired.add(rel.key);
      if (rel.twoWay && rel.to === col.id) desired.add(rel.twoWayKey);
    }
    let columns: { key: string }[];
    try {
      const result = await databases.listColumns({
        databaseId: DATABASE_ID!,
        tableId,
        queries: [Query.limit(100)],
      });
      columns = result.columns;
    } catch (e) {
      if (errorCode(e) === 404) continue;
      if (errorCode(e) === 401 || errorCode(e) === 403) throw e;
      failSetup(`Failed to list columns of ${col.name}: ${errorMessage(e)}`);
    }
    const obsolete = columns.map((column) => column.key).filter((key) => !desired.has(key));
    if (obsolete.length === 0) continue;
    try {
      const idxResult = await databases.listIndexes({
        databaseId: DATABASE_ID!,
        tableId,
        queries: [Query.limit(100)],
      });
      for (const idx of idxResult.indexes) {
        if (idx.columns?.some((column) => obsolete.includes(column))) {
          await databases.deleteIndex({ databaseId: DATABASE_ID!, tableId, key: idx.key });
          logSuccess(`  ${col.name}.${idx.key} (obsolete index)`);
        }
      }
    } catch (e) {
      if (errorCode(e) !== 404) console.warn(`  ! could not prune indexes of ${col.name}: ${errorMessage(e)}`);
    }
    for (const key of obsolete) {
      try {
        await databases.deleteColumn({ databaseId: DATABASE_ID!, tableId, key });
        logSuccess(`  ${col.name}.${key} (obsolete column)`);
      } catch (e) {
        console.warn(`  ! could not prune ${col.name}.${key}: ${errorMessage(e)}`);
      }
    }
  }
}

async function createAttributes() {
  log("\n📝 Creating attributes...");
  for (const col of COLLECTIONS) {
    if (col.attributes.length === 0) continue;
    log(`  ${col.name}:`);
    const tableId = collectionId(col.id);
    const { columns } = await databases.listColumns({
      databaseId: DATABASE_ID!,
      tableId,
      queries: [Query.limit(100)],
    });
    const existingColumns = new Map(columns.map((column) => [column.key, column]));
    const existing = new Set(existingColumns.keys());
    for (const attr of col.attributes) {
      if (existing.has(attr.key)) {
        // Existing columns are never altered by sync; report drift loudly
        // instead of silently leaving schema.ts and the DB disagreeing.
        const current = existingColumns.get(attr.key) as unknown as { type?: string; size?: number } | undefined;
        const drift: string[] = [];
        if (current?.type && attr.type !== "enum" && current.type !== attr.type) drift.push(`type ${current.type} != ${attr.type}`);
        if (current?.size !== undefined && attr.size !== undefined && current.size !== attr.size) drift.push(`size ${current.size} != ${attr.size}`);
        if (drift.length > 0) {
          console.warn(`  ! DRIFT ${col.name}.${attr.key}: live DB has ${drift.join(", ")} — sync cannot alter it; plan a migration or reset.`);
        } else {
          logSkip(`  ${attr.key}`);
        }
        continue;
      }
      try {
        await createAttributeForCollection(tableId, attr);
        logSuccess(`  ${attr.key} (${attr.type})`);
      } catch (e) {
        if (errorCode(e) === 409) {
          logSkip(`  ${attr.key}`);
        } else {
          if (errorCode(e) === 401 || errorCode(e) === 403) throw e;
          failSetup(`  ${attr.key}: ${errorMessage(e)}`);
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
      const result = await databases.listColumns({
        databaseId: DATABASE_ID!,
        tableId: collectionId,
        queries: [Query.limit(100)],
      });
      const pending = result.columns.filter((column) => column.status !== ColumnStatus.Available);
      if (pending.length === 0) return true;
      await sleep(1000);
    } catch (error) {
      if (errorCode(error) === 401 || errorCode(error) === 403) throw error;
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
      failSetup(`${col.name} attributes timed out`);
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
      await databases.createRelationshipColumn({
        databaseId: DATABASE_ID!,
        tableId: collectionId(rel.from),
        relatedTableId: collectionId(rel.to),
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
        if (errorCode(e) === 401 || errorCode(e) === 403) throw e;
        failSetup(`${rel.from}.${rel.key} → ${rel.to}: ${errorMessage(e)}`);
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
        tableId: collectionId(idx.collection),
        key: idx.key,
        type: mapIndexType(idx.type),
        columns: idx.attributes,
        ...(idx.orders ? { orders: idx.orders.map((order) => order === "DESC" ? OrderBy.Desc : OrderBy.Asc) } : {}),
      });
      logSuccess(`${idx.collection}.${idx.key} (${idx.type})`);
    } catch (e) {
      if (errorCode(e) === 409) {
        logSkip(`${idx.collection}.${idx.key}`);
      } else {
        if (errorCode(e) === 401 || errorCode(e) === 403) throw e;
        failSetup(`${idx.collection}.${idx.key}: ${errorMessage(e)}`);
      }
    }
  }
}

// ============================================================================
// Seed Data
// ============================================================================

async function waitForIndexes() {
  const pending = new Set(INDEXES);
  const deadline = Date.now() + 60_000;
  while (pending.size > 0 && Date.now() < deadline) {
    for (const index of pending) {
      const result = await databases.getIndex({
        databaseId: DATABASE_ID!,
        tableId: collectionId(index.collection),
        key: index.key,
      });
      if (result.status === IndexStatus.Available) pending.delete(index);
      else if (result.status === IndexStatus.Failed) {
        failSetup(`Index ${index.collection}.${index.key} failed: ${result.error}`);
      }
    }
    if (pending.size > 0) await sleep(1000);
  }
  if (pending.size > 0) {
    failSetup(`Indexes did not become ready: ${[...pending].map((index) => `${index.collection}.${index.key}`).join(", ")}`);
  }
}

async function seedDefaultData() {
  log("\n🌱 Seeding default data...");

  // Seed roles
  for (const role of DEFAULT_ROLES) {
    try {
      // Check if role already exists by listing and filtering
      const existing = await databases.listRows(
        { databaseId: DATABASE_ID!, tableId: collectionId("roles") }
      );
      const exists = existing.rows.some(
        (doc) => (doc as { name?: string }).name === role.name
      );
      if (exists) {
        logSkip(`Role: ${role.name}`);
        continue;
      }

      await databases.createRow(
        { databaseId: DATABASE_ID!, tableId: collectionId("roles"), rowId: ID.unique(), data: role }
      );
      logSuccess(`Role: ${role.name}`);
    } catch (e) {
      if (errorCode(e) === 401 || errorCode(e) === 403) throw e;
      failSetup(`Role ${role.name}: ${errorMessage(e)}`);
    }
  }

  // Seed document templates (invoice / quotation / contract drafts) once by
  // kind+name; admins edit them afterwards in the Templates UI.
  try {
    const existing = await databases.listRows({
      databaseId: DATABASE_ID!, tableId: collectionId("templates"), queries: [Query.limit(100)],
    });
    const existingKeys = new Set(
      existing.rows.map((doc) => {
        const row = doc as unknown as { kind?: string; name?: string };
        return `${row.kind}:${row.name}`;
      })
    );
    for (const template of DEFAULT_TEMPLATES) {
      const key = `${template.kind}:${template.name}`;
      if (existingKeys.has(key)) {
        logSkip(`Template: ${template.name}`);
        continue;
      }
      await databases.createRow({
        databaseId: DATABASE_ID!, tableId: collectionId("templates"), rowId: ID.unique(),
        data: { kind: template.kind, name: template.name, description: template.description, body: template.body },
      });
      logSuccess(`Template: ${template.name}`);
    }
  } catch (e) {
    if (errorCode(e) === 401 || errorCode(e) === 403) throw e;
    failSetup(`Templates: ${errorMessage(e)}`);
  }
}

async function bootstrapAdmin() {
  if (!BOOTSTRAP_ADMIN_USER_ID) {
    logSkip("First admin (set APPWRITE_BOOTSTRAP_ADMIN_USER_ID to bootstrap)");
    return;
  }

  const databaseId = DATABASE_ID!;
  const roles = await databases.listRows({ databaseId, tableId: collectionId("roles"), queries: [
    Query.equal("name", ["admin", "super_admin"]),
  ] });
  const superAdmin = roles.rows.find((role) => role.name === "super_admin");
  if (!superAdmin) failSetup("The super_admin role could not be found after seeding.");

  const tableId = collectionId("user_roles");
  const existing = await databases.listRows({ databaseId, tableId, queries: [
    Query.equal("userId", BOOTSTRAP_ADMIN_USER_ID),
    Query.limit(1),
  ] });
  const assignment = existing.rows[0];
  if (assignment) {
    const roleId = typeof assignment.role === "string" ? assignment.role : assignment.role?.$id;
    if (!roles.rows.some((role) => role.$id === roleId)) {
      failSetup("The bootstrap user already has a non-admin role. Review the assignment in Appwrite before changing it.");
    }
    logSkip("Bootstrap user already has an administrator role");
    return;
  }

  const administrators = await databases.listRows({ databaseId, tableId, queries: [
    Query.equal("role", roles.rows.map((role) => role.$id)),
    Query.limit(1),
  ] });
  if (administrators.rows.length > 0) failSetup("An administrator already exists. Use the existing administrator to assign additional roles.");

  await users.get({ userId: BOOTSTRAP_ADMIN_USER_ID });
  await databases.createRow({ databaseId, tableId, rowId: "bootstrap-admin", data: {
    userId: BOOTSTRAP_ADMIN_USER_ID,
    role: superAdmin.$id,
  } });
  logSuccess("First administrator assigned");
}

// ============================================================================
// Storage Buckets
// ============================================================================

async function ensureBuckets() {
  log("\n🪣 Ensuring storage buckets...");

  const buckets = bucketDefs();

  for (const bucket of buckets) {
    try {
      await storage.createBucket({
        bucketId: bucket.id,
        name: bucket.name,
        permissions: [],
        fileSecurity: false,
        maximumFileSize: bucket.maxFileSize,
        enabled: true,
      });
      logSuccess(`Bucket: ${bucket.name}`);
    } catch (e) {
      if (errorCode(e) === 409) {
        await storage.updateBucket({ bucketId: bucket.id, name: bucket.name, permissions: [], fileSecurity: false });
        logSuccess(`Secured bucket: ${bucket.name}`);
      } else {
        if (errorCode(e) === 401 || errorCode(e) === 403) throw e;
        failSetup(`Bucket ${bucket.name}: ${errorMessage(e)}`);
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

  if (slot && (!legacyDatabase || !process.env.ZOS_WORKSPACE_DOMAIN)) throw new Error("Slot setup requires a registry database and workspace domain.");
  if (process.env.ZOS_WORKSPACE_DOMAIN && (legacyDatabase?.startsWith("zos_") || ["AVATARS", "RECEIPTS", "DOCUMENTS"].some(key => process.env[`NEXT_PUBLIC_AMS_${key}_BUCKET_ID`]?.startsWith("zos_")))) throw new Error("The zos_ prefix is reserved for organization resources.");
  validateEnv();
  initClient();

  if (IS_RESET && !FORCE_RESET) {
    throw new Error(
      "Refusing to wipe the database without --force. Reset deletes the database and ALL buckets/files with no undo. " +
      "Re-run as: npm run setup-db:reset -- --force",
    );
  }
  if (IS_RESET) {
    await resetEverything();
  }
  await ensureDatabase();

  await createCollections();
  if (PRUNE_OBSOLETE) {
    await pruneObsoleteSchema();
  } else {
    log("Skipping obsolete-column prune (pass --prune to drop columns absent from schema.ts; their data is discarded).");
  }
  await createAttributes();
  await waitForAllAttributes();
  await createRelationships();
  await waitForAllAttributes();
  await createIndexes();
  await waitForIndexes();
  await ensureBuckets();
  await seedDefaultData();
  if (slot) {
    try {
      await databases.getRow({ databaseId: legacyDatabase!, tableId: organizationsTable, rowId: slot });
    } catch (error) {
      if (errorCode(error) !== 404) throw error;
      try {
        await databases.createRow({ databaseId: legacyDatabase!, tableId: slotsTable, rowId: slot, data: {} });
      } catch (conflict) {
        if (errorCode(conflict) !== 409) throw conflict;
      }
    }
  } else {
    await bootstrapAdmin();
  }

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
  const message = errorMessage(err);
  console.error("\n❌ Setup failed:", message);
  if ((errorCode(err) === 401 || errorCode(err) === 403) && message.includes("missing scopes")) {
    console.error(`Appwrite rejected the scopes on ${API_KEY_VARIABLE}. Grant the reported scope in the Appwrite Console and rerun npm run setup-db. See APPWRITE_SETUP.md for the full setup scope list.`);
  }
  process.exit(1);
});
