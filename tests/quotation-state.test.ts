import assert from "node:assert/strict"
import test from "node:test"
import { AppError } from "../lib/errors"
import { assertQuotationEditable, isQuotationFrozen } from "../lib/finance/quotation-state"

test("accepted and rejected quotations are frozen, drafts and sent are editable", () => {
  assert.equal(isQuotationFrozen("accepted"), true)
  assert.equal(isQuotationFrozen("rejected"), true)
  for (const status of ["draft", "sent", "expired"]) {
    assert.equal(isQuotationFrozen(status), false, status)
    assert.doesNotThrow(() => assertQuotationEditable(status))
  }
})

test("frozen quotations reject edits with an invalid AppError", () => {
  for (const status of ["accepted", "rejected"]) {
    assert.throws(
      () => assertQuotationEditable(status),
      (error: unknown) => error instanceof AppError && error.code === "invalid" && /Mark it as sent/.test(error.message),
    )
  }
})
