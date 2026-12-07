import assert from "node:assert/strict"
import test from "node:test"
import { safeRedirectPath } from "../lib/validations/url"

const ORIGIN = "https://agency.example.com"
const FALLBACK = "/access"

test("keeps same-origin paths, including query and hash", () => {
  assert.equal(safeRedirectPath("/invoices", ORIGIN, FALLBACK), "/invoices")
  assert.equal(safeRedirectPath("/invoices?page=2#top", ORIGIN, FALLBACK), "/invoices?page=2#top")
  assert.equal(safeRedirectPath("/projects/abc/tasks", ORIGIN, FALLBACK), "/projects/abc/tasks")
})

test("rejects absolute, protocol-relative and backslash redirects", () => {
  assert.equal(safeRedirectPath("https://evil.example", ORIGIN, FALLBACK), FALLBACK)
  assert.equal(safeRedirectPath("//evil.example", ORIGIN, FALLBACK), FALLBACK)
  assert.equal(safeRedirectPath("///evil.example", ORIGIN, FALLBACK), FALLBACK)
  assert.equal(safeRedirectPath("/\\evil.example", ORIGIN, FALLBACK), FALLBACK)
  assert.equal(safeRedirectPath("\\\\evil.example", ORIGIN, FALLBACK), FALLBACK)
})

test("rejects the auth screens so a stale parameter cannot loop the user", () => {
  assert.equal(safeRedirectPath("/login", ORIGIN, FALLBACK), FALLBACK)
  assert.equal(safeRedirectPath("/signup?invite=abc", ORIGIN, FALLBACK), FALLBACK)
})

test("rejects empty, relative and unparseable values", () => {
  assert.equal(safeRedirectPath(undefined, ORIGIN, FALLBACK), FALLBACK)
  assert.equal(safeRedirectPath(null, ORIGIN, FALLBACK), FALLBACK)
  assert.equal(safeRedirectPath("", ORIGIN, FALLBACK), FALLBACK)
  assert.equal(safeRedirectPath("invoices", ORIGIN, FALLBACK), FALLBACK)
})

test("strips control characters that would otherwise smuggle a host", () => {
  // A tab is removed by the URL parser, leaving a harmless same-origin path…
  assert.equal(safeRedirectPath("/\tevil.example", ORIGIN, FALLBACK), "/evil.example")
  // …while a newline turns the value into "//evil.example", which is rejected.
  assert.equal(safeRedirectPath("/\n/evil.example", ORIGIN, FALLBACK), FALLBACK)
})

test("checks the origin rather than trusting the leading slash", () => {
  assert.equal(safeRedirectPath("/invoices", "https://other.example.com", FALLBACK), "/invoices")
  assert.equal(safeRedirectPath("/dashboard", "http://localhost:3000", "/access"), "/dashboard")
})
