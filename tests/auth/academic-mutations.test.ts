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
    mustChangePassword: false,
  }
}

type MockState = {
  existing?: { id: string } | null
  /** Rows returned by list selects (e.g. duplicate-name checks). */
  listRows?: Array<{ id: string; name: string }>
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
              const listResult = Promise.resolve({
                data: state.listRows ?? [],
                error: null,
              })
              return Object.assign(listResult, {
                maybeSingle: async () => ({
                  data: state.existing ?? null,
                  error: null,
                }),
              })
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
    name: "2026–2027",
    status: "Upcoming",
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
      name: "2026–2027",
      status: "upcoming",
    })
    expect(state.inserts[0]).not.toHaveProperty("program_id")
    expect(state.inserts[0]).not.toHaveProperty("year_number")
  })

  it("maps unique academic year label conflict", async () => {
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

  it("saves the chosen start and end dates when creating a semester", async () => {
    const state: MockState = { inserts: [], updates: [] }
    const result = await runCreateSemester(
      semesterForm({ startDate: "2027-09-01", endDate: "2028-01-31" }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () => createMockClient("semesters", state) as never,
      },
    )
    expect(result.ok).toBe(true)
    expect(state.inserts[0]).toMatchObject({ start_date: "2027-09-01", end_date: "2028-01-31" })
  })

  it("saves edited dates, and clears them only when the form sends them empty", async () => {
    const state: MockState = { existing: { id: "sem-1" }, inserts: [], updates: [] }
    const deps = {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockClient("semesters", state) as never,
    }
    await runUpdateSemester(semesterForm({ id: "sem-1", startDate: "2027-02-15", endDate: "2027-07-31" }), deps)
    expect(state.updates[0]).toMatchObject({ start_date: "2027-02-15", end_date: "2027-07-31" })

    await runUpdateSemester(semesterForm({ id: "sem-1", startDate: "", endDate: "" }), deps)
    expect(state.updates[1]).toMatchObject({ start_date: null, end_date: null })

    // Archive (and other callers) send no date fields: existing dates are left alone.
    await runUpdateSemester(semesterForm({ id: "sem-1", status: "Archived" }), deps)
    expect(state.updates[2]).not.toHaveProperty("start_date")
    expect(state.updates[2]).not.toHaveProperty("end_date")
  })

  it("rejects duplicate semester names within the same academic year", async () => {
    const state: MockState = {
      inserts: [],
      updates: [],
      listRows: [{ id: "sem-existing", name: "Semester 1" }],
    }
    const result = await runCreateSemester(semesterForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockClient("semesters", state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("duplicate")
      expect(result.message).toMatch(/already has a semester with that name/i)
    }
    expect(state.inserts).toHaveLength(0)
  })

  it("rejects semester end date on or before start date", async () => {
    const result = await runCreateSemester(
      semesterForm({ startDate: "2027-01-01", endDate: "2026-09-01" }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () =>
          createMockClient("semesters", { inserts: [], updates: [] }) as never,
      },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("validation")
      expect(result.message).toMatch(/End date/i)
    }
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
      "/admin/academics/faculties",
      "/admin/academics/departments",
      "/admin/academics/programs",
      "/admin/academics/academic-years",
      "/admin/academics/semesters",
    ])
    expect(
      isNavGroupActive("/admin/academics/academic-years", academic!, "/admin"),
    ).toBe(true)
    expect(isNavGroupActive("/admin/academics/programs", academic!, "/admin")).toBe(
      true,
    )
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

  it("stage2 history is program-scoped; redesign migration makes academic_years global", () => {
    const stage2 = readFileSync(
      join(ROOT, "supabase/migrations/20261002043346_stage2_academic_structure.sql"),
      "utf8",
    )
    expect(stage2).toMatch(/create table public\.academic_years/)
    expect(stage2).toMatch(/program_id uuid not null/)
    expect(stage2).toMatch(/create table public\.semesters/)
    expect(stage2).not.toMatch(/start_date/)
    expect(stage2).not.toMatch(/end_date/)

    const redesign = readFileSync(
      join(ROOT, "supabase/migrations/20261126140100_global_academic_years.sql"),
      "utf8",
    )
    expect(redesign).not.toMatch(/create table public\.global_academic_years/)
    expect(redesign).toMatch(/alter table public\.academic_years/)
    expect(redesign).toMatch(/drop column program_id/)
    expect(redesign).toMatch(/year_number/)
    expect(redesign).toMatch(/add column start_date date/)
    expect(redesign).toMatch(/add column end_date date/)
  })
})
