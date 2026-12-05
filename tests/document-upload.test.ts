import assert from "node:assert/strict"
import test from "node:test"
import { documentUploadError, MAX_DOCUMENT_BYTES } from "../lib/documents/upload"

test("validates the document limits used by the form and server", () => {
  assert.equal(documentUploadError({ name: "brief.pdf", size: MAX_DOCUMENT_BYTES }), null)
  assert.ok(documentUploadError({ name: "brief.pdf", size: MAX_DOCUMENT_BYTES + 1 }))
  assert.ok(documentUploadError({ name: "brief.pdf", size: 0 }))
  assert.ok(documentUploadError({ name: " ", size: 1024 }))
  assert.ok(documentUploadError({ name: "a".repeat(201), size: 1024 }))
})
