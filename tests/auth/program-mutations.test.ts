import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  PROGRAM_CODE_RE,
  runCreateProgram,
  runUpdateProgram,
} from "@/lib/admin/program-mutations"

const ROOT = join(__dirname, "../..")

function session(
  roles: PortalSession["roles"],
  userId = "admin-user-id",
): PortalSession {
  return {
    userId,
    email: "admin@example.com",
    roles,
    displayName: "Admin",
    initials: "A",
  }
}

type MockState = {
  existing?: { code: string } | null
  lookupError?: { code?: string; message?: string } | null
  writeError?: { code?: string; message?: string } | null
  updateCount?: number
  inserts: Record<string, unknown>[]
  updates: { payload: Record<string, unknown>; code: string }[]
}

function createMockSessionClient(state: MockState) {
  return {
    from(table: string) {
      if (table !== "programs") {
        throw new Error(`Unexpected table ${table}`)
      }
      return {
        select() {
          return {
            eq() {
              return {
                maybeSingle: async () => ({
                  data: state.existing ?? null,
                  error: state.lookupError ?? null,
                }),
              }
            },
          }
        },
        insert: async (payload: Record<string, unknown>) => {
          state.inserts.push(payload)
          if (state.writeError) return { data: null, error: state.writeError }
          return { data: null, error: null }
        },
        update(payload: Record<string, unknown>) {
          return {
            eq: async (_col: string, code: string) => {
              state.updates.push({ payload, code })
              if (state.writeError) {
                return { data: null, error: state.writeError, count: 0 }
              }
              return {
                data: null,
                error: null,
                count: state.updateCount ?? 1,
              }
            },
          }
        },
      }
    },
  }
}

function programForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values = {
    code: "BCS",
    name: "Bachelor of Computer Science",
    programType: "Bachelor Degree",
    description: "Core computing program",
    duration: "4 Years",
    status: "Active",
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) {
    fd.set(key, value)
  }
  return fd
}

describe("program mutations", () => {
  it("accepts valid program codes", () => {
    expect(PROGRAM_CODE_RE.test("BCS")).toBe(true)
    expect(PROGRAM_CODE_RE.test("GDS-1")).toBe(true)
    expect(PROGRAM_CODE_RE.test("1BCS")).toBe(false)
    expect(PROGRAM_CODE_RE.test("b")).toBe(false)
  })

  it("rejects non-admin callers", async () => {
    const result = await runCreateProgram(programForm(), {
      loadSession: async () => session(["student"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("validates required fields", async () => {
    const result = await runCreateProgram(programForm({ name: "" }), {
      loadSession: async () => session(["admin"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })

  it("rejects duplicate program codes before insert", async () => {
    const state: MockState = { existing: { code: "BCS" }, inserts: [], updates: [] }
    const result = await runCreateProgram(programForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("duplicate")
    expect(state.inserts).toHaveLength(0)
  })

  it("creates a program with mapped DB enums", async () => {
    const state: MockState = { existing: null, inserts: [], updates: [] }
    const result = await runCreateProgram(programForm({ status: "Draft" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.inserts).toEqual([
      {
        code: "BCS",
        name: "Bachelor of Computer Science",
        program_type: "bachelor",
        description: "Core computing program",
        duration: "4 Years",
        status: "inactive",
      },
    ])
  })

  it("maps unique violation on insert to duplicate", async () => {
    const state: MockState = {
      existing: null,
      inserts: [],
      updates: [],
      writeError: { code: "23505", message: "duplicate key" },
    }
    const result = await runCreateProgram(programForm({ code: "NEW" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("duplicate")
  })

  it("updates an existing program without changing code", async () => {
    const state: MockState = {
      existing: { code: "BCS" },
      inserts: [],
      updates: [],
    }
    const result = await runUpdateProgram(
      programForm({ name: "BCS Updated", status: "Archived" }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () =>
          createMockSessionClient(state) as never,
      },
    )
    expect(result.ok).toBe(true)
    expect(state.updates).toHaveLength(1)
    expect(state.updates[0].code).toBe("BCS")
    expect(state.updates[0].payload).toMatchObject({
      name: "BCS Updated",
      status: "archived",
      program_type: "bachelor",
    })
    expect(state.updates[0].payload).not.toHaveProperty("code")
  })

  it("edit form must submit code via readOnly not disabled (regression guard)", () => {
    const src = readFileSync(
      join(ROOT, "components/admin/programs/program-form-modal.tsx"),
      "utf8",
    )
    // Disabled inputs are omitted from FormData; edit would lose program code.
    expect(src).toMatch(/name="code"/)
    expect(src).toMatch(/readOnly=\{isEdit\}/)
    expect(src).not.toMatch(/disabled=\{pending \|\| isEdit\}/)
  })

  it("returns not_found when updating a missing program", async () => {
    const state: MockState = { existing: null, inserts: [], updates: [] }
    const result = await runUpdateProgram(programForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("not_found")
  })

  it("maps privilege errors clearly", async () => {
    const state: MockState = {
      existing: null,
      inserts: [],
      updates: [],
      writeError: { code: "42501", message: "permission denied for table programs" },
    }
    const result = await runCreateProgram(programForm({ code: "XYZ" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("privilege")
      expect(result.message).toMatch(/write grants/i)
    }
  })
})
