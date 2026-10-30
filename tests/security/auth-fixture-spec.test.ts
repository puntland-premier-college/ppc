import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import {
  assertFixtureSpecValid,
  FINANCE_TABLES,
  FIXTURE_ACTORS,
  FIXTURE_CLEANUP_ORDER,
  FIXTURE_CODES,
  FIXTURE_EMAILS,
  FIXTURE_IDS,
  FIXTURE_TABLES,
  MATRIX_CASES_REQUIRING_FIXTURES,
  fixtureAuthUserIds,
  fixtureRowIdsByTable,
  validateFixtureSpec,
} from "./fixtures/auth-fixture-spec"
import { deferredCases } from "./helpers/matrix"

const __dirname = dirname(fileURLToPath(import.meta.url))

describe("auth fixture spec (static, no database)", () => {
  it("passes validateFixtureSpec with no issues", () => {
    expect(validateFixtureSpec()).toEqual([])
    expect(() => assertFixtureSpecValid()).not.toThrow()
  })

  it("defines five dedicated rls-*@example.test identities", () => {
    expect(FIXTURE_ACTORS).toEqual([
      "student_a",
      "student_b",
      "instructor_a",
      "instructor_b",
      "admin",
    ])
    for (const actor of FIXTURE_ACTORS) {
      expect(FIXTURE_EMAILS[actor]).toMatch(/^rls-.+@example\.test$/)
    }
    expect(new Set(fixtureAuthUserIds()).size).toBe(5)
  })

  it("keeps finance tables out of the fixture write set", () => {
    for (const table of FINANCE_TABLES) {
      expect(FIXTURE_TABLES).not.toContain(table)
    }
  })

  it("lists cleanup order covering every fixture table without truncation semantics", () => {
    expect(FIXTURE_CLEANUP_ORDER[0]).toBe("exam_answers")
    expect(FIXTURE_CLEANUP_ORDER.at(-1)).toBe("profiles")
    for (const table of FIXTURE_TABLES) {
      expect(FIXTURE_CLEANUP_ORDER).toContain(table)
    }
  })

  it("maps row ids for deterministic cleanup", () => {
    const byTable = fixtureRowIdsByTable()
    expect(byTable.submissions).toEqual([FIXTURE_IDS.submissionA])
    expect(byTable.course_modules).toEqual([FIXTURE_IDS.moduleB])
    expect(byTable.course_offerings).toEqual([
      FIXTURE_IDS.offeringA,
      FIXTURE_IDS.offeringB,
    ])
    expect(FIXTURE_CODES.programCode).toBe("RLS1")
  })

  it("covers deferred matrix cases that list fixtures as a blocker", () => {
    const needingFixtures = deferredCases().filter((c) =>
      c.blockedBy?.includes("fixtures"),
    )
    const covered = new Set(MATRIX_CASES_REQUIRING_FIXTURES)
    for (const c of needingFixtures) {
      expect(covered.has(c.id as (typeof MATRIX_CASES_REQUIRING_FIXTURES)[number])).toBe(
        true,
      )
    }
  })

  it("does not import service-role into client helpers", () => {
    const clientsSrc = readFileSync(join(__dirname, "helpers", "clients.ts"), "utf8")
    const actorsSrc = readFileSync(
      join(__dirname, "helpers", "fixture-actors.ts"),
      "utf8",
    )
    expect(clientsSrc).not.toContain('from "../fixtures/service-role"')
    expect(clientsSrc).not.toContain("createServiceRoleClient")
    expect(clientsSrc).not.toContain("SUPABASE_SERVICE_ROLE_KEY")
    expect(actorsSrc).not.toContain("SUPABASE_SERVICE_ROLE_KEY")
    expect(actorsSrc).not.toContain("createServiceRoleClient")
    expect(actorsSrc).not.toContain('from "../fixtures/service-role"')
  })

  it("service-role module stays fail-closed for non-local URLs", () => {
    const src = readFileSync(join(__dirname, "fixtures", "service-role.ts"), "utf8")
    expect(src).toContain("127.0.0.1:54321")
    expect(src).toContain("localhost:54321")
    expect(src).toContain("PPC_ALLOW_AUTH_FIXTURES")
    expect(src).toContain('project_id = "ppc"')
  })
})
