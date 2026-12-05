# ZOS codebase review

The review covers application routes, shared UI primitives, feature components, static assets, Appwrite schema and server actions, provisioning scripts, tests, configuration and documentation. Zocav Studios built ZOS for small client-service teams.

## Product and interface

| Surface | Findings and decisions |
| --- | --- |
| Homepage | The previous homepage described a broad product through a billing slogan. The revised page identifies the audience and explains client management, delivery, staffing and billing. The primary action follows the deployment’s signup policy. |
| Login, signup, access, invitations, organization registration | Each screen represents a step in the account lifecycle. Signup creates an account. Organization registration, administrator assignment or an invitation provides workspace access. The invitation survives sign-in and signup navigation. |
| Workspace navigation and search | The flat sidebar used different desktop and mobile markup. A shared navigation component now groups destinations by responsibility and identifies the current page. Profile is available from the account menu. |
| Overview, activity and reports | These pages share their hierarchy and use specific descriptions. Payment reporting uses recorded amounts and dates. See Financial reporting definitions below. |
| Clients, projects, tasks and milestones | Clients and delivery have separate navigation groups. Status changes and task reassignment support keyboard and touch. |
| Team and time logs | Team shows task allocation against a 40-hour weekly capacity. Workspace access and project staffing are separate. Per-person schedules and holidays are absent from the capacity calculation. |
| Services and case studies | Services include deliverables. Case studies record project outcomes. Both live in the agency group. |
| Quotes, invoices, budgets and expenses | Staff and portal terminology now align. Check partial payments, cancellations, and retries against staging transactions. Historical UPI notes describe logo, QR and PDF features absent from the current invoice component. |
| Documents | Workspace buckets use expiring file links. Uploads can retry with the same ID. Interrupted uploads with no document row can still need storage reconciliation. |
| Client portal | Mobile navigation retains text labels. Queries scope data to the linked client, exclude drafts, and return fields used by the screens. |
| Assets and components | Removed two unused logo assets and the unused PWA manifest. HeroUI powers buttons, inputs, cards, tables, dialogs, drawers, menus, and selectors. |

## Backend and operations

- Next.js routes render feature components. Server actions use Appwrite, with role and client-link checks in server guards. Proxy checks the host and provides an early session check.
- Workspace hosts resolve to separate databases and private buckets. Organization registration claims a provisioned workspace. Apply changes to schema, runtime IDs and setup together. The activity backfill scripts operate on the configured database and must be pointed at each intended workspace.
- Current admin and member distinctions mainly affect workspace access management. Many finance and project writes use the general staff guard. Define finer-grained capabilities with the intended agency roles before changing those permissions.
- CI runs lint, unit tests and a production build. Tests cover validation, error normalization, signup policy, invite tokens, and workspace resource IDs. Production error rates and authenticated Appwrite behavior require access to telemetry and a configured Appwrite project.

## Documentation

- [HeroUI React MCP](https://github.com/heroui-inc/heroui-mcp)
- [Appwrite TablesDB queries](https://appwrite.io/docs/products/databases/queries)
- [Next.js Proxy](https://nextjs.org/docs/app/getting-started/proxy)

## Financial reporting definitions

Payments received comes from recorded payment rows. Reports attribute payments to their payment date and expenses to their expense date, with record creation as the fallback when an expense date is absent. Period comparisons use adjacent UTC calendar-day windows of equal length. The monthly chart covers six UTC calendar months. An older invoice marked paid without a payment row stays out of outstanding balances. Its receipt cannot appear in payment-based reports until the underlying payment is recorded.

Outstanding is the remaining balance of sent, overdue, and partially paid invoices. Overdue is the portion of that balance past its due date or explicitly marked overdue. Payments less expenses is an operational cash and cost measure.

Runtime logs emit JSON events for sign-in and recording or deleting payments. The events contain the action, outcome, and duration in milliseconds. Aggregate by action and outcome to measure error rates. The application leaves log retention and alerting to the hosting environment.

## Board interactions

Project and task cards offer **Change status** in their action menus. The Team workload view offers **Reassign** for listed tasks, including the option to clear an assignment. These controls use the same server actions as drag and drop. Project-scoped task reads paginate in sort order and use the row ID to break ties.


## Release verification

Run lint, the test suite, the production build, and the production dependency audit. In a separate Appwrite project, provision the base database and two workspace slots before testing the following flows.

- Create an organization, sign in at its workspace address, and grant and revoke staff and client access.
- Use an invitation for a new account and an existing account. Verify an expired, revoked, or already used invitation cannot grant access.
- Confirm clients see only the records attached to them and can see issued quotes and invoices. Check both workspace addresses.
- Record partial and full payments, check invoice balance and Reports, and remove a payment. Confirm the invoice, balance, and payment history agree.
- Upload and download a file in each workspace. Test the real hosting request limit and retry a failed document operation.
- Review runtime action logs for sign-in and payment failures. Measure error rates after the deployment begins receiving traffic.

Changes to financial or project write permissions require an agreed role policy. Individual capacity targets and holidays need a scheduling policy and supporting data.
