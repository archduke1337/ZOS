import { defineConfig } from "@playwright/test"

/**
 * Browser smoke suite: unauthenticated surfaces only (authenticated flows
 * need a seeded Appwrite project - see the release checks in
 * CODEBASE_REVIEW.md). `npm run test:e2e` builds and starts the production
 * server automatically.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.BASE_URL || "http://localhost:3000",
  },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: "npm run build && npm run start",
        url: "http://localhost:3000",
        reuseExistingServer: !process.env.CI,
        timeout: 300_000,
      },
})
