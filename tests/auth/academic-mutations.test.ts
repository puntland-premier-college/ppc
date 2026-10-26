import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  runCreateAcademicYear,
  runCreateSemester,
  runUpdateAcademicYear,
  runUpdateSemester,
} from "@/lib/admin/academic-mutations"
import { isNavGroupActive, portalNavigation } from "@/config/navigation"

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
  existing?: { id: string } | null
  writeError?: { code?: string; message?: string } | null
  updateCount?: number
  inserts: Record<string, unknown>[]
  updates: Record<string, unknown>[]
}

function createMockClient(table: "academic_years" | "semesters", state: MockState) {
  return {
    from(name: string) {
      if (name !== table) throw new Error(`Unexpected table ${name}`)
      return {
        select() {
          return {
            eq() {
              return {
                maybeSingle: async () => ({
                  data: state.existing ?? null,
                  error: null,
                }),
              }
            },
          }
        },
        insert(payload: Record<string, unknown>) {
          state.inserts.push(payload)
          return {
            select() {
              return {
                maybeSingle: async () => {
                  if (state.writeError) {
                    return { data: null, error: state.writeError }
                  }
                  return { data: { id: "new-id" }, error: null }
                },
              }
            },
          }
        },
        update(payload: Record<string, unknown>) {
          return {
            eq: async () => {
              state.updates.push(payload)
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

function yearForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values = {
    programId: "prog-1",
    name: "2026–2027",
    yearNumber: "1",
    status: "Active",
    ...overrides,
  }
  for (const [k, v] of Object.entries(values)) fd.set(k, v)
  return fd
}

function semesterForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values = {
    academicYearId: "year-1",
    name: "Semester 1",
    semesterNumber: "1",
    status: "Active",
    ...overrides,
  }
  for (const [k, v] of Object.entries(values)) fd.set(k, v)
  return fd
}

describe("academic mutations", () => {
  it("rejects non-admin callers", async () => {
    const result = await runCreateAcademicYear(yearForm(), {
      loadSession: async () => session(["student"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("creates academic year with mapped status", async () => {
    const state: MockState = { inserts: [], updates: [] }
    const result = await runCreateAcademicYear(yearForm({ status: "Draft" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockClient("academic_years", state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.inserts[0]).toMatchObject({
      program_id: "prog-1",
      name: "2026–2027",
      year_number: 1,
      status: "inactive",
    })
  })

  it("maps unique year_number conflict", async () => {
    const state: MockState = {
      inserts: [],
      updates: [],
      writeError: { code: "23505", message: "duplicate key" },
    }
    const result = await runCreateAcademicYear(yearForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockClient("academic_years", state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("duplicate")
  })

  it("creates semester under academic year", async () => {
    const state: MockState = { inserts: [], updates: [] }
    const result = await runCreateSemester(semesterForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockClient("semesters", state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.inserts[0]).toMatchObject({
      academic_year_id: "year-1",
      name: "Semester 1",
      semester_number: 1,
      status: "active",
    })
  })

  it("updates semester without delete path", async () => {
    const state: MockState = {
      existing: { id: "sem-1" },
      inserts: [],
      updates: [],
    }
    const fd = semesterForm({ id: "sem-1", name: "Semester 1A", status: "Archived" })
    const result = await runUpdateSemester(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockClient("semesters", state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.updates[0]).toMatchObject({
      name: "Semester 1A",
      status: "archived",
    })
  })

  it("updates academic year", async () => {
    const state: MockState = {
      existing: { id: "year-1" },
      inserts: [],
      updates: [],
    }
    const fd = yearForm({ id: "year-1", name: "2027–2028" })
    const result = await runUpdateAcademicYear(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockClient("academic_years", state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.updates[0]).toMatchObject({ name: "2027–2028" })
  })

  it("admin nav includes expandable Academic Management children", () => {
    const academic = portalNavigation.admin.main.find(
      (item) => item.label === "Academic Management",
    )
    expect(academic?.children?.map((c) => c.href)).toEqual([
      "/admin/academic/years",
      "/admin/academic/semesters",
    ])
    expect(
      isNavGroupActive("/admin/academic/years", academic!, "/admin"),
    ).toBe(true)
  })

  it("course form keeps dependent year/semester selection", () => {
    const form = readFileSync(
      join(ROOT, "components/admin/courses/course-form-modal.tsx"),
      "utf8",
    )
    expect(form).toMatch(/Academic Year/)
    expect(form).toMatch(/item\.academicYearId === academicYearId/)
    expect(form).toMatch(/setSemesterId\(''\)/)
  })

  it("schema has no start/end date columns on academic tables", () => {
    const migration = readFileSync(
      join(ROOT, "supabase/migrations/20261002043346_stage2_academic_structure.sql"),
      "utf8",
    )
    expect(migration).toMatch(/create table public\.academic_years/)
    expect(migration).toMatch(/create table public\.semesters/)
    expect(migration).not.toMatch(/start_date/)
    expect(migration).not.toMatch(/end_date/)
  })
})
