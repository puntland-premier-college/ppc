/**
 * Documents Stage 3 cloud/local runtime security blockers.
 * These tests assert the fixture/runtime plan exists — they do NOT execute
 * cloud JWT checks (local Supabase + fixtures required; not approved here).
 */

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")
const FIXTURE_README = join(ROOT, "tests/security/fixtures/README.md")
const FIXTURE_SPEC = join(ROOT, "tests/security/fixtures/auth-fixture-spec.ts")
const RLS_RUNTIME = join(ROOT, "tests/security/exams-v1-rls-runtime.test.ts")

describe("Exams V1 Stage 3 runtime security plan (documentation)", () => {
  it("local auth fixtures and Exams V1 RLS runtime suite exist", () => {
    expect(existsSync(FIXTURE_README)).toBe(true)
    expect(existsSync(FIXTURE_SPEC)).toBe(true)
    expect(existsSync(RLS_RUNTIME)).toBe(true)
  })

  it("fixture identities cover student A/B and instructor A/B isolation", () => {
    const spec = readFileSync(FIXTURE_SPEC, "utf8")
    expect(spec).toMatch(/rls-student-a@example\.test/)
    expect(spec).toMatch(/rls-student-b@example\.test/)
    expect(spec).toMatch(/rls-instructor-a@example\.test/)
    expect(spec).toMatch(/rls-instructor-b@example\.test/)
  })

  it("existing Exams V1 runtime suite covers key CBT isolation scenarios", () => {
    const runtime = readFileSync(RLS_RUNTIME, "utf8")
    expect(runtime).toMatch(/EXM-V1-ANSWER-KEY-STUDENT-DENY/)
    expect(runtime).toMatch(/EXM-V1-ENROLLMENT/)
    expect(runtime).toMatch(/EXM-V1-DIRECT-ATTEMPT-INSERT-DENY/)
    expect(runtime).toMatch(/start_or_resume_exam_attempt/)
  })

  it("documents that cloud JWT execution requires approved local fixtures", () => {
    const readme = readFileSync(FIXTURE_README, "utf8")
    expect(readme).toMatch(/local-only/)
    expect(readme).toMatch(/PPC_ALLOW_AUTH_FIXTURES/)
  })
})
