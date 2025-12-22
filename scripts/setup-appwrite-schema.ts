/**
 * Appwrite Database Schema Setup Script
 *
 * Run this script to create the database and collections in Appwrite.
 * Before running, set these environment variables:
 * - APPWRITE_ENDPOINT
 * - APPWRITE_PROJECT_ID
 * - APPWRITE_API_KEY
 *
 * Execute with: npx ts-node scripts/setup-appwrite-schema.ts
 */

import { Client, Databases, Permission, Role } from "node-appwrite"

const endpoint = process.env.APPWRITE_ENDPOINT || "https://cloud.appwrite.io/v1"
const projectId = process.env.APPWRITE_PROJECT_ID || ""
const apiKey = process.env.APPWRITE_API_KEY || ""

const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey)

const databases = new Databases(client)

const DATABASE_ID = "zocav_db"

const COLLECTIONS = {
  clients: "clients",
  projects: "projects",
  tasks: "tasks",
  team: "team",
  quotes: "quotes",
  expenses: "expenses",
  activities: "activities",
}

async function createDatabase() {
  try {
    await databases.create(DATABASE_ID, "Zocav Database")
    console.log("Database created successfully")
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 409) {
      console.log("Database already exists")
    } else {
      throw error
    }
  }
}

async function createClientsCollection() {
  const collectionId = COLLECTIONS.clients

  try {
    await databases.createCollection(DATABASE_ID, collectionId, "Clients", [
      Permission.read(Role.users()),
      Permission.create(Role.users()),
      Permission.update(Role.users()),
      Permission.delete(Role.users()),
    ])

    // Create attributes
    await databases.createStringAttribute(DATABASE_ID, collectionId, "name", 255, true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "industry", 100, true)
    await databases.createFloatAttribute(DATABASE_ID, collectionId, "totalSpend", false, 0, undefined, 0)
    await databases.createDatetimeAttribute(DATABASE_ID, collectionId, "lastContact", false)
    await databases.createIntegerAttribute(DATABASE_ID, collectionId, "satisfaction", false, 0, 100, 0)
    await databases.createEmailAttribute(DATABASE_ID, collectionId, "email", true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "phone", 50, false)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "lastUpdatedBy", 255, false)

    console.log("Clients collection created")
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 409) {
      console.log("Clients collection already exists")
    } else {
      throw error
    }
  }
}

async function createProjectsCollection() {
  const collectionId = COLLECTIONS.projects

  try {
    await databases.createCollection(DATABASE_ID, collectionId, "Projects", [
      Permission.read(Role.users()),
      Permission.create(Role.users()),
      Permission.update(Role.users()),
      Permission.delete(Role.users()),
    ])

    await databases.createStringAttribute(DATABASE_ID, collectionId, "name", 255, true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "clientId", 36, true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "services", 100, true, undefined, true) // Array
    await databases.createFloatAttribute(DATABASE_ID, collectionId, "budget", true, 0)
    await databases.createFloatAttribute(DATABASE_ID, collectionId, "spent", false, 0, undefined, 0)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "status", 20, true) // todo, in-progress, review, done
    await databases.createDatetimeAttribute(DATABASE_ID, collectionId, "deadline", true)
    await databases.createIntegerAttribute(DATABASE_ID, collectionId, "progress", false, 0, 100, 0)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "lastUpdatedBy", 255, false)

    console.log("Projects collection created")
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 409) {
      console.log("Projects collection already exists")
    } else {
      throw error
    }
  }
}

async function createTasksCollection() {
  const collectionId = COLLECTIONS.tasks

  try {
    await databases.createCollection(DATABASE_ID, collectionId, "Tasks", [
      Permission.read(Role.users()),
      Permission.create(Role.users()),
      Permission.update(Role.users()),
      Permission.delete(Role.users()),
    ])

    await databases.createStringAttribute(DATABASE_ID, collectionId, "projectId", 36, true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "name", 255, true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "assigneeId", 36, false)
    await databases.createDatetimeAttribute(DATABASE_ID, collectionId, "dueDate", false)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "priority", 10, true) // low, medium, high
    await databases.createStringAttribute(DATABASE_ID, collectionId, "status", 20, true) // todo, in-progress, review, done
    await databases.createStringAttribute(DATABASE_ID, collectionId, "checklist", 5000, false) // JSON string
    await databases.createFloatAttribute(DATABASE_ID, collectionId, "timeLogged", false, 0, undefined, 0)
    await databases.createIntegerAttribute(DATABASE_ID, collectionId, "comments", false, 0, undefined, 0)

    console.log("Tasks collection created")
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 409) {
      console.log("Tasks collection already exists")
    } else {
      throw error
    }
  }
}

async function createTeamCollection() {
  const collectionId = COLLECTIONS.team

  try {
    await databases.createCollection(DATABASE_ID, collectionId, "Team", [
      Permission.read(Role.users()),
      Permission.create(Role.users()),
      Permission.update(Role.users()),
      Permission.delete(Role.users()),
    ])

    await databases.createStringAttribute(DATABASE_ID, collectionId, "name", 255, true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "role", 100, true)
    await databases.createEmailAttribute(DATABASE_ID, collectionId, "email", true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "avatarId", 36, false)
    await databases.createFloatAttribute(DATABASE_ID, collectionId, "hourlyRate", false, 0, undefined, 50)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "userId", 36, false) // Link to auth user

    console.log("Team collection created")
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 409) {
      console.log("Team collection already exists")
    } else {
      throw error
    }
  }
}

async function createQuotesCollection() {
  const collectionId = COLLECTIONS.quotes

  try {
    await databases.createCollection(DATABASE_ID, collectionId, "Quotes", [
      Permission.read(Role.users()),
      Permission.create(Role.users()),
      Permission.update(Role.users()),
      Permission.delete(Role.users()),
    ])

    await databases.createStringAttribute(DATABASE_ID, collectionId, "clientId", 36, true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "services", 5000, true) // JSON string
    await databases.createFloatAttribute(DATABASE_ID, collectionId, "total", true, 0)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "status", 20, true) // pending, signed, expired
    await databases.createStringAttribute(DATABASE_ID, collectionId, "createdBy", 255, true)
    await databases.createDatetimeAttribute(DATABASE_ID, collectionId, "expiresAt", true)

    console.log("Quotes collection created")
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 409) {
      console.log("Quotes collection already exists")
    } else {
      throw error
    }
  }
}

async function createExpensesCollection() {
  const collectionId = COLLECTIONS.expenses

  try {
    await databases.createCollection(DATABASE_ID, collectionId, "Expenses", [
      Permission.read(Role.users()),
      Permission.create(Role.users()),
      Permission.update(Role.users()),
      Permission.delete(Role.users()),
    ])

    await databases.createStringAttribute(DATABASE_ID, collectionId, "projectId", 36, true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "category", 100, true)
    await databases.createFloatAttribute(DATABASE_ID, collectionId, "amount", true, 0)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "receiptId", 36, false)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "addedBy", 255, true)

    console.log("Expenses collection created")
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 409) {
      console.log("Expenses collection already exists")
    } else {
      throw error
    }
  }
}

async function createActivitiesCollection() {
  const collectionId = COLLECTIONS.activities

  try {
    await databases.createCollection(DATABASE_ID, collectionId, "Activities", [
      Permission.read(Role.users()),
      Permission.create(Role.users()),
    ])

    await databases.createStringAttribute(DATABASE_ID, collectionId, "userId", 36, true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "userName", 255, true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "action", 50, true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "target", 255, true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "targetType", 50, true)
    await databases.createStringAttribute(DATABASE_ID, collectionId, "details", 1000, false)

    console.log("Activities collection created")
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 409) {
      console.log("Activities collection already exists")
    } else {
      throw error
    }
  }
}

async function main() {
  console.log("Starting Appwrite schema setup...")
  console.log(`Endpoint: ${endpoint}`)
  console.log(`Project: ${projectId}`)

  if (!projectId || !apiKey) {
    console.error("Missing APPWRITE_PROJECT_ID or APPWRITE_API_KEY")
    process.exit(1)
  }

  await createDatabase()

  // Create collections with delay to avoid rate limits
  await createClientsCollection()
  await new Promise((r) => setTimeout(r, 1000))
  await createProjectsCollection()
  await new Promise((r) => setTimeout(r, 1000))
  await createTasksCollection()
  await new Promise((r) => setTimeout(r, 1000))
  await createTeamCollection()
  await new Promise((r) => setTimeout(r, 1000))
  await createQuotesCollection()
  await new Promise((r) => setTimeout(r, 1000))
  await createExpensesCollection()
  await new Promise((r) => setTimeout(r, 1000))
  await createActivitiesCollection()

  console.log("\nSchema setup complete!")
  console.log("\nAdd these environment variables to your project:")
  console.log(`NEXT_PUBLIC_APPWRITE_ENDPOINT=${endpoint}`)
  console.log(`NEXT_PUBLIC_APPWRITE_PROJECT=${projectId}`)
  console.log(`NEXT_PUBLIC_APPWRITE_DATABASE_ID=${DATABASE_ID}`)
  console.log(`NEXT_PUBLIC_APPWRITE_CLIENTS_COLLECTION_ID=${COLLECTIONS.clients}`)
  console.log(`NEXT_PUBLIC_APPWRITE_PROJECTS_COLLECTION_ID=${COLLECTIONS.projects}`)
  console.log(`NEXT_PUBLIC_APPWRITE_TASKS_COLLECTION_ID=${COLLECTIONS.tasks}`)
  console.log(`NEXT_PUBLIC_APPWRITE_TEAM_COLLECTION_ID=${COLLECTIONS.team}`)
  console.log(`NEXT_PUBLIC_APPWRITE_QUOTES_COLLECTION_ID=${COLLECTIONS.quotes}`)
  console.log(`NEXT_PUBLIC_APPWRITE_EXPENSES_COLLECTION_ID=${COLLECTIONS.expenses}`)
  console.log(`NEXT_PUBLIC_APPWRITE_ACTIVITIES_COLLECTION_ID=${COLLECTIONS.activities}`)
}

main().catch(console.error)
