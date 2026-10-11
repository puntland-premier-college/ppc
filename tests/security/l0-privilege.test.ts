import { describe, expect, it } from "vitest"
import { createAnonClient, isPrivilegeDeniedError } from "./helpers/clients"
import { hasAnonClientEnv } from "./helpers/env"
import { deferredCases, executableCases, rlsMatrix } from "./helpers/matrix"

const canRun = hasAnonClientEnv()

describe("PPC security matrix metadata", () => {
  it("loads a non-empty matrix with executable and deferred cases", () => {
    expect(rlsMatrix.project).toBe("PPC")
    expect(rlsMatrix.cases.length).toBeGreaterThan(0)
    expect(executableCases().length).toBeGreaterThan(0)
    expect(deferredCases().length).toBeGreaterThan(0)
  })

  it("marks remaining deferred role/write cases as not executable yet", () => {
    for (const c of deferredCases()) {
      expect(c.executableNow).toBe(false)
      expect(c.blockedBy?.length ?? 0).toBeGreaterThan(0)
    }
  })
})

describe.runIf(canRun)("L0 privilege denials (anon, local, no fixtures)", () => {
  const anonCases = executableCases().filter(
    (c) => c.actor === "anon" && c.operation === "select" && c.expected === "privilege_deny",
  )

  it("has anon select privilege_deny cases to run", () => {
    expect(anonCases.length).toBeGreaterThan(0)
  })

  for (const testCase of anonCases) {
    it(`${testCase.id}: anon SELECT ${testCase.table} is denied`, async () => {
      const client = createAnonClient()
      const { data, error } = await client.from(testCase.table).select("*").limit(1)

      expect(data === null || data.length === 0).toBe(true)
      expect(error).not.toBeNull()
      expect(isPrivilegeDeniedError(error)).toBe(true)
    })
  }
})

describe.runIf(!canRun)("L0 privilege denials skipped", () => {
  it("skips until SUPABASE_URL and SUPABASE_ANON_KEY are set for local Supabase", () => {
    expect(canRun).toBe(false)
  })
})
