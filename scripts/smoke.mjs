/**
 * Deployment smoke check. Run against a built app (`npm run build && npm run start`)
 * or any deployed URL:
 *
 *   npm run smoke                # http://localhost:3000
 *   BASE_URL=https://zos.example.com npm run smoke
 *
 * Verifies the public routes render and the security headers (notably the
 * CSP connect-src pin) are actually being served. Authenticated flows need a
 * real Appwrite project and are covered by the unit suite + manual staging
 * checks in CODEBASE_REVIEW.md.
 */

const base = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "")

const failures = []

async function check(path, expectations) {
  let response
  try {
    response = await fetch(`${base}${path}`)
  } catch (error) {
    failures.push(`${path}: request failed (${error instanceof Error ? error.message : error})`)
    return
  }
  if (expectations.status && response.status !== expectations.status) {
    failures.push(`${path}: expected status ${expectations.status}, got ${response.status}`)
  }
  for (const [name, needle] of Object.entries(expectations.headers ?? {})) {
    const value = response.headers.get(name) ?? ""
    if (!value.includes(needle)) {
      failures.push(`${path}: header ${name} missing "${needle}" (got "${value.slice(0, 80)}")`)
    }
  }
}

await check("/", { status: 200 })
await check("/login", {
  status: 200,
  headers: {
    "content-security-policy": "connect-src 'self'",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
  },
})
await check("/signup", { status: 200 })
// Unauthenticated dashboard visits bounce to login (proxy redirect).
await check("/dashboard", { status: 200 })

if (failures.length > 0) {
  console.error(`Smoke check against ${base} FAILED:`)
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}
console.log(`Smoke check against ${base} passed.`)
