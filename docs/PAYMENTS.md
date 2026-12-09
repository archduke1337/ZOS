# Online invoice payments

Status: **Razorpay wired, awaiting keys.** The Razorpay account is activated;
add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` to
the deployment environment and gateway buttons enable with no code change.
Easebuzz remains scaffold-only (unconfigured renders disabled). UPI deep
links on invoices that carry a `upiId` already work today (they need no
account).

## What's wired

- `lib/payments/upi.ts` — UPI deep-link builder (`upi://pay?...`, amount
  prefilled, invoice number as the reference)
- `lib/payments/razorpay.ts` — payment-link payload + creation call
  (`POST https://api.razorpay.com/v1/payment_links/`, amount in paise,
  reference derived from the invoice id)
- `lib/payments/easebuzz.ts` — hosted-payment form builder with the SHA-512
  hash (`key|txnid|amount|productinfo|firstname|email|udf1…udf10|salt`);
  the browser POSTs the signed form to Easebuzz
- `lib/payments/config.ts` — server-only env reading; the browser only ever
  receives provider names and configured/not-configured flags
- Server actions in `lib/appwrite/data-actions.ts`:
  - `getPaymentProviders()` — flags for the UI (any signed-in user)
  - `createStaffPaymentLink()` — administrators (`requireFinanceWrite`),
    amount = remaining balance
  - `createPortalPaymentLink()` — the linked client, own issued invoices only

Links are created for the **remaining balance**, never the invoice total, and
draft/cancelled/paid invoices are rejected before any provider call.

## Reconciliation (Razorpay webhook)

`POST /api/webhooks/razorpay` (the one sanctioned API route, see AGENTS.md)
verifies the `x-razorpay-signature` HMAC over the raw body, then records
`payment_link.paid` events transactionally via `lib/payments/record.ts`:
idempotent by provider payment id (stored in the payment `reference`),
capped at the remaining balance, and syncing invoice status through the
same pure state machine as staff-recorded payments. Browser callbacks are
never trusted. Verified live: unsigned/tampered requests get 401, signed
events for unknown invoices acknowledge without writes, other event types
are ignored. Easebuzz reconciliation is not built (provider not connected).

## To go live

1. Add `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` (test keys first) to the
   deployment environment.
2. In the Razorpay dashboard, create a webhook pointing at
   `https://<your-domain>/api/webhooks/razorpay` with event `payment_link.paid`
   and set its secret as `RAZORPAY_WEBHOOK_SECRET`. For workspace-subdomain
   deployments the invoice's database is resolved from the request host, so
   use the workspace host as the webhook URL.
3. Smoke-test one small invoice end-to-end: create the link from the staff
   invoice view (or portal), pay with a test instrument, and confirm the
   payment row + status sync appear without any manual Record Payment step.
Notes from the Razorpay docs audit: links are created with
`accept_partial: false` (so `payment_link.partially_paid` should never fire
for ours — if partial links are ever enabled, handle that event too);
amounts below ₹1 are rejected client-side (Razorpay's INR minimum is 100
paise); each creation gets a unique `reference_id` (Razorpay rejects
duplicates); and if you rotate the webhook secret, in-flight retries signed
with the old secret will fail verification until they expire.

4. Easebuzz, when its KYC completes: set `EASEBUZZ_MERCHANT_KEY` /
   `EASEBUZZ_SALT`, start with `EASEBUZZ_ENV=test`, then `production`. Its
   webhook reconciliation is future work (response-hash verification).
