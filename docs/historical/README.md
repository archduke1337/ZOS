# Historical design notes

These documents predate the current implementation and are kept only for
context. Do not treat them as a description of the product.

Known drift from the code:

- No UPI QR code generation, invoice logo, or PDF export exists. There is no
  `upiId` field anywhere (removed with the UPI deep-link rail); `upi` survives
  only as a payment-method label for manually recorded payments.
- There is no payment-method picker on the invoice form. Payment methods are
  recorded per payment (`paymentSchema`), not per invoice.
- Invoices are not emailed. Marking an invoice "sent" changes its status; an
  operator delivers the document out of band. A public client portal at
  `/portal` shows issued invoices and quotes read-only.

The authoritative references are `README.md`, `lib/appwrite/schema.ts` and the
current Invoices screen.
