/**
 * L1/L2 authenticated RLS runtime checks (read-only SELECT).
 * Uses anon key + fixture user JWT — never service-role.
 * Requires local Supabase, applied test GRANTs, seeded Auth fixtures,
 * and PPC_RLS_FIXTURE_PASSWORD (or per-actor TEST_*_PASSWORD).
 */

import { describe, expect, it } from "vitest"
import { FIXTURE_IDS } from "./fixtures/auth-fixture-spec"
import {
  createAuthenticatedClient,
  isPrivilegeDeniedError,
  isRlsFilteredSelect,
} from "./helpers/clients"
import { hasAuthenticatedFixtureEnv } from "./helpers/env"

const canRun = hasAuthenticatedFixtureEnv()

describe.runIf(canRun)("L1/L2 authenticated RLS (read-only, local fixtures)", () => {
  it("I2-STUDENT-A-READ-STUDENT-B-PROFILE: Student A cannot SELECT Student B profile (RLS filter)", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client
      .from("profiles")
      .select("id")
      .eq("id", FIXTURE_IDS.users.student_b)

    expect(isPrivilegeDeniedError(error)).toBe(false)
    expect(isRlsFilteredSelect(data, error)).toBe(true)
  })

  it("E4-STUDENT-A-UNENROLLED-OFFERING: Student A cannot SELECT Course B module (RLS filter)", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client
      .from("course_modules")
      .select("id")
      .eq("id", FIXTURE_IDS.moduleB)

    expect(isPrivilegeDeniedError(error)).toBe(false)
    expect(isRlsFilteredSelect(data, error)).toBe(true)
  })

  it("S1-STUDENT-A-OWN-SUBMISSION: Student A can SELECT own submission", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client
      .from("submissions")
      .select("id, student_id")
      .eq("id", FIXTURE_IDS.submissionA)

    expect(isPrivilegeDeniedError(error)).toBe(false)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(data?.[0]?.id).toBe(FIXTURE_IDS.submissionA)
    expect(data?.[0]?.student_id).toBe(FIXTURE_IDS.users.student_a)
  })

  it("A1-ADMIN-SELECT-ENROLLMENTS: Admin can SELECT fixture enrollments", async () => {
    const client = await createAuthenticatedClient("admin")
    const { data, error } = await client
      .from("enrollments")
      .select("id")
      .in("id", [FIXTURE_IDS.enrollmentA, FIXTURE_IDS.enrollmentB])

    expect(isPrivilegeDeniedError(error)).toBe(false)
    expect(error).toBeNull()
    const ids = new Set((data ?? []).map((row) => row.id as string))
    expect(ids.has(FIXTURE_IDS.enrollmentA)).toBe(true)
    expect(ids.has(FIXTURE_IDS.enrollmentB)).toBe(true)
  })

  it("F1-STUDENT-FINANCE-SELECT: Student A invoices SELECT is privilege_deny (no GRANT)", async () => {
    const client = await createAuthenticatedClient("student_a")
    const { data, error } = await client.from("invoices").select("id").limit(1)

    expect(data === null || data.length === 0).toBe(true)
    expect(error).not.toBeNull()
    expect(isPrivilegeDeniedError(error)).toBe(true)
    expect(isRlsFilteredSelect(data, error)).toBe(false)
  })
})

describe.runIf(!canRun)("L1/L2 authenticated RLS skipped", () => {
  it("skips until local URL/anon key and PPC_RLS_FIXTURE_PASSWORD (or TEST_*_PASSWORD) are set", () => {
    expect(canRun).toBe(false)
  })
})
