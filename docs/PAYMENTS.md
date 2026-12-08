# Online invoice payments

Status: **scaffolded, not yet live.** The operator's Razorpay and Easebuzz
accounts are pending KYC, so no gateway keys are configured and every gateway
button renders disabled. UPI deep links on invoices that carry a `upiId`
already work today (they need no account).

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

## To go live (after KYC)

1. Set `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` (test keys first) and/or
   `EASEBUZZ_MERCHANT_KEY` / `EASEBUZZ_SALT` with `EASEBUZZ_ENV=test`, then
   flip Easebuzz to `production` with live credentials.
2. Smoke-test one small invoice end-to-end per provider: create link from the
   staff invoice view, pay it, confirm the callback lands on the invoices page.
3. **Reconciliation is not wired yet.** Payment links notify via webhooks, and
   AGENTS.md forbids API routes — webhook receivers need an explicit decision
   (Appwrite Function or a sanctioned route handler) plus signature
   verification (Razorpay `x-razorpay-signature`, Easebuzz response hash)
   before payments recorded at the gateway can mark invoices paid. Until then,
   staff record gateway payments manually via Record Payment; never trust the
   browser callback alone.
