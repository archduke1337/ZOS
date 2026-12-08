import assert from "node:assert/strict"
import test, { afterEach, beforeEach } from "node:test"
import { emailConfigured, sendEmail } from "../lib/email/resend"

const originalFetch = globalThis.fetch
const savedEnv = { key: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM }

beforeEach(() => {
  delete process.env.RESEND_API_KEY
  delete process.env.EMAIL_FROM
})

afterEach(() => {
  globalThis.fetch = originalFetch
  if (savedEnv.key === undefined) delete process.env.RESEND_API_KEY
  else process.env.RESEND_API_KEY = savedEnv.key
  if (savedEnv.from === undefined) delete process.env.EMAIL_FROM
  else process.env.EMAIL_FROM = savedEnv.from
})

type FetchCall = { url: string; init: { method?: string; headers: Record<string, string>; body: string } }
type FetchResult = { ok: boolean; status: number; text: () => Promise<string> }

function stubFetch(handler: () => Promise<FetchResult>) {
  const calls: FetchCall[] = []
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    calls.push({
      url: String(url),
      init: {
        method: init?.method,
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: String(init?.body ?? ""),
      },
    })
    return handler()
  }) as typeof fetch
  return calls
}

const message = { to: "client@example.com", subject: "Invoice INV-1", html: "<p>Hi</p>", text: "Hi" }

test("unconfigured email is a supported no-op, not an error", async () => {
  assert.equal(emailConfigured(), false)
  let called = false
  globalThis.fetch = async () => { called = true; throw new Error("must not be called") }
  assert.deepEqual(await sendEmail(message), { sent: false, reason: "Email is not configured." })
  assert.equal(called, false)

  process.env.RESEND_API_KEY = "re_test"
  assert.equal(emailConfigured(), false)
  assert.deepEqual(await sendEmail(message), { sent: false, reason: "Email is not configured." })
})

test("sends the Resend payload with auth and optional reply-to", async () => {
  process.env.RESEND_API_KEY = "re_test_123"
  process.env.EMAIL_FROM = "ZOS <hello@example.com>"
  assert.equal(emailConfigured(), true)

  const calls = stubFetch(async () => ({ ok: true, status: 200, text: async () => "" }))
  assert.deepEqual(await sendEmail({ ...message, replyTo: "reply@example.com" }), { sent: true })

  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, "https://api.resend.com/emails")
  assert.equal(calls[0].init.method, "POST")
  assert.equal(calls[0].init.headers.authorization, "Bearer re_test_123")
  const body = JSON.parse(calls[0].init.body)
  assert.deepEqual(body, {
    from: "ZOS <hello@example.com>",
    to: ["client@example.com"],
    subject: "Invoice INV-1",
    html: "<p>Hi</p>",
    text: "Hi",
    reply_to: "reply@example.com",
  })
})

test("omits reply_to when not provided", async () => {
  process.env.RESEND_API_KEY = "re_test_123"
  process.env.EMAIL_FROM = "ZOS <hello@example.com>"
  const calls = stubFetch(async () => ({ ok: true, status: 200, text: async () => "" }))
  await sendEmail(message)
  assert.equal("reply_to" in JSON.parse(calls[0].init.body), false)
})

test("provider rejection maps to a safe reason without leaking the body", async () => {
  process.env.RESEND_API_KEY = "bad-key"
  process.env.EMAIL_FROM = "ZOS <hello@example.com>"
  stubFetch(async () => ({ ok: false, status: 401, text: async () => "invalid api key detail" }))
  const rejected = await sendEmail(message)
  assert.deepEqual(rejected, { sent: false, reason: "The email provider rejected the API key." })
  assert.equal(JSON.stringify(rejected).includes("invalid api key"), false)

  stubFetch(async () => ({ ok: false, status: 500, text: async () => "boom" }))
  assert.deepEqual(await sendEmail(message), { sent: false, reason: "The email provider could not send the message." })
})

test("network failure is reported as unreachable", async () => {
  process.env.RESEND_API_KEY = "re_test_123"
  process.env.EMAIL_FROM = "ZOS <hello@example.com>"
  globalThis.fetch = async () => { throw new Error("ECONNRESET") }
  assert.deepEqual(await sendEmail(message), { sent: false, reason: "The email provider could not be reached." })
})
