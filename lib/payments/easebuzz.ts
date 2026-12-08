import "server-only"

import { createHash } from "node:crypto"
import { AppError } from "@/lib/errors"
import type { PaymentsConfig } from "./config"
import type { CreatedPaymentLink, PaymentLinkRequest } from "./types"

/**
 * Easebuzz hosted payments: the browser POSTs a signed form to Easebuzz.
 * Hash sequence (SHA-512):
 *   key|txnid|amount|productinfo|firstname|email|udf1|…|udf10|salt
 * with all ten UDFs empty for a plain invoice payment.
 */
export function buildEasebuzzHash(input: {
  key: string
  txnid: string
  amount: number
  productinfo: string
  firstname: string
  email: string
  salt: string
}): string {
  const amount = input.amount.toFixed(2)
  const sequence = [
    input.key, input.txnid, amount, input.productinfo, input.firstname, input.email,
    "", "", "", "", "", "", "", "", "", "",
    input.salt,
  ].join("|")
  return createHash("sha512").update(sequence).digest("hex")
}

/** Easebuzz caps txnid at 25 characters; derive a unique one from the invoice id. */
export function easebuzzTxnId(invoiceId: string, now: Date = new Date()): string {
  const stamp = now.getTime().toString(36)
  return `${invoiceId.replace(/[^A-Za-z0-9]/g, "").slice(-12)}${stamp}`.slice(0, 25)
}

export function buildEasebuzzForm(
  request: PaymentLinkRequest,
  callback: { surl: string; furl: string },
  config: PaymentsConfig,
): { url: string; fields: Record<string, string> } {
  const easebuzz = config.easebuzz
  if (!easebuzz.configured || !easebuzz.merchantKey || !easebuzz.salt) {
    throw new AppError("unavailable", "Easebuzz is not configured yet.")
  }

  const txnid = easebuzzTxnId(request.invoiceId)
  const productinfo = `Invoice ${request.invoiceNumber}`.slice(0, 100)
  const firstname = (request.customerName?.trim() || "Customer").slice(0, 60)
  const email = request.customerEmail?.trim() || ""
  const amount = request.amount.toFixed(2)
  const hash = buildEasebuzzHash({
    key: easebuzz.merchantKey, txnid, amount: request.amount, productinfo, firstname, email, salt: easebuzz.salt,
  })

  return {
    url: easebuzz.testMode ? "https://testpay.easebuzz.in/pay" : "https://pay.easebuzz.in/pay",
    fields: {
      key: easebuzz.merchantKey,
      txnid,
      amount,
      productinfo,
      firstname,
      email,
      phone: request.customerPhone?.trim() || "",
      surl: callback.surl,
      furl: callback.furl,
      hash,
    },
  }
}

export function createEasebuzzPayment(
  request: PaymentLinkRequest,
  callback: { surl: string; furl: string },
  config: PaymentsConfig,
): Extract<CreatedPaymentLink, { provider: "easebuzz" }> {
  const { url, fields } = buildEasebuzzForm(request, callback, config)
  return { provider: "easebuzz", url, fields }
}
