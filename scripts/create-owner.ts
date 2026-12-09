/**
 * Create the first workspace owner.
 *
 *   npm run create-owner -- --email owner@agency.com [--name "Owner"] [--slot my-agency] [--force]
 *
 * The password is read from --password, then OWNER_PASSWORD, otherwise generated
 * and printed once. Prefer the environment variable: an argument is visible in
 * the process list and in shell history.
 *
 * Solves the bootstrap problem: sign-in needs an Appwrite Auth user, and a new
 * account has no role, so nobody can reach the app on a fresh deployment. This
 * creates (or reuses) the account, grants it the super_admin role in the target
 * workspace, and prints the credentials to sign in with.
 *
 * Run `npm run setup-db` first so the roles table exists.
 */

import path from "node:path"
import { randomBytes } from "node:crypto"
import { Client, ID, Query, TablesDB, Users } from "node-appwrite"
import dotenv from "dotenv"
import { validateSlot as validateSlotId } from "../lib/workspaces/resources"

dotenv.config({
  path: [
    path.resolve(process.cwd(), ".env.local"),
    path.resolve(process.cwd(), ".env"),
  ],
})

const ENDPOINT = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || process.env.APPWRITE_ENDPOINT
const PROJECT_ID = process.env.NEXT_PUBLIC_APPWRITE_PROJECT || process.env.APPWRITE_PROJECT_ID
const API_KEY = (process.env.APPWRITE_SETUP_API_KEY || process.env.APPWRITE_API_KEY || "").trim()
const WORKSPACE_DOMAIN = process.env.ZOS_WORKSPACE_DOMAIN?.trim()

const ROLES_TABLE = process.env.NEXT_PUBLIC_AMS_ROLES_COLLECTION_ID || "roles"
const USER_ROLES_TABLE = process.env.NEXT_PUBLIC_AMS_USER_ROLES_COLLECTION_ID || "user_roles"

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`)
  if (index < 0) return undefined
  const value = process.argv[index + 1]
  return value && !value.startsWith("--") ? value : ""
}

function flag(name: string): boolean {
  return process.argv.includes(`--${name}`)
}

function fail(message: string): never {
  console.error(`\n❌ ${message}\n`)
  process.exit(1)
}

function validateSlot(slot: string) {
  try {
    return validateSlotId(slot)
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Invalid workspace ID.")
  }
}

const slot = arg("slot") ? validateSlot(arg("slot")!) : null
const databaseId = slot
  ? `zos_${slot}`
  : process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID?.trim()

const email = arg("email")?.trim().toLowerCase()
const name = (arg("name") || "Workspace owner").trim()
const password = arg("password") || process.env.OWNER_PASSWORD || randomBytes(18).toString("base64url")
const generatedPassword = !arg("password") && !process.env.OWNER_PASSWORD

async function main() {
  if (!ENDPOINT || !PROJECT_ID) fail("Set NEXT_PUBLIC_APPWRITE_ENDPOINT and NEXT_PUBLIC_APPWRITE_PROJECT in .env.local.")
  if (!API_KEY) fail("Set APPWRITE_API_KEY (or APPWRITE_SETUP_API_KEY) in .env.local.")
  if (!databaseId) fail("Set NEXT_PUBLIC_APPWRITE_DATABASE_ID, or pass --slot <workspace>.")
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    fail(
      `"${email ?? ""}" is not a complete email address. Pass --email founder@yourdomain.com.\n` +
      "   Appwrite stores accounts by email, so it needs a domain, not just the mailbox name.",
    )
  }
  if (password.length < 8) fail("Appwrite requires passwords of at least 8 characters.")

  const client = new Client().setEndpoint(ENDPOINT!).setProject(PROJECT_ID!).setKey(API_KEY)
  const databases = new TablesDB(client)
  const users = new Users(client)

  const roles = await databases.listRows({ databaseId: databaseId!, tableId: ROLES_TABLE, queries: [
    Query.equal("name", "super_admin"),
    Query.limit(1),
  ] }).catch((error: unknown) => {
    const code = (error as { code?: number }).code
    if (code === 404) fail(`Roles table not found in database "${databaseId}". Run \`npm run setup-db\` first.`)
    if (code === 401 || code === 403) fail("The API key was rejected. Grant it the tables and users scopes listed in APPWRITE_SETUP.md.")
    throw error
  })

  const superAdmin = roles.rows[0]
  if (!superAdmin) fail(`No super_admin role in "${databaseId}". Run \`npm run setup-db\` first.`)

  // Refuse before creating an account: a workspace should not silently acquire
  // a second owner because someone re-ran the command by mistake.
  const administrators = await databases.listRows({ databaseId: databaseId!, tableId: USER_ROLES_TABLE, queries: [
    Query.equal("role", superAdmin.$id),
    Query.limit(1),
  ] })
  if (administrators.rows.length > 0 && !flag("force")) {
    console.error(
      `\n\u26a0\ufe0f  "${databaseId}" already has an owner, so no account was created.\n` +
      "   Use that owner to invite people from Team \u2192 Workspace invitations.\n" +
      "   Pass --force only if you deliberately want an additional owner.\n",
    )
    process.exit(1)
  }

  const existing = await users.list({ queries: [Query.equal("email", email!), Query.limit(1)] })
  let userId: string
  let created = false
  if (existing.users.length > 0) {
    userId = existing.users[0].$id
    console.log(`• Reusing the existing Appwrite account ${email}. The password is unchanged.`)
    // A pre-claimed address with attacker-chosen credentials would silently
    // become owner here; make the operator look at that before proceeding.
    const existingAccount = existing.users[0] as unknown as { emailVerification?: unknown }
    if (existingAccount.emailVerification !== true) {
      console.warn("  ! WARNING: this account's email is NOT verified. If someone else pre-registered this address, they now control the owner account.")
    }
  } else {
    const account = await users.create({ userId: ID.unique(), email: email!, password, name })
    userId = account.$id
    created = true
  }

  const link = await databases.listRows({ databaseId: databaseId!, tableId: USER_ROLES_TABLE, queries: [
    Query.equal("userId", userId),
    Query.limit(1),
  ] })
  const assignment = link.rows[0]

  if (assignment) {
    const roleId = typeof assignment.role === "string" ? assignment.role : (assignment.role as { $id?: string } | null)?.$id
    if (roleId === superAdmin.$id) {
      console.log(`• ${email} is already a super_admin of this workspace.`)
    } else if (!flag("force")) {
      fail(`${email} already has a different role. Re-run with --force to promote them to super_admin.`)
    } else {
      await databases.updateRow({ databaseId: databaseId!, tableId: USER_ROLES_TABLE, rowId: assignment.$id, data: { role: superAdmin.$id } })
      console.log(`• Promoted ${email} to super_admin.`)
    }
  } else {
    await databases.createRow({ databaseId: databaseId!, tableId: USER_ROLES_TABLE, rowId: userId, data: {
      userId,
      role: superAdmin.$id,
    } })
    console.log(`• Granted ${email} the super_admin role.`)
  }

  if (created) {
    await users.updatePrefs({ userId, prefs: { mustChangePassword: true } })
    console.log("• The new owner must change this password at first sign-in.")
  }

  const loginUrl = slot && WORKSPACE_DOMAIN ? `https://${slot}.${WORKSPACE_DOMAIN}/login` : "/login"
  console.log("\n✅ Owner ready\n")
  console.log(`  Workspace: ${databaseId}`)
  console.log(`  Sign in:   ${loginUrl}`)
  console.log(`  Email:     ${email}`)
  if (created) {
    console.log(`  Password:  ${password}`)
    if (generatedPassword) console.log("             (generated once; change it from Profile after signing in)")
  } else {
    console.log("  Password:  unchanged — use the account's current password")
  }
  console.log("\n  Everyone else joins through Team → Workspace invitations.\n")
}

main().catch((error: unknown) => {
  console.error("\n❌ create-owner failed:", error instanceof Error ? error.message : error)
  process.exit(1)
})
