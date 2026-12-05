import test from "node:test"
import assert from "node:assert/strict"
import { getSignupMode, verifySignupAllowed } from "../lib/auth/signup-policy"

function withEnv(values: Record<string, string | undefined>, fn: () => void) {
  const previous: Record<string, string | undefined> = {}
  for (const [key, value] of Object.entries(values)) {
    previous[key] = process.env[key]
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  try {
    fn()
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

test("defaults to invite mode", () => {
  withEnv({ SIGNUP_MODE: undefined }, () => assert.equal(getSignupMode(), "invite"))
})

test("unknown mode falls back to invite", () => {
  withEnv({ SIGNUP_MODE: "bogus" }, () => assert.equal(getSignupMode(), "invite"))
})

test("open mode allows everyone", () => {
  withEnv({ SIGNUP_MODE: "open" }, () => {
    assert.deepEqual(verifySignupAllowed(undefined), { allowed: true })
  })
})

test("closed mode rejects everyone", () => {
  withEnv({ SIGNUP_MODE: "closed" }, () => {
    const decision = verifySignupAllowed("anything")
    assert.equal(decision.allowed, false)
  })
})

test("invite mode fails closed when no code is configured", () => {
  withEnv({ SIGNUP_MODE: "invite", SIGNUP_INVITE_CODE: undefined }, () => {
    assert.equal(verifySignupAllowed("some-code").allowed, false)
  })
})

test("invite mode requires the matching code", () => {
  withEnv({ SIGNUP_MODE: "invite", SIGNUP_INVITE_CODE: "secret-code" }, () => {
    assert.equal(verifySignupAllowed("wrong").allowed, false)
    assert.equal(verifySignupAllowed("").allowed, false)
    assert.equal(verifySignupAllowed(undefined).allowed, false)
    assert.deepEqual(verifySignupAllowed("secret-code"), { allowed: true })
  })
})
