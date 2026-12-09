# ZOS

Agency operations and client portal software from Zocav Studios for small marketing, design, and web agencies. Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, and [Appwrite](https://appwrite.io) as the backend.

## Modules

| Area | Routes |
| --- | --- |
| Overview | `/dashboard` |
| Client management | `/clients` |
| Delivery | `/projects`, `/milestones`, `/tasks`, `/time-logs`, `/team` |
| Financials | `/quotes`, `/invoices`, `/budgets`, `/expenses` |
| Catalog & content | `/services`, `/case-studies`, `/documents` |
| Reporting & audit | `/reports`, `/activity` |
| Account and onboarding | `/profile`, `/login`, `/signup`, `/access`, `/invite`, `/organizations/new` |
| Client portal | `/portal`, `/portal/projects`, `/portal/invoices`, `/portal/quotes`, `/portal/account` |

## Architecture

```
app/                  Route entries (thin server components)
components/<module>/  Feature UIs ("use client")
components/ui/        HeroUI v3 design system primitives
lib/appwrite/         Appwrite clients, schema, server actions, types
lib/auth/             Authorization guards and sign-up policy
lib/finance/          Money arithmetic, collections summary, invoice/payment invariants
lib/validations/      Shared Zod schemas + server-side validation helpers
hooks/                SWR data hooks
scripts/              Database provisioning and backfill scripts
proxy.ts              Next.js Proxy (host and session routing)
```

- **No API routes.** All reads and writes go through server actions in `lib/appwrite/data-actions.ts` and `auth-actions.ts`.
- **Authorization** is centralized in `lib/auth/guards.ts`. Staff must hold an assigned `member`, `admin`, or `super_admin` role. Only admins can retain staff access when linked to a portal client. New signups receive no staff role.
- **Money documents** — invoices, quotations, payments, budgets and installments — require `requireFinanceWrite()`, i.e. an administrator. Members keep clients, projects, tasks, time logs, expenses, documents and the catalog. The policy itself is pure and tested in `lib/auth/capabilities.ts`.
- **Validation** happens server-side with the shared Zod schemas via `assertInput` / `assertUpdate` (`lib/validations/validate.ts`). Never trust action arguments, even if a form validated them.
- **Invoice and payment invariants** live in `lib/finance/invoice-state.ts` as pure functions (status transitions, overpayment, totals). They are unit-tested; change them there, not inside a transaction callback.
- **Mutations normalize errors** with `toActionError` (directly, via `withTransaction`, or via the `mutate()` wrapper in `data-actions.ts`). Uncaught Appwrite errors reach the browser as an opaque framework message, so a new mutating action must go through one of those three.
- **Roles are names, not capabilities.** `guards.ts` authorizes on `super_admin` / `admin` / `member`; the `roles.permissions` column is descriptive metadata and nothing enforces it.
- **The database schema** is defined once in `lib/appwrite/schema.ts` (collections, relationships, indexes, seed roles) and provisioned by `scripts/setup-database.ts`.

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in your Appwrite credentials
npm run setup-db            # create collections, attributes, indexes, roles
npm run create-owner -- --email you@agency.com   # create the first account
npm run dev
```

### First sign-in

Sign-in needs an Appwrite Auth user, and a new account holds no role, so a fresh
workspace starts with nobody able to reach it. `create-owner` closes that loop:
it creates the account if it does not exist, grants it `super_admin` in the
workspace database, and prints the sign-in address and password.

```bash
npm run create-owner -- --email you@agency.com --name "Your Name"
```

- The password is generated and printed once. Sign in, then change it from **Profile**.
- It refuses to add a second owner unless you pass `--force`, so re-running it by mistake changes nothing.
- Multi-workspace deployments need `--slot <workspace>`; single-workspace deployments read `NEXT_PUBLIC_APPWRITE_DATABASE_ID`.
- Everyone else joins through **Team → Workspace invitations**, or by an existing administrator promoting their account ID from the **access** screen.

Creating an account yourself does not grant workspace access. With `SIGNUP_MODE=invite` and no `SIGNUP_INVITE_CODE`, self-serve sign-up is refused and the
sign-up screen says so instead of collecting details that would be rejected.

### Staff access and database rollout

- Set `APPWRITE_BOOTSTRAP_ADMIN_USER_ID` to the first administrator's existing Appwrite Auth user ID before running setup. The setup key needs `users.read` for this step. The script will skip bootstrapping if the variable is empty.
- Review existing `member` assignments before rollout. Older versions automatically assigned this role at signup, so retain it only for verified staff.
- Run `npm run setup-db` to provision missing resources and reapply server-only permissions on existing application collections. The server API key must retain access to those collections.
- Invoice and payment writes require an Appwrite deployment with TablesDB transaction support.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APPWRITE_ENDPOINT` | yes | Appwrite API endpoint |
| `NEXT_PUBLIC_APPWRITE_PROJECT` | yes | Appwrite project ID |
| `NEXT_PUBLIC_APPWRITE_DATABASE_ID` | yes | Database ID. Every read fails fast with a configuration error if this is empty in single-workspace mode |
| `APPWRITE_API_KEY` | yes (server) | API key used by server actions and as a fallback for setup |
| `APPWRITE_SETUP_API_KEY` | no | Provisioning key for `npm run setup-db`. See `APPWRITE_SETUP.md` for its scopes |
| `SIGNUP_MODE` | no | `invite` (default), `open`, or `closed` |
| `SIGNUP_INVITE_CODE` | invite mode | Required invite code for self-serve sign-up |
| `NEXT_PUBLIC_SWR_REFRESH_INTERVAL` | no | Polling interval in ms (default `30000`, `0` disables). Search-only consumers never poll |
| `RESEND_API_KEY` | no (server) | Fallback invitation email via the direct Resend API when Appwrite Messaging fails. Without it, invitations still work: the link is displayed for you to deliver by hand |
| `ZOS_WORKSPACE_NAME` | no | Agency name used in invitation emails (defaults to "your workspace") |

Collection and bucket IDs default to their schema names; every one can be overridden with `NEXT_PUBLIC_AMS_*_COLLECTION_ID` / `NEXT_PUBLIC_AMS_*_BUCKET_ID` (see `lib/appwrite/config.ts`).

### Email

Invitations are the only message the app sends itself: Appwrite Messaging
first (`lib/email/appwrite.ts`, provider connected in the Console), with a
direct Resend API fallback (`lib/email/resend.ts`, `RESEND_API_KEY` + a
verified sender domain in the Resend dashboard) via `lib/email/send.ts`.
The send is best-effort: if both paths fail, the invitation is still created
and the admin is shown the link, so nothing is lost.

Password recovery links are sent by Appwrite Auth, not by the app, so they
need the project's SMTP settings filled in (Console → Settings → SMTP).
Resend works there too: host `smtp.resend.com`, port `465`, user `resend`,
password = the API key.

## Scripts

```bash
npm run dev                        # start the dev server
npm run build                      # production build
npm run lint                       # eslint
npm run test                       # node:test suites in tests/
npm run setup-db                   # provision resources and enforce collection permissions
npm run setup-db:reset             # drop and recreate everything (destructive)
npm run migrate:activity-projects  # migrate activities.projectId attribute
npm run backfill:activity-projects # backfill activities.projectId from targets
```

## Data model notes

- **Relationships:** the schema mixes two styles. Native Appwrite relationships get referential integrity from the database; plain string foreign keys are enforced by application code. When adding a new link, follow the pattern of the parent module and register an index in `schema.ts`.

  | Area | Native relationship | String FK (app-enforced) |
  | --- | --- | --- |
  | Identity | `user_roles.role → roles` | |
  | Clients | `client_users.client → clients` | |
  | Projects | `projects.client → clients`, `milestones.project → projects` | `tasks.projectId`, `tasks.milestoneId`, `expenses.projectId`, `case_studies.projectId` |
  | Financials | `budgets.project → projects`, `budget_installments.budget → budgets`, `quotations.client → clients`, `quotation_items.quotation → quotations`, `invoices.client → clients`, `invoice_items.invoice → invoices`, `invoice_payments.invoice → invoices` | `invoices.projectId`, `invoices.quotationId`, `invoices.installmentId` |
  | Documents | `document_links.document → documents` | `document_links.entityId` |
  | Catalog | `deliverables.service → services` | |
  | System | | `activities.targetId`, `activities.projectId` |
- **Aggregates:** Appwrite has no server-side aggregate queries, so dashboard totals are computed in memory by paging through collections with cursor pagination in `data-actions.ts`. If the dataset outgrows this, move to maintained counters or a dedicated analytics store.
- **Polling:** SWR polls every 30s by default. Appwrite Realtime is a possible replacement once collection permissions are set up for client-side subscriptions; set `NEXT_PUBLIC_SWR_REFRESH_INTERVAL=0` when that lands.

## Testing

Tests run with Node's built-in test runner through `tsx`:

```bash
npm run test
```

They cover pure modules (finance state machines and totals, capabilities, validation, destinations, signup/invite policy, email fallback, Razorpay payload/webhook parsing). Server actions depend on Appwrite credentials and are exercised manually against a staging project.

## Deployment

See the [Appwrite setup guide](APPWRITE_SETUP.md) for provisioning, workspace domains, and staging checks. Configure runtime variables on the hosting provider and keep `APPWRITE_API_KEY` server-side. For large uploads, check the hosting provider’s request limit.
