import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { cleanupLocalAuthFixtures } from "./fixtures/local-auth-fixtures"
import {
  assertAuthFixturesOptIn,
  assertLocalSupabaseUrl,
  assertServiceRoleJwtShape,
  createServiceRoleClient,
  loadServiceRoleEnv,
  mapPostgrestServiceRoleError,
  PGRST301_HINT,
  sanitizeSecretEnvValue,
} from "./fixtures/service-role"
import {
  FIXTURE_CODES,
  FIXTURE_EMAILS,
  FIXTURE_IDS,
  fixtureAuthUserIds,
  fixtureRowIdsByTable,
} from "./fixtures/auth-fixture-spec"

const __dirname = dirname(fileURLToPath(import.meta.url))

/**
 * Env keys this suite mutates. Includes LOCAL_* aliases because
 * loadServiceRoleEnv prefers LOCAL_SUPABASE_* over SUPABASE_* — values loaded
 * from .env.local via vitest-setup must not shadow intentional test mutations.
 */
const GUARD_ENV_KEYS = [
  "PPC_ALLOW_AUTH_FIXTURES",
  "PPC_SUPABASE_ENV",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_ANON_KEY",
  "LOCAL_SUPABASE_URL",
  "LOCAL_SUPABASE_SERVICE_ROLE_KEY",
  "LOCAL_SUPABASE_ANON_KEY",
] as const

/** Synthetic JWT for unit tests only — not a real signing key / not a live secret. */
function syntheticJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
    "base64url",
  )
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url")
  return `${header}.${body}.dGVzdC1zaWduYXR1cmU`
}

describe("service-role guards (no database)", () => {
  const original = Object.fromEntries(
    GUARD_ENV_KEYS.map((key) => [key, process.env[key]]),
  ) as Record<(typeof GUARD_ENV_KEYS)[number], string | undefined>

  beforeEach(() => {
    // Deterministic unit isolation: do not inherit developer's .env.local selector
    // or LOCAL_* credentials. Tests set SUPABASE_* (and opt-in) explicitly.
    delete process.env.LOCAL_SUPABASE_URL
    delete process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY
    delete process.env.LOCAL_SUPABASE_ANON_KEY
    delete process.env.PPC_SUPABASE_ENV
    delete process.env.PPC_ALLOW_AUTH_FIXTURES
    delete process.env.SUPABASE_URL
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    delete process.env.SUPABASE_ANON_KEY
  })

  afterEach(() => {
    for (const key of GUARD_ENV_KEYS) {
      restoreEnv(key, original[key])
    }
  })

  it("accepts only local API URLs", () => {
    expect(() => assertLocalSupabaseUrl("http://127.0.0.1:54321")).not.toThrow()
    expect(() => assertLocalSupabaseUrl("http://localhost:54321")).not.toThrow()
    expect(() => assertLocalSupabaseUrl("https://xyz.supabase.co")).toThrow(/non-local/i)
    expect(() => assertLocalSupabaseUrl("http://127.0.0.1:54322")).toThrow(/non-local/i)
  })

  it("requires PPC_ALLOW_AUTH_FIXTURES=local-only", () => {
    delete process.env.PPC_ALLOW_AUTH_FIXTURES
    expect(() => assertAuthFixturesOptIn()).toThrow(/PPC_ALLOW_AUTH_FIXTURES/i)

    process.env.PPC_ALLOW_AUTH_FIXTURES = "yes"
    expect(() => assertAuthFixturesOptIn()).toThrow(/PPC_ALLOW_AUTH_FIXTURES/i)

    process.env.PPC_ALLOW_AUTH_FIXTURES = "local-only"
    expect(() => assertAuthFixturesOptIn()).not.toThrow()
  })

  it("createServiceRoleClient fails without opt-in", () => {
    delete process.env.PPC_ALLOW_AUTH_FIXTURES
    process.env.SUPABASE_URL = "http://127.0.0.1:54321"
    process.env.SUPABASE_SERVICE_ROLE_KEY = syntheticJwt({ role: "service_role" })

    expect(() => createServiceRoleClient()).toThrow(/PPC_ALLOW_AUTH_FIXTURES/i)
  })

  it("loadServiceRoleEnv fails without opt-in", () => {
    delete process.env.PPC_ALLOW_AUTH_FIXTURES
    process.env.SUPABASE_URL = "http://127.0.0.1:54321"
    process.env.SUPABASE_SERVICE_ROLE_KEY = syntheticJwt({ role: "service_role" })

    expect(() => loadServiceRoleEnv()).toThrow(/PPC_ALLOW_AUTH_FIXTURES/i)
  })

  it("createServiceRoleClient rejects non-local URLs even with opt-in", () => {
    process.env.PPC_ALLOW_AUTH_FIXTURES = "local-only"
    process.env.SUPABASE_SERVICE_ROLE_KEY = syntheticJwt({ role: "service_role" })

    process.env.SUPABASE_URL = "https://xyz.supabase.co"
    expect(() => createServiceRoleClient()).toThrow(/non-local/i)

    process.env.SUPABASE_URL = "http://127.0.0.1:54322"
    expect(() => createServiceRoleClient()).toThrow(/non-local/i)
  })

  it("loadServiceRoleEnv rejects non-local URLs even with opt-in", () => {
    process.env.PPC_ALLOW_AUTH_FIXTURES = "local-only"
    process.env.SUPABASE_SERVICE_ROLE_KEY = syntheticJwt({ role: "service_role" })
    process.env.SUPABASE_URL = "https://abc.supabase.co"

    expect(() => loadServiceRoleEnv()).toThrow(/non-local/i)
  })

  it("sanitizeSecretEnvValue trims and strips one matching quote pair", () => {
    expect(sanitizeSecretEnvValue('  "abc"  ')).toBe("abc")
    expect(sanitizeSecretEnvValue("  'abc'  ")).toBe("abc")
    expect(sanitizeSecretEnvValue("abc")).toBe("abc")
    expect(sanitizeSecretEnvValue(`"abc'`)).toBe(`"abc'`)
  })

  it("assertServiceRoleJwtShape accepts synthetic service_role JWT", () => {
    expect(() =>
      assertServiceRoleJwtShape(syntheticJwt({ role: "service_role", iss: "test" })),
    ).not.toThrow()
  })

  it("assertServiceRoleJwtShape rejects wrong role and malformed tokens", () => {
    expect(() => assertServiceRoleJwtShape(syntheticJwt({ role: "anon" }))).toThrow(
      /service_role/i,
    )
    expect(() => assertServiceRoleJwtShape("not-a-jwt")).toThrow(/3-segment|JWT/i)
    expect(() => assertServiceRoleJwtShape("a.b")).toThrow(/3-segment|JWT/i)
    expect(() => assertServiceRoleJwtShape("sb_secret_not_a_jwt")).toThrow(/3-segment|JWT/i)
  })

  it("loadServiceRoleEnv accepts quoted synthetic service_role JWT", () => {
    process.env.PPC_ALLOW_AUTH_FIXTURES = "local-only"
    process.env.SUPABASE_URL = "http://127.0.0.1:54321"
    const token = syntheticJwt({ role: "service_role" })
    process.env.SUPABASE_SERVICE_ROLE_KEY = `"${token}"`

    const loaded = loadServiceRoleEnv()
    expect(loaded.serviceRoleKey).toBe(token)
    expect(loaded.serviceRoleKey.startsWith('"')).toBe(false)
  })

  it("loadServiceRoleEnv rejects anon-role JWT", () => {
    process.env.PPC_ALLOW_AUTH_FIXTURES = "local-only"
    process.env.SUPABASE_URL = "http://127.0.0.1:54321"
    process.env.SUPABASE_SERVICE_ROLE_KEY = syntheticJwt({ role: "anon" })

    expect(() => loadServiceRoleEnv()).toThrow(/service_role/i)
  })

  it("mapPostgrestServiceRoleError remaps PGRST301 without embedding secrets", () => {
    const err = mapPostgrestServiceRoleError("Cleanup delete on submissions failed", {
      code: "PGRST301",
      message: "No suitable key or wrong key type",
    })
    expect(err.message).toContain("Cleanup delete on submissions failed")
    expect(err.message).toContain(PGRST301_HINT)
    expect(err.message).toMatch(/stale|quoted|status|SERVICE_ROLE_KEY/i)
    expect(err.message).not.toMatch(/eyJ/)
    expect(err.message).not.toMatch(/sb_secret_[A-Za-z0-9]/)

    const plain = mapPostgrestServiceRoleError("Cleanup delete on submissions failed", {
      code: "42501",
      message: "permission denied",
    })
    expect(plain.message).toContain("permission denied")
    expect(plain.message).not.toContain(PGRST301_HINT)
  })

  it("cleanupLocalAuthFixtures fails without opt-in before any DB use", async () => {
    delete process.env.PPC_ALLOW_AUTH_FIXTURES
    await expect(cleanupLocalAuthFixtures()).rejects.toThrow(/PPC_ALLOW_AUTH_FIXTURES/i)
  })

  it("cleanupLocalAuthFixtures fails closed without local URL/service key", async () => {
    process.env.PPC_ALLOW_AUTH_FIXTURES = "local-only"
    delete process.env.SUPABASE_URL
    delete process.env.SUPABASE_SERVICE_ROLE_KEY

    await expect(cleanupLocalAuthFixtures()).rejects.toThrow(
      /SUPABASE_URL|SERVICE_ROLE|non-local|project_id/i,
    )
  })

  it("cleanupLocalAuthFixtures does not accept an injected client parameter", () => {
    expect(cleanupLocalAuthFixtures.length).toBe(0)
  })

  it("cleanup source uses only fixture IDs and fixture emails — not code-only deletes", () => {
    const src = readFileSync(
      join(__dirname, "fixtures", "local-auth-fixtures.ts"),
      "utf8",
    )

    expect(src).toContain("createServiceRoleClient()")
    expect(src).toMatch(/export async function cleanupLocalAuthFixtures\(\)/)
    expect(src).not.toMatch(/cleanupLocalAuthFixtures\(\s*admin/)
    expect(src).not.toMatch(/admin\?:/)

    expect(src).not.toMatch(/\.eq\("code",\s*FIXTURE_CODES/)
    expect(src).not.toMatch(/\.in\("student_number"/)
    expect(src).not.toMatch(/\.in\("instructor_number"/)
    expect(src).not.toMatch(/\.in\("code",\s*\[FIXTURE_CODES/)

    expect(src).toContain("FIXTURE_EMAILS")
    expect(src).toContain("fixtureAuthUserIds")
    expect(src).toContain("fixtureRowIdsByTable")
    expect(src).toContain("mapPostgrestServiceRoleError")

    expect(FIXTURE_CODES.programCode).toBe("RLS1")
    expect(Object.values(FIXTURE_EMAILS)).toHaveLength(5)
    expect(fixtureAuthUserIds()).toHaveLength(5)
    expect(fixtureRowIdsByTable().programs).toEqual([FIXTURE_IDS.program])
  })
})

function restoreEnv(key: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[key]
  } else {
    process.env[key] = value
  }
}
