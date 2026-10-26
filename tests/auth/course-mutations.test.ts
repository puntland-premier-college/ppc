import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  COURSE_CODE_RE,
  runAssignCourseInstructor,
  runCreateCourse,
  runUpdateCourse,
} from "@/lib/admin/course-mutations"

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
  existing?: { id?: string; code: string } | null
  offerings?: Array<{ id: string; status: string }>
  lookupError?: { code?: string; message?: string } | null
  writeError?: { code?: string; message?: string } | null
  updateCount?: number
  inserts: Record<string, unknown>[]
  offeringInserts: Record<string, unknown>[]
  updates: { table: string; payload: Record<string, unknown> }[]
}

function createMockSessionClient(state: MockState) {
  return {
    from(table: string) {
      if (table === "courses") {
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
          insert(payload: Record<string, unknown>) {
            state.inserts.push(payload)
            return {
              select() {
                return {
                  maybeSingle: async () => {
                    if (state.writeError) {
                      return { data: null, error: state.writeError }
                    }
                    return {
                      data: { id: "course-uuid-1" },
                      error: null,
                    }
                  },
                }
              },
            }
          },
          update(payload: Record<string, unknown>) {
            return {
              eq: async () => {
                state.updates.push({ table: "courses", payload })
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
      }
      if (table === "course_offerings") {
        return {
          select() {
            return {
              eq: async () => ({
                data: state.offerings ?? [],
                error: null,
              }),
            }
          },
          insert(payload: Record<string, unknown>) {
            state.offeringInserts.push(payload)
            return {
              select() {
                return {
                  maybeSingle: async () => {
                    if (state.writeError) {
                      return { data: null, error: state.writeError }
                    }
                    return { data: { id: "offering-uuid-1" }, error: null }
                  },
                }
              },
            }
          },
          update(payload: Record<string, unknown>) {
            return {
              eq: async () => {
                state.updates.push({ table: "course_offerings", payload })
                if (state.writeError) {
                  return { data: null, error: state.writeError }
                }
                return { data: null, error: null }
              },
            }
          },
        }
      }
      throw new Error(`Unexpected table ${table}`)
    },
  }
}

function courseForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values = {
    code: "CS101",
    name: "Programming Fundamentals",
    description: "Intro course",
    credits: "3",
    status: "Active",
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) {
    fd.set(key, value)
  }
  return fd
}

describe("course mutations", () => {
  it("accepts valid course codes", () => {
    expect(COURSE_CODE_RE.test("CS101")).toBe(true)
    expect(COURSE_CODE_RE.test("BUS-102")).toBe(true)
    expect(COURSE_CODE_RE.test("1CS")).toBe(false)
  })

  it("rejects non-admin callers", async () => {
    const result = await runCreateCourse(courseForm(), {
      loadSession: async () => session(["student"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("validates required fields", async () => {
    const result = await runCreateCourse(courseForm({ name: "" }), {
      loadSession: async () => session(["admin"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })

  it("rejects duplicate course codes", async () => {
    const state: MockState = {
      existing: { code: "CS101" },
      inserts: [],
      offeringInserts: [],
      updates: [],
    }
    const result = await runCreateCourse(courseForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("duplicate")
    expect(state.inserts).toHaveLength(0)
  })

  it("creates a course with mapped DB enums", async () => {
    const state: MockState = {
      existing: null,
      inserts: [],
      offeringInserts: [],
      updates: [],
    }
    const result = await runCreateCourse(courseForm({ status: "Draft" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.inserts[0]).toMatchObject({
      code: "CS101",
      title: "Programming Fundamentals",
      status: "inactive",
      credits: 3,
    })
  })

  it("creates an offering when semester and instructor are provided", async () => {
    const state: MockState = {
      existing: null,
      inserts: [],
      offeringInserts: [],
      updates: [],
    }
    let syncedOfferingId: string | null = null
    const result = await runCreateCourse(
      courseForm({
        semesterId: "sem-1",
        instructorUserId: "instr-user-1",
      }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () => createMockSessionClient(state) as never,
        syncOfferingEnrollments: async (_supabase, input) => {
          syncedOfferingId = input.offeringId
          return {
            attempted: true,
            skipped: false,
            eligibleCount: 1,
            addedCount: 1,
            alreadyPresentCount: 0,
          }
        },
      },
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.message).toMatch(/Linked 1 existing course enrollment/i)
    }
    expect(syncedOfferingId).toBe("offering-uuid-1")
    expect(state.offeringInserts).toEqual([
      {
        course_id: "course-uuid-1",
        semester_id: "sem-1",
        instructor_id: "instr-user-1",
        status: "active",
      },
    ])
  })

  it("updates course without changing code", async () => {
    const state: MockState = {
      existing: { id: "c1", code: "CS101" },
      inserts: [],
      offeringInserts: [],
      updates: [],
    }
    const result = await runUpdateCourse(
      courseForm({ name: "Updated Title", status: "Archived" }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () => createMockSessionClient(state) as never,
      },
    )
    expect(result.ok).toBe(true)
    expect(state.updates[0].payload).toMatchObject({
      title: "Updated Title",
      status: "archived",
    })
    expect(state.updates[0].payload).not.toHaveProperty("code")
  })

  it("assigns instructor on an existing offering", async () => {
    const state: MockState = {
      existing: { id: "c1", code: "CS101" },
      offerings: [{ id: "off-1", status: "active" }],
      inserts: [],
      offeringInserts: [],
      updates: [],
    }
    const fd = new FormData()
    fd.set("code", "CS101")
    fd.set("instructorUserId", "instr-user-2")
    const result = await runAssignCourseInstructor(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.updates).toEqual([
      {
        table: "course_offerings",
        payload: { instructor_id: "instr-user-2" },
      },
    ])
  })

  it("maps privilege errors clearly", async () => {
    const state: MockState = {
      existing: null,
      inserts: [],
      offeringInserts: [],
      updates: [],
      writeError: { code: "42501", message: "permission denied for table courses" },
    }
    const result = await runCreateCourse(courseForm({ code: "NEW1" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("privilege")
      expect(result.message).toMatch(/write grants/i)
    }
  })

  it("edit form must submit code via readOnly not disabled", () => {
    const src = readFileSync(
      join(ROOT, "components/admin/courses/course-form-modal.tsx"),
      "utf8",
    )
    expect(src).toMatch(/name="code"/)
    expect(src).toMatch(/readOnly=\{isEdit\}/)
    expect(src).not.toMatch(/disabled=\{pending \|\| isEdit\}/)
  })

  it("create form uses dependent Academic Year and Semester dropdowns from options", () => {
    const form = readFileSync(
      join(ROOT, "components/admin/courses/course-form-modal.tsx"),
      "utf8",
    )
    const optionsLoader = readFileSync(
      join(ROOT, "lib/admin/courses.ts"),
      "utf8",
    )
    expect(form).toMatch(/Academic Year/)
    expect(form).toMatch(/aria-label="Academic year for placement"/)
    expect(form).toMatch(/aria-label="Semester for placement"/)
    expect(form).toMatch(/item\.academicYearId === academicYearId/)
    expect(form).toMatch(/setAcademicYearId\(''\)/)
    expect(form).toMatch(/setSemesterId\(''\)/)
    expect(form).toMatch(/No academic years or semesters are configured yet/)
    expect(form).toMatch(/name="semesterId"/)
    expect(optionsLoader).toMatch(/academicYears:/)
    expect(optionsLoader).toMatch(/from\("academic_years"\)/)
    expect(optionsLoader).toMatch(/academicYearId:/)
    // Offering still keys only on semester_id + instructor_id
    expect(optionsLoader).not.toMatch(/academic_year_id:\s*academicYearId/)
  })
})
