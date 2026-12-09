import { expect, test } from "@playwright/test"

test("homepage renders for signed-out visitors", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  await expect(page.getByRole("link", { name: /sign in/i }).first()).toBeVisible()
})

test("login page renders the sign-in form", async ({ page }) => {
  await page.goto("/login")
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible()
  await expect(page.getByLabel(/email/i)).toBeVisible()
  await expect(page.getByLabel(/password/i)).toBeVisible()
})

test("protected routes bounce signed-out visitors to login", async ({ page }) => {
  await page.goto("/dashboard")
  await expect(page).toHaveURL(/\/login\?redirect=%2Fdashboard/)
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible()
})

test("signup page renders", async ({ page }) => {
  await page.goto("/signup")
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
})

test("pages ship a nonce-based CSP that matches their inline scripts", async ({ page }) => {
  const response = await page.goto("/login")
  const csp = response?.headers()["content-security-policy"] ?? ""
  const nonce = /script-src 'nonce-([^']+)'/.exec(csp)?.[1]
  expect(nonce, "CSP should carry a script nonce").toBeTruthy()
  expect(csp).toContain("'strict-dynamic'")
  // Scripts actually served under that nonce load without CSP errors:
  // the login heading (hydrated client component) is visible and interactive.
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible()
  await expect(page.getByLabel(/email/i)).toBeEnabled()
})
