# Set up Appwrite for ZOS

1. In Appwrite Cloud or your self-hosted instance, create a project and enable email and password authentication. Register the hostname of your web application in the project’s platform settings. Also in the Console (Auth → Settings): **disable public account creation** if the app's own signup policy should be the only way in — the Next.js sign-up gate (`SIGNUP_MODE`) cannot stop direct calls to the public Appwrite API. Enable **email verification** (or set `REQUIRE_VERIFIED_EMAILS=1` in the app after confirming verification mail arrives), and review the project's abuse/rate-limit and session-lifetime settings; the app adds only a light in-process throttle on top.
2. Copy `.env.example` to `.env.local`. Set the Appwrite endpoint and project ID, choose a database ID, and configure the runtime and provisioning keys below.
3. Create the first administrator account in Appwrite Auth. Set `APPWRITE_BOOTSTRAP_ADMIN_USER_ID` to that account ID and run `npm run setup-db`. The script creates or updates the TablesDB resources, seeds roles, and makes the storage buckets private. Clear the bootstrap variable after setup.
4. Start the app, sign in as the administrator, and confirm that Team shows the access directory and invitations. Create a test client and confirm they can sign into the linked portal.

The schema in `lib/appwrite/schema.ts` and the resource IDs in `lib/appwrite/config.ts` are used by the application and setup script. Run setup after changes to the schema or resource IDs.

## Appwrite keys

| Key | Scopes |
| --- | --- |
| `APPWRITE_SETUP_API_KEY` | Databases, tables, columns, indexes, and rows read/write. Buckets write. Users read when bootstrapping. |
| `APPWRITE_API_KEY` | Rows read/write, files read/write, tokens write, users read, and sessions write. |

Keep both keys in server or provisioning environments. If a dedicated provisioning key is absent, setup uses the runtime key and needs its provisioning scopes. When Appwrite reports a missing scope, check the reported scope against the key used by that operation.

## Resetting from scratch

`npm run setup-db:reset -- --force` deletes the target database wholesale (every table, row and index — registry tables included on the apex database) and the three storage buckets with their files, then recreates everything empty from `lib/appwrite/schema.ts` and re-seeds the default roles. The script refuses to reset without `--force`. This is destructive and irreversible: all workspace data in that database is lost. With `--slot <id>` it resets only that workspace's database (`zos_<slot>`) and its buckets, leaving the registry database untouched. After a reset, recreate the first administrator (`npm run create-owner`) before signing in as staff. Routine schema syncs should use plain `npm run setup-db`, which never deletes data; dropping columns that were removed from `schema.ts` now requires an explicit `--prune` flag, and type/size drift on existing columns is reported but never auto-altered.

## Organization registration

Set `ZOS_WORKSPACE_DOMAIN` to the canonical application host, such as `zos.zocav.tech`. Route that host and its wildcard subdomains to the same deployment with HTTPS. Configure the ingress to preserve the requested Host. Appwrite sessions remain host-only, so users sign in on each workspace they use.

1. Run `npm run setup-db` against the existing agency database to install the organization registry. Existing records and bucket IDs continue to serve the apex host.
2. Run `npm run setup-db -- --slot north-studio` to prepare an empty workspace at `north-studio.zos.zocav.tech`. Each slot has its own database, roles and three private buckets. Use a fresh slot ID for each available workspace. The `zos_` resource prefix is reserved for these databases and buckets. Rerun the same command to apply schema updates to a workspace.
3. An account listed in `ZOS_PLATFORM_ADMINS` (comma-separated emails) can visit `/organizations/new` at the apex. Registration claims an available slot and assigns the first administrator in one Appwrite transaction; everyone else is refused — claiming mints a `super_admin`, so it is not open to any signed-in account. Each account can own one organization and can hold staff or portal roles in other workspaces. Supply more slots as capacity is consumed.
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
