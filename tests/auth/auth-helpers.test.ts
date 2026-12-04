import { readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import { callbackErrorCode, isAllowedOtpType } from "../../lib/auth/callback"
import { loginNotice, signInErrorMessage } from "../../lib/auth/errors"
import { readPublicSupabaseEnv } from "../../lib/auth/env"
import { DEFAULT_AUTH_REDIRECT, publicOriginFromHeaders, safeNextPath } from "../../lib/auth/redirect"

const root = process.cwd()

function source(path: string) {
  return readFileSync(join(root, path), "utf8")
}

describe("safeNextPath", () => {
  it("allows internal paths and keeps a query", () => {
    expect(safeNextPath("/student/programs")).toBe("/student/programs")
    expect(safeNextPath("/auth/update-password")).toBe("/auth/update-password")
    expect(safeNextPath("/student?tab=results")).toBe("/student?tab=results")
  })

  it("uses the default when next is missing", () => {
    expect(safeNextPath(null)).toBe(DEFAULT_AUTH_REDIRECT)
    expect(safeNextPath("")).toBe(DEFAULT_AUTH_REDIRECT)
    expect(safeNextPath("   ")).toBe(DEFAULT_AUTH_REDIRECT)
  })

  it("rejects external and protocol-relative targets", () => {
    const rejected = [
      "https://evil.example/phish",
      "http://evil.example",
      "//evil.example",
      "/\\evil.example",
      "\\\\evil.example",
      "https://ppc.example.evil.com",
      "/student/https://evil.example",
      "javascript:alert(1)",
      "/login?next=@evil.example",
    ]
    for (const value of rejected) {
      expect(safeNextPath(value)).toBe(DEFAULT_AUTH_REDIRECT)
    }
  })

  it("rejects encoded open redirects", () => {
    expect(safeNextPath("/%2F%2Fevil.example")).toBe(DEFAULT_AUTH_REDIRECT)
    expect(safeNextPath("/%5C%5Cevil.example")).toBe(DEFAULT_AUTH_REDIRECT)
    expect(safeNextPath("/%252F%252Fevil.example")).toBe(DEFAULT_AUTH_REDIRECT)
  })
})

describe("public origin", () => {
  it("accepts a normal host", () => {
    const headers = new Headers({ host: "localhost:3000" })
    expect(publicOriginFromHeaders(headers)).toBe("http://localhost:3000")
  })

  it("rejects hosts that could change the reset redirect", () => {
    const header = (values: Record<string, string | null>) =>
      ({
        get(name: string) {
          return values[name.toLowerCase()] ?? null
        },
      }) as Headers

    expect(publicOriginFromHeaders(header({ host: "evil.example/path" }))).toBeNull()
    expect(publicOriginFromHeaders(header({ host: "user@evil.example" }))).toBeNull()
    expect(publicOriginFromHeaders(header({ host: "localhost:3000", "x-forwarded-proto": "javascript" }))).toBeNull()
  })
})

describe("auth messages", () => {
  it("does not echo secrets when configuration is incomplete", () => {
    const result = readPublicSupabaseEnv({
      PPC_SUPABASE_ENV: "local",
      LOCAL_SUPABASE_URL: "",
      LOCAL_SUPABASE_PUBLISHABLE_KEY: "",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-must-not-leak",
    } as unknown as NodeJS.ProcessEnv)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message.length).toBeGreaterThan(0)
      expect(result.message).not.toContain("service-role-must-not-leak")
      expect(result.message).toMatch(/LOCAL_SUPABASE_/)
    }
  })

  it("maps invalid credentials and expired links without provider text", () => {
    expect(signInErrorMessage("invalid_credentials")).toBe("Email or password is incorrect.")
    expect(signInErrorMessage("something-unexpected")).toBe("Sign-in could not be completed. Try again.")
    expect(loginNotice("expired")).toMatch(/expired/)
    expect(loginNotice("https://evil.example")).toBeNull()
    expect(callbackErrorCode({ error: "access_denied", errorCode: "otp_expired" })).toBe("expired")
    expect(callbackErrorCode({ error: "access_denied", errorCode: null })).toBe("link")
    expect(callbackErrorCode({ error: null, errorCode: null })).toBeNull()
  })

  it("allows only known email OTP types", () => {
    expect(isAllowedOtpType("recovery")).toBe(true)
    expect(isAllowedOtpType("admin")).toBe(false)
    expect(isAllowedOtpType(null)).toBe(false)
  })
})

describe("auth source guards", () => {
  const files = [
    "proxy.ts",
    "lib/supabase/client.ts",
    "lib/supabase/server.ts",
    "lib/supabase/proxy.ts",
    "lib/auth/actions.ts",
    "lib/auth/session.ts",
    "lib/auth/env.ts",
    "components/auth/login-form.tsx",
    "components/auth/update-password-form.tsx",
    "app/login/page.tsx",
    "app/auth/callback/route.ts",
    "app/auth/update-password/page.tsx",
  ]

  it("does not reference the service-role key, signup, or user metadata", () => {
    for (const file of files) {
      const text = source(file)
      expect(text, file).not.toContain("SUPABASE_SERVICE_ROLE_KEY")
      expect(text, file).not.toContain("user_metadata")
      expect(text, file).not.toContain("signUp(")
      expect(text, file).not.toContain('get("role"')
    }
  })

  it("refreshes the session in the proxy without gating portals", () => {
    const text = source("lib/supabase/proxy.ts")
    expect(text).toContain("auth.getClaims()")
    expect(text).not.toContain("NextResponse.redirect")
  })

  it("has no public home page: / sends people to their portal or to sign in", () => {
    const text = source("app/page.tsx")
    expect(text).toContain("redirect('/login')")
    expect(text).toContain("landingPath(")
    const login = source("app/login/page.tsx")
    expect(login).toContain("AuthLayout")
  })
})
