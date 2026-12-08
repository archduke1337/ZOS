# Hardening pass — what changed and what was deliberately left

This pass followed a full-repository audit. Each item below survived an
adversarial review: anything that looked like a defect but wasn't worth the
change risk was left alone, on purpose.

## Changed

| Area | Change | Files |
| --- | --- | --- |
| Invoice/payment rules | Extracted the status machine, overpayment check, and "totals may not fall below paid" into pure functions with 11 unit tests | `lib/finance/invoice-state.ts`, `tests/invoice-state.test.ts` |
| Payment flow | Added an orchestration test that mirrors `recordPayment` / `deletePayment` / `updateInvoice` step for step against an in-memory store with rollback | `tests/payment-flow.test.ts` |
| Transaction staging | `stageInvoiceForPayment` reads the row then stages a write to a real attribute instead of an empty `data: {}` payload, which is not guaranteed to be accepted | `lib/appwrite/data-actions.ts` |
| Audit trail | Payment deletion, expense update/delete, budget update/delete, installment create/update/delete, time-log deletion, service deletion now write `activities` rows | `lib/appwrite/data-actions.ts` |
| Error contract | A `mutate(context, fn)` wrapper normalizes failures for every mutating action that previously threw raw Appwrite errors | `lib/appwrite/data-actions.ts` |
| Validation | `updateClient` now validates its id; `addTaskComment` validates `taskId` | `lib/appwrite/data-actions.ts` |
| Config | An empty database id now fails with a named configuration error instead of an opaque `unavailable` | `lib/workspaces/current.ts` |
| Query building | `buildQueries` never emits a second `Query.limit` | `lib/appwrite/data-actions.ts` |
| Money totals | `summarizeCollections` returns `invoiced`; dashboard and portal now share one cents-based calculation | `lib/finance/collections.ts` |
| Polling | The command palette no longer starts a 30 s poll for five collections on every page, and defers filtering so typing stays responsive | `hooks/use-data.ts`, `components/dashboard/search-dialog.tsx` |
| Status colour | `destructive`, `success` and `warning` carry chroma again (they were identical greys), which also restores HeroUI's `--danger` | `app/globals.css` |
| Dead config | Deleted `tailwind.config.ts` (never read under Tailwind v4), dropped `tailwindcss-animate` and `date-fns`, replaced the phantom `Geist Mono` font stack | `package.json`, `app/globals.css` |
| Role seeds | Roles no longer seed permission strings that nothing enforces | `lib/appwrite/schema.ts` |
| Docs | The misleading `INVOICE_*` design notes moved to `docs/historical/` with a drift note | `docs/historical/` |

## Deliberately not changed
- **CSP.** The current header has no `script-src`, so it does not mitigate XSS.
  Tightening it requires a browser session to verify that HeroUI/React Aria
  inline styles and Next's bootstrap scripts still run; without a visual check a
  wrong policy whites out the app. Treat this as a task, not a one-line edit.
- **`window.confirm` for 14 deletions.** It is accessible by default and
  impossible to get wrong. The real issue is that three destructive idioms
  coexist; picking one per risk class is a product decision, and migrating all
  14 calls for its own sake adds focus-trap risk.
  _Update (2026-12): deletions now route through `confirmDelete` in
  `lib/ui/confirm.ts` — one prompt shape for every destructive action, with
  the two remaining bare confirms reserved for non-delete status changes
  (invoice cancellation, portal quotation responses)._
- **Optimistic concurrency.** Edit forms send explicit `null` for fields the
  operator cleared, which is correct for an explicit submit. Version columns on
  nine tables are not justified by any observed conflict.
- **`getWorkspaceAccessDirectory`.** Its batched account lookups are bounded,
  admin-only and render once; switching to `users.list` is not worth the risk.
- **Splitting `data-actions.ts`.** Its single consistent shape is what keeps
  cross-entity invoice/item/payment rules coherent. Testability came from the
  pure-function extraction instead.
- **Prettier.** The repo mixes semicolon styles by design (see `AGENTS.md`);
  reformatting everything would bury real changes.
