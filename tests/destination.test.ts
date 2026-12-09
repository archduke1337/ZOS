import assert from "node:assert/strict"
import test from "node:test"
import { authHref, postAuthDestination } from "../lib/auth/destination"

const origin = "https://agency.example.com"

test("an invitation wins over every other destination", () => {
  assert.equal(
    postAuthDestination({ invitation: "tok123", createOrganization: true, redirectPath: "/dashboard", origin, fallback: "/access" }),
    "/invite?token=tok123",
  )
})

test("workspace creation comes next, then a safe redirect, then the fallback", () => {
  assert.equal(
    postAuthDestination({ createOrganization: true, redirectPath: "/dashboard", origin, fallback: "/access" }),
    "/organizations/new",
  )
  assert.equal(
    postAuthDestination({ createOrganization: false, redirectPath: "/invoices?status=paid", origin, fallback: "/access" }),
    "/invoices?status=paid",
  )
  assert.equal(
    postAuthDestination({ createOrganization: false, redirectPath: "https://evil.example/phish", origin, fallback: "/access" }),
    "/access",
  )
  assert.equal(
    postAuthDestination({ createOrganization: false, redirectPath: "//evil.example", origin, fallback: "/access" }),
    "/access",
  )
  assert.equal(
    postAuthDestination({ createOrganization: false, origin, fallback: "/access" }),
    "/access",
  )
})

test("cross-links preserve invitation, creation, and redirect intent", () => {
  assert.equal(authHref("/signup", { invitation: "tok123", createOrganization: true, redirectPath: "/dashboard" }), "/signup?invite=tok123&redirect=%2Fdashboard")
  assert.equal(authHref("/login", { createOrganization: true, redirectPath: undefined }), "/login?createOrganization=1")
  assert.equal(authHref("/login", { createOrganization: false, redirectPath: "/tasks" }), "/login?redirect=%2Ftasks")
  assert.equal(authHref("/signup", { createOrganization: false }), "/signup")
})
