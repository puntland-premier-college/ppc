/**
 * Gated Auth fixture apply/teardown entry (local only).
 *
 * Default: skipped (no database writes).
 * Manual apply:
 *   $env:PPC_ALLOW_AUTH_FIXTURES = 'local-only'
 *   $env:SUPABASE_URL = 'http://127.0.0.1:54321'
 *   $env:SUPABASE_SERVICE_ROLE_KEY = '<from supabase status>'
 *   $env:PPC_RLS_FIXTURE_PASSWORD = '<min 8 chars>'
 *   pnpm test:security:fixtures:local
 *
 * Optional: PPC_AUTH_FIXTURES_MODE=cleanup|setup (default setup = cleanup+seed)
 */

import { describe, expect, it } from "vitest"
import {
  setupLocalAuthFixtures,
  teardownLocalAuthFixtures,
} from "./local-auth-fixtures"

const allowed = process.env.PPC_ALLOW_AUTH_FIXTURES?.trim() === "local-only"
const mode = (process.env.PPC_AUTH_FIXTURES_MODE?.trim() || "setup").toLowerCase()

describe.runIf(!allowed)("local Auth fixtures apply (skipped)", () => {
  it("refuses mutation until PPC_ALLOW_AUTH_FIXTURES=local-only", () => {
    expect(allowed).toBe(false)
  })
})

describe.runIf(allowed)("local Auth fixtures apply", () => {
  it(`runs mode=${mode} against local Supabase only`, async () => {
    if (mode === "cleanup") {
      await teardownLocalAuthFixtures()
      return
    }

    const result = await setupLocalAuthFixtures()
    expect(result.tag).toBe("rls-harness-v1")
    expect(result.userIds.student_a).toBeTruthy()
    expect(result.offeringAId).toBeTruthy()
    expect(result.submissionAId).toBeTruthy()
  })
})
