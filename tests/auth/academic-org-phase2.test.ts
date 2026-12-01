import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import { runCreateDepartment } from "@/lib/admin/department-mutations"
import { runCreateFaculty } from "@/lib/admin/faculty-mutations"
import {
  runCreateGlobalAcademicYear,
  runUpdateGlobalAcademicYear,
} from "@/lib/admin/global-academic-year-mutations"
import { runCreateProgram, runUpdateProgram } from "@/lib/admin/program-mutations"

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
  existing?: Record<string, unknown> | null
  faculty?: Record<string, unknown> | null
  department?: Record<string, unknown> | null
  writeError?: { code?: string; message?: string } | null
  inserts: Record<string, unknown>[]
  updates: Record<string, unknown>[]
}

function createOrgMockClient(state: MockState) {
  return {
    from(name: string) {
      return {
        select() {
          return {
            eq() {
              return {
                maybeSingle: async () => {
                  if (name === "faculties") {
                    return {
                      data: state.faculty ?? state.existing ?? null,
                      error: null,
                    }
                  }
                  if (name === "departments") {
                    return {
                      data: state.department ?? state.existing ?? null,
                      error: null,
                    }
                  }
                  if (name === "programs") {
                    return {
                      data:
                        state.existing === undefined
                          ? { code: "BCS" }
                          : state.existing,
                      error: null,
                    }
                  }
                  return {
                    data: state.existing ?? { id: "row-1" },
                    error: null,
                  }
                },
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
          state.updates.push(payload)
          const result = Promise.resolve({
            data: null,
            error: state.writeError ?? null,
            count: state.writeError ? 0 : 1,
          })
          const chain = {
            eq() {
              return Object.assign(result, {
                neq() {
                  return result
                },
              })
            },
            neq() {
              return result
            },
          }
          return chain
        },
      }
    },
  }
}

function facultyForm(extra: Record<string, string> = {}) {
  const fd = new FormData()
  fd.set("name", "Faculty of Computing")
  fd.set("code", "FOC")
  fd.set("status", "Active")
  fd.set("description", "Computing programs")
  for (const [key, value] of Object.entries(extra)) fd.set(key, value)
  return fd
}

function departmentForm(extra: Record<string, string> = {}) {
  const fd = new FormData()
  fd.set("name", "Computer Science")
  fd.set("code", "CS")
  fd.set("facultyId", "faculty-1")
  fd.set("status", "Active")
  for (const [key, value] of Object.entries(extra)) fd.set(key, value)
  return fd
}

function globalYearForm(extra: Record<string, string> = {}) {
  const fd = new FormData()
  fd.set("label", "2026–2027")
  fd.set("status", "Upcoming")
  fd.set("startDate", "2026-09-01")
  fd.set("endDate", "2027-08-31")
  for (const [key, value] of Object.entries(extra)) fd.set(key, value)
  return fd
}

describe("Phase 2 academic organization mutations", () => {
  it("rejects non-admin faculty create", async () => {
    const result = await runCreateFaculty(facultyForm(), {
      loadSession: async () => session(["student"]),
      createSessionClient: async () =>
        createOrgMockClient({ inserts: [], updates: [] }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("creates faculty for admin", async () => {
    const state: MockState = { inserts: [], updates: [] }
    const result = await runCreateFaculty(facultyForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createOrgMockClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.inserts[0]).toMatchObject({
      code: "FOC",
      name: "Faculty of Computing",
      status: "active",
    })
  })

  it("rejects department for inactive faculty", async () => {
    const state: MockState = {
      inserts: [],
      updates: [],
      faculty: { id: "faculty-1", status: "inactive" },
    }
    const result = await runCreateDepartment(departmentForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createOrgMockClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })

  it("creates department under active faculty", async () => {
    const state: MockState = {
      inserts: [],
      updates: [],
      faculty: { id: "faculty-1", status: "active" },
    }
    const result = await runCreateDepartment(departmentForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createOrgMockClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.inserts[0]).toMatchObject({
      faculty_id: "faculty-1",
      code: "CS",
      status: "active",
    })
  })

  it("rejects overlapping global academic year dates", async () => {
    const result = await runCreateGlobalAcademicYear(
      globalYearForm({ startDate: "2027-09-01", endDate: "2027-01-01" }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () =>
          createOrgMockClient({ inserts: [], updates: [] }) as never,
      },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("validation")
      expect(result.message).toMatch(/End date/i)
    }
  })

  it("creates global academic year for admin", async () => {
    const state: MockState = { inserts: [], updates: [] }
    const result = await runCreateGlobalAcademicYear(globalYearForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createOrgMockClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.inserts[0]).toMatchObject({
      name: "2026–2027",
      status: "upcoming",
      start_date: "2026-09-01",
      end_date: "2027-08-31",
    })
  })

  it("maps academic_years RLS recursion to an actionable unavailable error", async () => {
    const state: MockState = {
      inserts: [],
      updates: [],
      writeError: {
        code: "42P17",
        message: 'infinite recursion detected in policy for relation "academic_years"',
      },
    }
    const result = await runCreateGlobalAcademicYear(globalYearForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createOrgMockClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("unavailable")
      expect(result.message).toMatch(/20261127110000_fix_academic_years_semesters_rls_recursion/)
    }
  })

  it("rejects non-admin global academic year create", async () => {
    const result = await runCreateGlobalAcademicYear(globalYearForm(), {
      loadSession: async () => session(["student"]),
      createSessionClient: async () =>
        createOrgMockClient({ inserts: [], updates: [] }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("updates global year and clears other active years when activating", async () => {
    const state: MockState = {
      inserts: [],
      updates: [],
      existing: { id: "year-1" },
    }
    const result = await runUpdateGlobalAcademicYear(
      globalYearForm({ id: "year-1", status: "Active" }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () => createOrgMockClient(state) as never,
      },
    )
    expect(result.ok).toBe(true)
    expect(state.updates.some((row) => row.status === "upcoming")).toBe(true)
    expect(state.updates.some((row) => row.status === "active")).toBe(true)
  })

  it("requires an active department when creating a program", async () => {
    const state: MockState = { inserts: [], updates: [], existing: null }
    const fd = new FormData()
    fd.set("code", "BCSX")
    fd.set("name", "Bachelor of Computer Science")
    fd.set("programType", "Bachelor Degree")
    fd.set("status", "Active")
    fd.set("departmentId", "")
    const result = await runCreateProgram(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createOrgMockClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("validation")
      expect(result.message.toLowerCase()).toMatch(/department/)
    }
    expect(state.inserts).toHaveLength(0)
  })

  it("rejects program department that is inactive", async () => {
    const state: MockState = {
      inserts: [],
      updates: [],
      existing: { code: "BCS" },
      department: { id: "dept-1", status: "inactive" },
    }
    const fd = new FormData()
    fd.set("code", "BCS")
    fd.set("name", "Bachelor of Computer Science")
    fd.set("programType", "Bachelor Degree")
    fd.set("status", "Active")
    fd.set("departmentId", "dept-1")
    const result = await runUpdateProgram(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createOrgMockClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })
})

describe("Phase 2 migration contracts", () => {
  it("prepares additive faculty/department/global year/program_courses migrations", () => {
    const faculties = readFileSync(
      join(
        ROOT,
        "supabase/migrations/20261126140000_academic_org_faculties_departments.sql",
      ),
      "utf8",
    )
    const globalYears = readFileSync(
      join(ROOT, "supabase/migrations/20261126140100_global_academic_years.sql"),
      "utf8",
    )
    const programCourses = readFileSync(
      join(ROOT, "supabase/migrations/20261126140200_program_courses.sql"),
      "utf8",
    )
    const grants = readFileSync(
      join(
        ROOT,
        "supabase/migrations/20261126140300_academic_org_rls_and_grants.sql",
      ),
      "utf8",
    )

    expect(faculties).toMatch(/create table public\.faculties/)
    expect(faculties).toMatch(/create table public\.departments/)
    expect(faculties).toMatch(/add column department_id/)
    expect(faculties).toMatch(/Null means Unassigned/i)

    expect(globalYears).not.toMatch(/create table public\.global_academic_years/)
    expect(globalYears).toMatch(/alter table public\.academic_years/)
    expect(globalYears).toMatch(/drop column program_id/)
    expect(globalYears).toMatch(/add column program_id uuid/)

    expect(programCourses).toMatch(/create table public\.program_courses/)
    expect(programCourses).toMatch(/unique \(program_id, course_id\)/)
    expect(programCourses).not.toMatch(/alter table public\.courses/)
    expect(programCourses).not.toMatch(/insert into public\.program_courses/i)
    expect(programCourses).not.toMatch(/from public\.course_offerings/i)

    expect(grants).toMatch(/is_admin\(\)/)
    expect(grants).toMatch(/grant insert \(code, name, description, status\)/)
    expect(grants).not.toMatch(/global_academic_years/)
    expect(grants).toMatch(/grant insert \(name, start_date, end_date, status\)/)
    expect(grants).toMatch(/grant insert \(department_id\) on table public\.programs/)
  })

  it("redesigns academic_years as global and adds course_offerings.program_id", () => {
    const globalYears = readFileSync(
      join(ROOT, "supabase/migrations/20261126140100_global_academic_years.sql"),
      "utf8",
    )
    expect(globalYears).toMatch(/drop column program_id,\s+drop column year_number/i)
    expect(globalYears).toMatch(/alter table public\.course_offerings\s+add column program_id/i)
    expect(globalYears).not.toMatch(/global_academic_year_id/)
  })

  it("removes academic_years.program_id dependencies before dropping the column", () => {
    const globalYears = readFileSync(
      join(ROOT, "supabase/migrations/20261126140100_global_academic_years.sql"),
      "utf8",
    )
    const dropPolicyIdx = globalYears.indexOf(
      "drop policy if exists academic_years_select_active_related",
    )
    const addOfferingProgramIdx = globalYears.indexOf(
      "alter table public.course_offerings\n  add column program_id",
    )
    const helperIdx = globalYears.indexOf(
      "create or replace function public.student_can_view_course_offering",
    )
    const dropColumnIdx = globalYears.indexOf("drop column program_id")
    const recreateYearPolicyIdx = globalYears.lastIndexOf(
      "create policy academic_years_select_active_related",
    )
    const recreateSemesterPolicyIdx = globalYears.lastIndexOf(
      "create policy semesters_select_active_related",
    )

    expect(dropPolicyIdx).toBeGreaterThan(-1)
    expect(addOfferingProgramIdx).toBeGreaterThan(dropPolicyIdx)
    expect(helperIdx).toBeGreaterThan(addOfferingProgramIdx)
    expect(dropColumnIdx).toBeGreaterThan(helperIdx)
    expect(recreateYearPolicyIdx).toBeGreaterThan(dropColumnIdx)
    expect(recreateSemesterPolicyIdx).toBeGreaterThan(dropColumnIdx)

    expect(globalYears).toMatch(/e\.program_id = co\.program_id/)
    expect(globalYears).not.toMatch(/e\.program_id = ay\.program_id/)
    expect(globalYears).not.toMatch(/p\.id = academic_years\.program_id/)
    expect(globalYears).not.toMatch(/p\.id = ay\.program_id/)
    expect(globalYears).not.toMatch(/^\s*begin\s*;/im)
    expect(globalYears).not.toMatch(/^\s*commit\s*;/im)
    expect(globalYears).toMatch(/single transaction/i)
    expect(globalYears).toMatch(/using \(\s*status = 'active'/)
    expect(globalYears).not.toMatch(/using\s*\(\s*true\s*\)/)
  })

  it("prepares academic_years↔semesters RLS recursion fix migration", () => {
    const fix = readFileSync(
      join(
        ROOT,
        "supabase/migrations/20261127110000_fix_academic_years_semesters_rls_recursion.sql",
      ),
      "utf8",
    )
    expect(fix).toMatch(/create or replace function public\.is_active_academic_year/)
    expect(fix).toMatch(/create or replace function public\.instructor_assigned_to_academic_year/)
    expect(fix).toMatch(/security definer/i)
    expect(fix).toMatch(/drop policy if exists academic_years_select_active_related/)
    expect(fix).toMatch(/drop policy if exists semesters_select_active_related/)
    expect(fix).toMatch(/instructor_assigned_to_academic_year\(academic_years\.id\)/)
    expect(fix).toMatch(/is_active_academic_year\(semesters\.academic_year_id\)/)
    expect(fix).not.toMatch(/using\s*\(\s*true\s*\)/)
    expect(fix).not.toMatch(/grant\s+all\s+on\s+table\s+public\.academic_years/i)
  })
})
