import assert from "node:assert/strict"
import test, { afterEach, beforeEach } from "node:test"
import { emailConfigured, sendEmail } from "../lib/email/appwrite"

const originalFetch = globalThis.fetch
const KEYS = ["APPWRITE_API_KEY", "NEXT_PUBLIC_APPWRITE_ENDPOINT", "NEXT_PUBLIC_APPWRITE_PROJECT", "APPWRITE_ENDPOINT", "APPWRITE_PROJECT_ID"] as const
const savedEnv = Object.fromEntries(KEYS.map(key => [key, process.env[key]]))

function clearEnv() {
  for (const key of KEYS) delete process.env[key]
}
function configure() {
  process.env.APPWRITE_API_KEY = "test-key"
  process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT = "https://cloud.example.test/v1"
  process.env.NEXT_PUBLIC_APPWRITE_PROJECT = "test-project"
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
const providerOk = () => okJson({ providers: [{ type: "email", provider: "resend", enabled: true }] })

const message = { to: "client@example.com", subject: "Invoice INV-1", html: "<p>Hi</p>", text: "Hi" }

test("unconfigured email is a supported no-op, not an error", async () => {
  assert.equal(emailConfigured(), false)
  let called = false
  globalThis.fetch = async () => { called = true; throw new Error("must not be called") }
  assert.deepEqual(await sendEmail(message), { sent: false, reason: "Email is not configured." })
  assert.equal(called, false)
})

test("without an enabled email provider it reports that, without sending", async () => {
  configure()
  assert.equal(emailConfigured(), true)
  const calls = stubFetch(async () => okJson({ providers: [{ type: "sms", provider: "twilio", enabled: true }] }))
  assert.deepEqual(await sendEmail(message), { sent: false, reason: "No email provider is configured in Appwrite (Messaging → Providers)." })
  assert.equal(calls.length, 1)
  assert.match(calls[0].url, /\/messaging\/providers$/)
})

test("sends through Appwrite Messaging to the raw email address", async () => {
  configure()
  const calls = stubFetch(async (url) => {
    if (url.includes("/messaging/providers")) return providerOk()
    if (url.includes("/messaging/messages/")) return okJson({ $id: "mail-test", status: "sent" })
    return okJson({ $id: "mail-test", status: "processing" })
  })
  assert.deepEqual(await sendEmail({ ...message, replyTo: "reply@example.com" }), { sent: true })
  assert.equal(calls.length, 3)
  const post = calls[1]
  assert.match(post.url, /\/messaging\/messages\/email$/)
  assert.equal(post.init.method, "POST")
  assert.equal(post.init.headers["X-Appwrite-Key"], "test-key")
  assert.equal(post.init.headers["X-Appwrite-Project"], "test-project")
  const body = JSON.parse(post.init.body) as Record<string, unknown>
  assert.equal(typeof body.messageId, "string")
  assert.equal(body.subject, "Invoice INV-1")
  assert.equal(body.content, "<p>Hi</p>")
  assert.deepEqual(body.emails, ["client@example.com"])
  assert.equal(body.html, true)
  assert.equal(body.draft, false)
  assert.equal(body.replyToEmail, "reply@example.com")
})

test("an accepted message the provider then fails is reported as not sent", async () => {
  configure()
  stubFetch(async (url) => {
    if (url.includes("/messaging/providers")) return providerOk()
    if (url.includes("/messaging/messages/")) return okJson({ $id: "mail-test", status: "failed", deliveryErrors: ["The domain is not verified."] })
    return okJson({ $id: "mail-test", status: "processing" })
  })
  const result = await sendEmail(message)
  assert.equal(result.sent, false)
  if (!result.sent) assert.match(result.reason, /sender domain is verified/)
})

test("provider rejections and network failures map to plain reasons", async () => {
  configure()
  stubFetch(async (url) => url.includes("/messaging/providers")
    ? providerOk()
    : { ok: false, status: 401, json: async () => ({}), text: async () => "unauthorized" })
  assert.deepEqual(await sendEmail(message), { sent: false, reason: "The Appwrite API key was rejected (check its messaging scopes)." })

  stubFetch(async () => { throw new Error("socket hang up") })
  assert.deepEqual(await sendEmail(message), { sent: false, reason: "The email provider could not be reached." })
})
