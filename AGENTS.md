# AGENTS.md

Instructions for coding agents working in this repository.

## Commands

- `npm run lint` - ESLint (run before finishing any change)
- `npm run test` - node:test suites via tsx
- `npm run build` - Next.js production build (type-checks too)
- `npm run dev` - local dev server
- `npm run setup-db` - provision Appwrite collections/indexes/roles (needs `.env.local`)

`node_modules` and `.env.local` are usually absent in a fresh checkout. If they are missing, say that lint/build/tests could not be run instead of guessing they passed.

## Architecture rules

- Routes in `app/` stay thin: a server component that renders one client component from `components/<module>/`.
- All data access goes through server actions in `lib/appwrite/data-actions.ts` / `auth-actions.ts`. Do not add API routes or fetch Appwrite directly from client components. The one exception is `app/api/webhooks/razorpay/route.ts`: gateway webhooks cannot be server actions, so that handler verifies the Razorpay HMAC signature over the raw body and delegates to `lib/payments/record.ts`. Never add payment-accepting logic to a route without signature verification. The second exception is `app/api/cron/reminders/route.ts`: Vercel Cron cannot invoke server actions, so that handler verifies the `CRON_SECRET` Bearer token and delegates to `lib/cron/reminders.ts` (no user session — the secret is the auth boundary, see that module).
- Every staff-facing action must resolve access through `lib/auth/guards.ts` (`requireStaff()` or `createStaffClient()`). Portal-facing actions use `requireUser()` plus explicit client scoping (`getMyClient()`).
- Money documents (invoices, items, payments, quotations, budgets, installments) must use `requireFinanceWrite()` instead of `requireStaff()`: those are administrator-only. The role policy lives in `lib/auth/capabilities.ts` as pure functions with tests; change it there, not inline in an action.
- Validate every action argument with the shared Zod schemas using `assertInput` (full payload) or `assertUpdate` (partial update, skips `undefined`/unknown keys, retains explicit `null` clears) from `lib/validations/validate.ts`. Add a schema to `lib/validations/` if one is missing.
- Throw `AppError` from `lib/errors.ts` for expected failures; let `toActionError` normalize unexpected Appwrite errors.
- `lib/appwrite/schema.ts` is the single source of truth for the Appwrite database. If you change it, `npm run setup-db` must be able to apply the change, and existing data migrations belong in `scripts/`.

## Conventions

- TypeScript strict mode, path alias `@/*`, 2-space indent, double quotes, no semicolons in app code (some `lib/appwrite` files use semicolons - match the file you edit).
- UI primitives live in `components/ui/` (HeroUI v3 + Tailwind). Use them instead of introducing a new component library.
- Data hooks live in `hooks/use-data.ts` and wrap server actions with SWR.
- Keep Appwrite SDK types (`Models.Document`) in `lib/appwrite/types.ts`.
- No comments unless they explain non-obvious intent.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
