# Online invoice payments

Status: **Razorpay wired.** The Razorpay account is activated; with
`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in the
deployment environment the gateway button enables with no code change.
Razorpay is the only online rail (its checkout still offers UPI to payers);
staff can always record payments received by any means manually.

## What's wired

- `lib/payments/razorpay.ts` — payment-link payload + creation call
  (`POST https://api.razorpay.com/v1/payment_links/`, amount in paise,
  reference derived from the invoice id). Staff-created links pass the
  client's contact with `notify` set (`sms`/`email`/`whatsapp` — WhatsApp is
  silently no-op until enabled on the merchant account; verified live the API
  echoes `whatsapp:false` when it is not) and `reminder_enable: true`, so
  Razorpay messages the link and nudges the payer on its reminder schedule.
  The staff UI also offers copy + manual WhatsApp share, and resend buttons
  (`notify_by/sms|email`). Expiry field is `expire_by` (48h; without it
  Razorpay defaults to 6 months — caught by a live probe).
  Payment initiation needs only amount + optional customer contact: Razorpay
  cannot debit the payer — the client always authenticates themselves on the
  hosted payment page (UPI intent into GPay/PhonePe/etc., card, netbanking —
  whatever methods are enabled in Dashboard → Settings → Payment Methods).
  There is no push/collect API that charges a phone number directly.
  Links are standard all-methods links: the hosted page offers every method
  enabled on the merchant account (UPI intent on mobile / QR on desktop,
  cards, netbanking, wallets). A UPI-only variant (`upi_link: true`) exists
  and was verified live on this account, but standard links are used so
  payers are never restricted to a single method.
- `lib/payments/config.ts` — server-only env reading; the browser only ever
  receives provider names and configured/not-configured flags
- Server actions in `lib/appwrite/data-actions.ts`:
  - `getPaymentProviders()` — flags for the UI (any signed-in user)
  - `createStaffPaymentLink()` — administrators (`requireFinanceWrite`),
    amount = remaining balance
  - `createPortalPaymentLink()` — kept for compatibility; payment initiation
    is agency-controlled, so it now only returns the agency-issued active
    link (never mints one)

**Initiation is agency-controlled.** Links are minted by staff actions —
automatically when an invoice is sent (the create form's default-on toggle
sends + issues in one step), or manually from the invoice view. Links are
persisted (`payment_links`: URL, amount, 48h expiry; issuing a new one cancels
the previous live link at Razorpay) and surfaced in the client portal as a
"Pay invoice" button on pending invoices. The portal never creates links:
until the agency issues one, the client sees the pending balance with an
"agency will share the link" notice. Paid-but-unbookable webhook events land
in `gateway_events` for reconciliation.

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
are ignored.

## To go live

1. Add `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` (test keys first) to the
   deployment environment.
2. In the Razorpay dashboard, create a webhook pointing at
   `https://zos.zocav.tech/api/webhooks/razorpay` with event `payment_link.paid`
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
