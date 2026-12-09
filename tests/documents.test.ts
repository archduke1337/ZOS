import assert from "node:assert/strict"
import test from "node:test"
import { calculateDocumentTotals, lineAmount, roundMoney, splitTax, stateFromGstin } from "../lib/finance/documents"
import { AppError } from "../lib/errors"

test("document totals are calculated and rounded to cents", () => {
  const result = calculateDocumentTotals([
    { quantity: 1, unitPrice: 0.1 },
    { quantity: 1, unitPrice: 0.2 },
  ], 18, 0.03)
  assert.deepEqual(result, { subtotal: 0.3, taxAmount: 0.05, total: 0.32 })
  assert.equal(roundMoney(0.1 + 0.2), 0.3)
  assert.equal(roundMoney(1.005), 1.01)
  assert.equal(lineAmount(1.5, 2.25), 3.38)
})

test("document totals apply tax before discount and reject invalid totals", () => {
  assert.deepEqual(calculateDocumentTotals([{ quantity: 1, unitPrice: 100 }], 18, 10), {
    subtotal: 100,
    taxAmount: 18,
    total: 108,
  })
  assert.throws(() => calculateDocumentTotals([{ quantity: 1, unitPrice: 10 }], 0, 11), AppError)
  assert.throws(() => calculateDocumentTotals([{ quantity: 1, unitPrice: 10 }], 101), AppError)
  assert.throws(() => calculateDocumentTotals([], 0, 0), AppError)
})

test("document totals reject negative, nonfinite, and invalid quantities", () => {
  for (const quantity of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => calculateDocumentTotals([{ quantity, unitPrice: 1 }]), AppError)
  }
  assert.throws(() => calculateDocumentTotals([{ quantity: 1, unitPrice: -1 }]), AppError)
  assert.throws(() => calculateDocumentTotals([{ quantity: 1, unitPrice: Number.NaN }]), AppError)
})

test("splitTax splits intra-state tax evenly into CGST and SGST", () => {
  assert.deepEqual(splitTax(18, "Maharashtra", "Maharashtra"), { cgstAmount: 9, sgstAmount: 9, igstAmount: 0 })
  assert.deepEqual(splitTax(18, "  maharashtra ", "MAHARASHTRA"), { cgstAmount: 9, sgstAmount: 9, igstAmount: 0 })
})

test("splitTax halves always sum back to the tax amount (odd cents land in SGST)", () => {
  const split = splitTax(0.05, "Goa", "goa")
  assert.deepEqual(split, { cgstAmount: 0.03, sgstAmount: 0.02, igstAmount: 0 })
  assert.equal(roundMoney(split.cgstAmount + split.sgstAmount), 0.05)
  assert.deepEqual(splitTax(0, "Goa", "Goa"), { cgstAmount: 0, sgstAmount: 0, igstAmount: 0 })
})

test("splitTax charges IGST across states or when either state is unknown", () => {
  assert.deepEqual(splitTax(18, "Maharashtra", "Karnataka"), { cgstAmount: 0, sgstAmount: 0, igstAmount: 18 })
  assert.deepEqual(splitTax(18, "Maharashtra", null), { cgstAmount: 0, sgstAmount: 0, igstAmount: 18 })
  assert.deepEqual(splitTax(18, null, "Goa"), { cgstAmount: 0, sgstAmount: 0, igstAmount: 18 })
  assert.deepEqual(splitTax(18), { cgstAmount: 0, sgstAmount: 0, igstAmount: 18 })
  assert.deepEqual(splitTax(18, "", "  "), { cgstAmount: 0, sgstAmount: 0, igstAmount: 18 })
})

test("splitTax normalizes state aliases, codes and spacing before comparing", () => {
  const intra = { cgstAmount: 9, sgstAmount: 9, igstAmount: 0 }
  assert.deepEqual(splitTax(18, "MH", "Maharashtra"), intra)
  assert.deepEqual(splitTax(18, "Tamil Nadu", "TN"), intra)
  assert.deepEqual(splitTax(18, "West-Bengal", "wb"), intra)
  assert.deepEqual(splitTax(18, "Orissa", "OD"), intra)
  assert.deepEqual(splitTax(18, "Jammu and Kashmir", "JK"), intra)
  assert.deepEqual(splitTax(18, "DL", "Delhi"), intra)
  // Different states even after normalization stay IGST.
  assert.deepEqual(splitTax(18, "UK", "Uttar Pradesh"), { cgstAmount: 0, sgstAmount: 0, igstAmount: 18 })
})

test("stateFromGstin maps state codes and ignores junk", () => {
  assert.equal(stateFromGstin("27AAECR1834F1Z5"), "Maharashtra")
  assert.equal(stateFromGstin(" 29abcde1234f1z5"), "Karnataka")
  assert.equal(stateFromGstin("07AAECR1834F1Z5"), "Delhi")
  assert.equal(stateFromGstin("99AAECR1834F1Z5"), null)
  assert.equal(stateFromGstin(""), null)
  assert.equal(stateFromGstin(null), null)
  assert.equal(stateFromGstin(undefined), null)
})

test("splitTax rejects negative and nonfinite tax amounts", () => {
  assert.throws(() => splitTax(-1, "Goa", "Goa"), AppError)
  assert.throws(() => splitTax(Number.NaN, "Goa", "Goa"), AppError)
})
