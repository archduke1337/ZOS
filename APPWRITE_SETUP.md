# Appwrite Setup Guide for Zocav

## 1. Create Appwrite Project

1. Go to [Appwrite Cloud](https://cloud.appwrite.io) or your self-hosted instance
2. Create a new project named "Zocav"
3. Note down your **Project ID**

## 2. Create API Key

1. Go to **Overview** → **Integrations** → **API Keys**
2. Create a provisioning API key in the same Appwrite project and set it as `APPWRITE_SETUP_API_KEY` in `.env.local`. The setup script uses TablesDB. Grant these scopes:
   - `databases.read`, `databases.write`
   - `tables.read`, `tables.write`
   - `columns.read`, `columns.write`
   - `indexes.read`, `indexes.write`
   - `rows.read`, `rows.write`
   - `buckets.write`
   - `users.read` if bootstrapping the first administrator
3. Keep the application API key in `APPWRITE_API_KEY`. The app uses `rows.read`, `rows.write`, `files.read`, `files.write`, `users.read` (account lookup), `tokens.write` (five-minute staff download links), and the auth scopes required by its account operations. If `APPWRITE_SETUP_API_KEY` is empty, setup falls back to `APPWRITE_API_KEY` and that key also needs the provisioning scopes.

Set scopes in the Appwrite Console. The values in `.env.example` are configuration placeholders. Run `npm run setup-db` after saving the provisioning key. To bootstrap the first administrator, set `APPWRITE_BOOTSTRAP_ADMIN_USER_ID` to an existing Auth user ID before running setup. The script verifies that account and assigns `super_admin`. Clear the bootstrap setting after the first successful run.

## 3. Environment Variables

Configure these in `.env.local`. Copy the runtime settings to Vercel and keep the provisioning key local.

```env
# Appwrite Configuration
NEXT_PUBLIC_APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
NEXT_PUBLIC_APPWRITE_PROJECT=your-project-id-here
APPWRITE_PROJECT_ID=your-project-id-here
APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
APPWRITE_API_KEY=your-runtime-api-key
APPWRITE_SETUP_API_KEY=your-provisioning-api-key
APPWRITE_BOOTSTRAP_ADMIN_USER_ID=

# Database (create this in step 5)
NEXT_PUBLIC_APPWRITE_DATABASE_ID=zocav_db

# Collections (create these in step 6)
NEXT_PUBLIC_APPWRITE_CLIENTS_COLLECTION_ID=clients
NEXT_PUBLIC_APPWRITE_PROJECTS_COLLECTION_ID=projects
NEXT_PUBLIC_APPWRITE_TASKS_COLLECTION_ID=tasks
NEXT_PUBLIC_APPWRITE_TEAM_COLLECTION_ID=team
NEXT_PUBLIC_APPWRITE_QUOTES_COLLECTION_ID=quotes
NEXT_PUBLIC_APPWRITE_INVOICES_COLLECTION_ID=invoices
NEXT_PUBLIC_APPWRITE_EXPENSES_COLLECTION_ID=expenses
NEXT_PUBLIC_APPWRITE_ACTIVITIES_COLLECTION_ID=activities

# Storage Buckets (create these in step 7)
NEXT_PUBLIC_APPWRITE_AVATARS_BUCKET_ID=avatars
NEXT_PUBLIC_APPWRITE_RECEIPTS_BUCKET_ID=receipts
NEXT_PUBLIC_APPWRITE_FILES_BUCKET_ID=files
```

## 4. Enable Email/Password Auth

1. Go to **Auth** → **Settings**
2. Enable **Email/Password** authentication
3. Optionally configure email templates

## 5. Create Database

1. Go to **Databases** in the Appwrite Console
2. Click **Create Database**
3. Set Database ID to: `zocav_db`
4. Name it "Zocav Agency"

## 6. Create Collections

For each collection below, click **Create Collection** in your database:

### Collection: clients
- Collection ID: `clients`
- Permissions: 
  - Create: Users
  - Read: Users
  - Update: Users
  - Delete: Users

**Attributes:**
- `name` (String, size: 255, required)
- `industry` (String, size: 100, required)
- `totalSpend` (Float, required: no)
- `lastContact` (DateTime, required: no)
- `satisfaction` (Integer, min: 0, max: 100, required: no)
- `email` (Email, required)
- `phone` (String, size: 50, required: no)
- `lastUpdatedBy` (String, size: 255, required: no)

### Collection: projects
- Collection ID: `projects`
- Permissions: Users (all)

**Attributes:**
- `name` (String, 255, required)
- `clientId` (String, 36, required)
- `description` (String, 1000, required: no)
- `services` (String Array, required: no) - stores array of service names
- `teamMemberIds` (String Array, required: no) - stores array of team member IDs
- `budget` (Float, required)
- `spent` (Float, required: no)
- `priority` (String, 20, required: no) - values: "low", "medium", "high"
- `status` (String, 20, required) - values: "todo", "in-progress", "review", "done"
- `deadline` (DateTime, required)
- `progress` (Integer, 0-100, required: no)
- `lastUpdatedBy` (String, 255, required: no)

### Collection: tasks
- Collection ID: `tasks`
- Permissions: Users (all)

**Attributes:**
- `projectId` (String, 36, required)
- `name` (String, 255, required)
- `assigneeId` (String, 36, required: no)
- `dueDate` (DateTime, required: no)
- `priority` (String, 10, required) - values: "low", "medium", "high"
- `status` (String, 20, required) - values: "todo", "in_progress", "review", "done"
- `checklist` (String, 5000, required: no) - JSON stored as string
- `timeLogged` (Float, required: no)
- `comments` (Integer, required: no)

### Collection: team
- Collection ID: `team`
- Permissions: Users (all)

**Attributes:**
- `name` (String, 255, required)
- `role` (String, 100, required)
- `email` (Email, required)
- `avatarId` (String, 36, required: no)
- `userId` (String, 36, required: no)

### Collection: quotes
- Collection ID: `quotes`
- Permissions: Users (all)

**Attributes:**
- `clientId` (String, 36, required)
- `services` (String, 5000, required) - JSON stored as string
- `total` (Float, required)
- `status` (String, 20, required) - values: "draft", "sent", "accepted", "rejected"
- `createdBy` (String, 255, required)
- `expiresAt` (DateTime, required)

### Collection: expenses
- Collection ID: `expenses`
- Permissions: Users (all)

**Attributes:**
- `projectId` (String, 36, required)
- `category` (String, 100, required)
- `amount` (Float, required)
- `receiptId` (String, 36, required: no)
- `addedBy` (String, 255, required)

### Collection: invoices
- Collection ID: `invoices`
- Permissions: Users (all)

**Attributes:**
- `clientId` (String, 36, required)
- `projectId` (String, 36, required)
- `invoiceNumber` (String, 50, required)
- `items` (String, 5000, required) - JSON array of line items
- `subtotal` (Float, required)
- `tax` (Float, required)
- `total` (Float, required)
- `status` (String, 20, required) - values: "draft", "sent", "paid", "overdue"
- `issueDate` (DateTime, required)
- `dueDate` (DateTime, required)
- `paidDate` (DateTime, required: no)
- `paymentMethod` (String, 100, required: no)
- `notes` (String, 1000, required: no)
- `relatedExpenses` (String Array, required: no) - stores array of expense IDs
- `relatedQuotes` (String Array, required: no) - stores array of quote IDs
- `createdBy` (String, 255, required)

### Collection: activities
- Collection ID: `activities`
- Permissions: Users (all)

**Attributes:**
- `userId` (String, 36, required)
- `userName` (String, 255, required)
- `action` (String, 50, required)
- `target` (String, 255, required)
- `targetType` (String, 50, required)
- `details` (String, 1000, required: no)

## 7. Create Storage Buckets

Run `npm run setup-db` to create or update the avatars, receipts and documents buckets. It removes bucket-level client grants and disables file-level grants. Staff download links expire after five minutes. Apply the runtime key scopes before running setup on an existing deployment.

## 8. Platform Configuration

1. Go to **Overview** → **Integrations** → **Platforms**
2. Add a **Web** platform:
   - Name: "Zocav Web"
   - Hostname: `localhost` (for development)
3. For production, add another platform with your Vercel domain

## 9. Test Your Setup

1. Go to your app at `/signup`
2. Create a test account
3. Login and verify the dashboard loads
4. Try creating a client or project to ensure collections are working

## Updating Projects Collection (Add New Fields)

If you're getting "Unknown attribute" errors when creating projects, you need to add the new attributes to your Appwrite projects collection:

### Steps to Add New Attributes:

1. Go to **Databases** → **zocav_db** → **projects collection**
2. Click **Attributes** tab
3. Add these attributes if they don't exist:

**Add `description` attribute:**
- Name: `description`
- Type: String
- Size: 1000
- Required: No
- Encrypted: No

**Add `teamMemberIds` attribute:**
- Name: `teamMemberIds`
- Type: String (Array)
- Size: 255
- Required: No
- Encrypted: No

**Add `priority` attribute:**
- Name: `priority`
- Type: String
- Size: 20
- Required: No
- Encrypted: No
- Default Value: "medium"

4. Save and verify all attributes appear in the collection

## Troubleshooting

**"Unknown attribute: teamMemberIds" or "Unknown attribute: description"**
- Follow the "Updating Projects Collection" section above to add the missing attributes
- Make sure you're adding them to the **projects** collection, not another collection
- Verify the attribute names match exactly (case-sensitive)

**"Project with the requested ID could not be found"**
- Verify `NEXT_PUBLIC_APPWRITE_PROJECT` matches your Project ID exactly
- Check that the endpoint URL is correct

**"Collection with the requested ID could not be found"**
- Ensure all collections are created with the exact IDs specified above
- Verify collection environment variables are set correctly

**"Bucket with the requested ID could not be found"**
- Create the storage buckets with the exact IDs specified
- Verify bucket environment variables are set

**Authentication fails**
- Make sure Email/Password auth is enabled in Auth settings
- Check that your domain is added in Platform settings

## Organization registration

Set `ZOS_WORKSPACE_DOMAIN` to the canonical application host, such as `agency.example.com`. Route that host and its wildcard subdomains to the same deployment with HTTPS. Configure the ingress to preserve the requested Host. Appwrite sessions remain host-only, so users sign in on each workspace they use.

1. Run `npm run setup-db` against the existing agency database to install the organization registry. Existing records and bucket IDs continue to serve the apex host.
2. Run `npm run setup-db -- --slot north-studio` to prepare an empty workspace at `north-studio.agency.example.com`. Each slot has its own database, roles and three private buckets. Use a fresh slot ID for each available workspace. The `zos_` resource prefix is reserved for these databases and buckets. Rerun the same command to apply schema updates to a workspace.
3. A signed-in account at the apex can visit `/organizations/new`. Registration claims an available slot and assigns the first administrator in one Appwrite transaction. Each account can own one organization and can hold staff or portal roles in other workspaces. Supply more slots as capacity is consumed.
4. The owner signs in on the assigned workspace host. Staff and clients use that address when registering and requesting access. Roles and client links are local to that workspace.

Production rollout requires an Appwrite version supporting TablesDB transactions across databases in one project. Verify organization creation, concurrent claims, staff assignment, client linking, billing and private file downloads using two slots in staging. Provisioning credentials belong only in the setup environment.

## Staff and client invitations

Run `npm run setup-db` and apply the same schema update to each organization with `npm run setup-db -- --slot <workspace-id>`. The migration adds the invitation table and indexes.

On Team, create an invitation using the recipient's email and choose staff or a client portal. Copy the link and deliver it to that recipient. Invitees can create an account when signups are enabled or sign in with their existing account. The link expires in seven days and can be revoked from Team before acceptance. Assign administrators under Workspace access.

Staging checks should cover administrator creation and revocation, acceptance by new and existing accounts, recipient mismatch, expiration, repeated acceptance, and rejection on another workspace host.

### Reviewing and removing access

Administrators can review staff accounts and client portal links under **Team → Current access**. Removing access is local to that workspace. The account, previous activity, and project records remain available to the administrators who manage them.

Workspace owners can assign administrator access and manage other administrators. Administrators can manage staff members and client portal links. To change a workspace owner, use the deployment’s owner provisioning process. Staging checks should cover administration by both roles and access on a new request after removal.

### Document storage and recovery

Apply the database setup command to each workspace to add the document file lookup index. The application accepts files up to 50 MB. The reverse proxy or hosting provider must also accept requests of that size.

Retry a failed upload from the open dialog to reuse its upload ID. If an interrupted upload leaves a storage object without a document row, operators can correlate the file ID with the document row ID before clearing it. A failed deletion can be retried even if the storage file was removed before Appwrite acknowledged the document row deletion.
