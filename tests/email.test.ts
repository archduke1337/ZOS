import assert from "node:assert/strict"
import test, { afterEach, beforeEach } from "node:test"
import { emailConfigured, sendEmail } from "../lib/email/send"

const originalFetch = globalThis.fetch
const KEYS = ["RESEND_API_KEY", "RESEND_FROM_EMAIL", "APPWRITE_API_KEY", "NEXT_PUBLIC_APPWRITE_ENDPOINT", "NEXT_PUBLIC_APPWRITE_PROJECT", "APPWRITE_ENDPOINT", "APPWRITE_PROJECT_ID"] as const
const savedEnv = Object.fromEntries(KEYS.map(key => [key, process.env[key]]))

function clearEnv() {
  for (const key of KEYS) delete process.env[key]
}
function configureAppwrite() {
  process.env.APPWRITE_API_KEY = "test-appwrite-key"
  process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT = "https://cloud.example.test/v1"
  process.env.NEXT_PUBLIC_APPWRITE_PROJECT = "test-project"
}
function configureResend() {
  process.env.RESEND_API_KEY = "re_test-key"
}

beforeEach(() => {
  clearEnv()
})

afterEach(() => {
  globalThis.fetch = originalFetch
  clearEnv()
  for (const key of KEYS) {
    const saved = savedEnv[key]
    if (saved !== undefined) process.env[key] = saved
  }
})

type FetchCall = { url: string; init: { method?: string; headers: Record<string, string>; body: string } }

function stubFetch(handler: (url: string) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown>; text: () => Promise<string> }>) {
  const calls: FetchCall[] = []
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const href = String(url)
    calls.push({
      url: href,
      init: {
        method: init?.method,
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: String(init?.body ?? ""),
      },
    })
    return handler(href)
  }) as typeof fetch
  return calls
}

const okJson = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => "" })
const appwriteProviderOk = () => okJson({ providers: [{ type: "email", provider: "resend", enabled: true }] })
const isResend = (url: string) => url.includes("api.resend.com")

const message = { to: "client@example.com", subject: "Invoice INV-1", html: "<p>Hi</p>", text: "Hi" }

test("unconfigured email is a supported no-op, not an error", async () => {
  assert.equal(emailConfigured(), false)
  let called = false
  globalThis.fetch = async () => { called = true; throw new Error("must not be called") }
  assert.deepEqual(await sendEmail(message), { sent: false, reason: "Email is not configured." })
  assert.equal(called, false)
})

test("Appwrite Messaging success short-circuits the Resend fallback", async () => {
  configureAppwrite()
  configureResend()
  const calls = stubFetch(async (url) => {
    if (isResend(url)) throw new Error("Resend must not be called")
    if (url.includes("/messaging/providers")) return appwriteProviderOk()
    if (url.includes("/messaging/messages/")) return okJson({ $id: "mail-test", status: "sent" })
    return okJson({ $id: "mail-test", status: "processing" })
  })
  assert.deepEqual(await sendEmail({ ...message, replyTo: "reply@example.com" }), { sent: true })
  assert.equal(calls.some(c => isResend(c.url)), false)
  const post = calls.find(c => c.url.includes("/messaging/messages/email"))
  assert.ok(post)
  assert.equal(post.init.headers["X-Appwrite-Key"], "test-appwrite-key")
  const body = JSON.parse(post.init.body) as Record<string, unknown>
  assert.equal(body.subject, "Invoice INV-1")
  assert.equal(body.content, "<p>Hi</p>")
  assert.deepEqual(body.emails, ["client@example.com"])
  assert.equal(body.replyToEmail, "reply@example.com")
})

test("missing Appwrite provider falls back to the direct Resend API", async () => {
  configureAppwrite()
  configureResend()
  const calls = stubFetch(async (url) => {
    if (isResend(url)) return okJson({ id: "email-123" })
    return okJson({ providers: [{ type: "sms", provider: "twilio", enabled: true }] })
  })
  assert.deepEqual(await sendEmail(message), { sent: true })
  const post = calls.find(c => isResend(c.url))
  assert.ok(post)
  assert.equal(post.url, "https://api.resend.com/emails")
  assert.equal(post.init.headers.Authorization, "Bearer re_test-key")
  assert.match(post.init.headers["Idempotency-Key"], /^[0-9a-f-]{36}$/)
  const body = JSON.parse(post.init.body) as Record<string, unknown>
  assert.equal(body.from, "Zocav <no-reply@zocav.tech>")
  assert.deepEqual(body.to, ["client@example.com"])
  assert.equal(body.text, "Hi")
})

test("Appwrite delivery failure falls back to Resend", async () => {
  configureAppwrite()
  configureResend()
  const calls = stubFetch(async (url) => {
    if (isResend(url)) return okJson({ id: "email-123" })
    if (url.includes("/messaging/providers")) return appwriteProviderOk()
    if (url.includes("/messaging/messages/")) return okJson({ $id: "mail-test", status: "failed", deliveryErrors: ["The domain is not verified."] })
    return okJson({ $id: "mail-test", status: "processing" })
  })
  assert.deepEqual(await sendEmail(message), { sent: true })
  assert.equal(calls.some(c => isResend(c.url)), true)
})

test("when both paths fail the Resend reason is reported", async () => {
  configureAppwrite()
  configureResend()
  stubFetch(async (url) => {
    if (isResend(url)) return { ok: false, status: 422, json: async () => ({}), text: async () => "domain not verified" }
    return okJson({ providers: [] })
  })
  assert.deepEqual(await sendEmail(message), { sent: false, reason: "Resend rejected the email. Check the sender domain is verified in the Resend dashboard." })
})

test("without Resend configured the Appwrite failure reason is reported", async () => {
  configureAppwrite()
  stubFetch(async () => okJson({ providers: [{ type: "sms", provider: "twilio", enabled: true }] }))
  assert.deepEqual(await sendEmail(message), { sent: false, reason: "No email provider is configured in Appwrite (Messaging → Providers)." })
})

test("network failures on the fallback path map to a plain reason", async () => {
  configureResend()
  stubFetch(async () => { throw new Error("socket hang up") })
  assert.deepEqual(await sendEmail(message), { sent: false, reason: "The email provider could not be reached." })
})
