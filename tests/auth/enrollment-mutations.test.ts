import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { PortalSession } from "@/lib/auth/access"
import {
  runCreateEnrollment,
  runSetEnrollmentStatus,
  runUpdateEnrollment,
} from "@/lib/admin/enrollment-mutations"
import {
  mapEnrollmentStatus,
  toDbEnrollmentStatus,
} from "@/lib/admin/enrollments"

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

type Offering = {
  id: string
  status: string
  semester_id: string
  program_id: string
}

type MockState = {
  program?: { id: string; program_type: string } | null
  existing?: {
    id: string
    student_id: string
    status: string
    program_id?: string
    academic_year_id?: string | null
    semester_id?: string | null
    enrollment_date?: string
  } | null
  lookupError?: { code?: string; message?: string } | null
  writeError?: { code?: string; message?: string } | null
  updateCount?: number
  inserts: Record<string, unknown>[]
  updates: { payload: Record<string, unknown> }[]
  offerings?: Offering[]
  existingCourseOfferingIds?: string[]
  courseEnrollmentInserts: Record<string, unknown>[]
  courseEnrollmentInsertError?: { code?: string; message?: string } | null
}

function createMockSessionClient(state: MockState) {
  return {
    from(table: string) {
      if (table === "admission_records") {
        // Default: no registered admission linked to the enrollment.
        const terminal = {
          maybeSingle: async () => ({ data: null, error: null }),
        }
        const chain = {
          eq() {
            return chain
          },
          limit() {
            return terminal
          },
          maybeSingle: terminal.maybeSingle,
        }
        return {
          select() {
            return chain
          },
        }
      }
      if (table === "programs") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: state.program ?? null,
                    error: null,
                  }),
                }
              },
            }
          },
        }
      }
      if (table === "enrollments") {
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
                    return { data: { id: "enr-uuid-1" }, error: null }
                  },
                }
              },
            }
          },
          update(payload: Record<string, unknown>, _opts?: { count?: string }) {
            return {
              eq: async () => {
                state.updates.push({ payload })
                if (state.writeError) {
                  return { data: null, error: state.writeError, count: 0 }
                }
                if (state.existing && typeof payload.status === "string") {
                  state.existing = { ...state.existing, status: payload.status }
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
        const filters: Record<string, string> = {}
        const builder = {
          select() {
            return builder
          },
          eq(column: string, value: string) {
            filters[column] = value
            return builder
          },
          then(resolve: (value: unknown) => void) {
            const rows = (state.offerings ?? [])
              .filter(
                (row) =>
                  !filters.semester_id || row.semester_id === filters.semester_id,
              )
              .filter((row) => !filters.status || row.status === filters.status)
              .map((row) => ({
                id: row.id,
                status: row.status,
                semester_id: row.semester_id,
                program_id: row.program_id,
                programs: {
                  id: row.program_id,
                  program_type: state.program?.program_type ?? "diploma",
                },
                semesters: {
                  id: row.semester_id,
                  academic_years: {
                    id: "year-1",
                  },
                },
              }))
            resolve({ data: rows, error: null })
          },
        }
        return builder
      }
      if (table === "course_enrollments") {
        return {
          select() {
            return {
              eq: async () => ({
                data: (state.existingCourseOfferingIds ?? []).map((id) => ({
                  id: `ce-${id}`,
                  course_offering_id: id,
                })),
                error: null,
              }),
            }
          },
          insert: async (
            payload: Record<string, unknown> | Record<string, unknown>[],
          ) => {
            if (state.courseEnrollmentInsertError) {
              return { data: null, error: state.courseEnrollmentInsertError }
            }
            const rows = Array.isArray(payload) ? payload : [payload]
            state.courseEnrollmentInserts.push(...rows)
            state.existingCourseOfferingIds = state.existingCourseOfferingIds ?? []
            for (const row of rows) {
              const offeringId = String(row.course_offering_id ?? "")
              if (
                offeringId &&
                !state.existingCourseOfferingIds.includes(offeringId)
              ) {
                state.existingCourseOfferingIds.push(offeringId)
              }
            }
            return { data: rows, error: null }
          },
        }
      }
      throw new Error(`Unexpected table ${table}`)
    },
  }
}

function enrollmentForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData()
  const values = {
    studentUserId: "student-user-1",
    programId: "program-uuid-1",
    academicYearId: "year-uuid-1",
    semesterId: "sem-uuid-1",
    status: "Pending",
    enrollmentDate: "2026-10-16",
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) {
    fd.set(key, value)
  }
  return fd
}

const matchingOfferings: Offering[] = [
  {
    id: "off-active-sem1",
    status: "active",
    semester_id: "sem-uuid-1",
    program_id: "program-uuid-1",
  },
  {
    id: "off-other-sem",
    status: "active",
    semester_id: "sem-uuid-2",
    program_id: "program-uuid-1",
  },
  {
    id: "off-planned-sem1",
    status: "planned",
    semester_id: "sem-uuid-1",
    program_id: "program-uuid-1",
  },
  {
    id: "off-cancelled-sem1",
    status: "cancelled",
    semester_id: "sem-uuid-1",
    program_id: "program-uuid-1",
  },
]

describe("enrollment status mapping", () => {
  it("maps DB cancelled to UI Rejected", () => {
    expect(mapEnrollmentStatus("cancelled")).toBe("Rejected")
    expect(toDbEnrollmentStatus("Rejected")).toBe("cancelled")
  })

  it("maps pending/active/completed round-trip", () => {
    expect(mapEnrollmentStatus("pending")).toBe("Pending")
    expect(mapEnrollmentStatus("active")).toBe("Active")
    expect(mapEnrollmentStatus("completed")).toBe("Completed")
    expect(toDbEnrollmentStatus("Pending")).toBe("pending")
    expect(toDbEnrollmentStatus("Active")).toBe("active")
    expect(toDbEnrollmentStatus("Completed")).toBe("completed")
  })
})

describe("enrollment mutations", () => {
  it("rejects non-admin callers", async () => {
    const result = await runCreateEnrollment(enrollmentForm(), {
      loadSession: async () => session(["student"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })

  it("requires an existing student", async () => {
    const result = await runCreateEnrollment(enrollmentForm({ studentUserId: "" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () =>
        createMockSessionClient({
          program: { id: "program-uuid-1", program_type: "bachelor" },
          inserts: [],
          updates: [],
          courseEnrollmentInserts: [],
        }) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })

  it("requires academic year for bachelor programs", async () => {
    const result = await runCreateEnrollment(
      enrollmentForm({ academicYearId: "", semesterId: "" }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () =>
          createMockSessionClient({
            program: { id: "program-uuid-1", program_type: "bachelor" },
            inserts: [],
            updates: [],
            courseEnrollmentInserts: [],
          }) as never,
      },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })

  it("creates short course enrollments without year/semester", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1", program_type: "short_course" },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      offerings: matchingOfferings,
    }
    const result = await runCreateEnrollment(
      enrollmentForm({
        academicYearId: "",
        semesterId: "",
        status: "Active",
      }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () => createMockSessionClient(state) as never,
      },
    )
    expect(result.ok).toBe(true)
    expect(state.inserts[0]).toMatchObject({
      student_id: "student-user-1",
      program_id: "program-uuid-1",
      academic_year_id: null,
      semester_id: null,
      status: "active",
      enrollment_date: "2026-10-16",
    })
    expect(state.courseEnrollmentInserts).toHaveLength(0)
    if (result.ok) {
      expect(result.courseSync).toMatchObject({
        skipped: true,
        skipReason: "short_course",
        addedCount: 0,
      })
      expect(result.message).toMatch(
        /Short-course automatic course enrollments are not enabled/i,
      )
    }
  })

  it("creates bachelor enrollment with year and semester", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1", program_type: "bachelor" },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      offerings: matchingOfferings,
    }
    const result = await runCreateEnrollment(enrollmentForm({ status: "Active" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.inserts[0]).toMatchObject({
      status: "active",
      academic_year_id: "year-uuid-1",
      semester_id: "sem-uuid-1",
    })
  })

  it("maps duplicate constraint errors", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1", program_type: "bachelor" },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      writeError: { code: "23505", message: "duplicate key value" },
    }
    const result = await runCreateEnrollment(enrollmentForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("duplicate")
      expect(result.message).toMatch(/already has a pending or active/i)
    }
  })

  it("maps privilege errors clearly", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1", program_type: "bachelor" },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      writeError: {
        code: "42501",
        message: "permission denied for table enrollments",
      },
    }
    const result = await runCreateEnrollment(enrollmentForm(), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe("privilege")
      expect(result.message).toMatch(/write grants/i)
    }
  })

  it("updates enrollment without changing student", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1", program_type: "bachelor" },
      existing: {
        id: "enr-1",
        student_id: "student-user-1",
        status: "pending",
        program_id: "program-uuid-1",
        semester_id: "sem-uuid-1",
      },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      offerings: matchingOfferings,
    }
    const fd = enrollmentForm({
      id: "enr-1",
      status: "Active",
      studentUserId: "should-be-ignored-if-missing",
    })
    const result = await runUpdateEnrollment(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.updates[0].payload).toMatchObject({
      status: "active",
      program_id: "program-uuid-1",
    })
    expect(state.updates[0].payload).not.toHaveProperty("student_id")
  })

  it("admits pending applications via status action", async () => {
    const state: MockState = {
      existing: {
        id: "enr-1",
        student_id: "student-user-1",
        status: "pending",
        program_id: "program-uuid-1",
        semester_id: "sem-uuid-1",
        enrollment_date: "2026-10-16",
      },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      offerings: matchingOfferings,
    }
    const fd = new FormData()
    fd.set("id", "enr-1")
    fd.set("status", "Active")
    const result = await runSetEnrollmentStatus(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.updates[0].payload).toMatchObject({ status: "active" })
  })

  it("rejects applications as cancelled", async () => {
    const state: MockState = {
      existing: {
        id: "enr-1",
        student_id: "student-user-1",
        status: "pending",
        program_id: "program-uuid-1",
        semester_id: "sem-uuid-1",
      },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      offerings: matchingOfferings,
    }
    const fd = new FormData()
    fd.set("id", "enr-1")
    fd.set("status", "Rejected")
    const result = await runSetEnrollmentStatus(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.updates[0].payload).toMatchObject({ status: "cancelled" })
    expect(state.courseEnrollmentInserts).toHaveLength(0)
  })

  it("UI form loads dependent year/semester options and existing students", () => {
    const form = readFileSync(
      join(ROOT, "components/admin/enrollments/enrollment-form-modal.tsx"),
      "utf8",
    )
    const loader = readFileSync(join(ROOT, "lib/admin/enrollments.ts"), "utf8")
    expect(form).toMatch(/Select Existing Student/)
    expect(form).toMatch(/item\.programId === programId/)
    expect(form).toMatch(/item\.academicYearId === academicYearId/)
    expect(form).toMatch(/Short Courses use modules/)
    expect(loader).toMatch(/from\("student_profiles"\)/)
    expect(loader).toMatch(/from\("academic_years"\)/)
    expect(loader).toMatch(/from\("semesters"\)/)
  })

  it("list page is database-driven and not mock data", () => {
    const list = readFileSync(
      join(ROOT, "components/admin/enrollments/enrollments-list.tsx"),
      "utf8",
    )
    const page = readFileSync(
      join(ROOT, "app/admin/enrollments/page.tsx"),
      "utf8",
    )
    expect(list).not.toMatch(/from '@\/data\/enrollments'/)
    expect(list).toMatch(/Admit/)
    expect(list).toMatch(/Reject/)
    expect(page).toMatch(/listAdminEnrollments/)
    expect(page).toMatch(/AdminManagedListSkeleton kind="enrollments"/)
  })
})

describe("automatic course enrollment", () => {
  it("creates course enrollments for the correct semester when creating an active enrollment", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1", program_type: "diploma" },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      offerings: matchingOfferings,
    }
    const result = await runCreateEnrollment(enrollmentForm({ status: "Active" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.courseEnrollmentInserts).toEqual([
      {
        enrollment_id: "enr-uuid-1",
        course_offering_id: "off-active-sem1",
        status: "enrolled",
      },
    ])
    if (result.ok) {
      expect(result.courseSync?.addedCount).toBe(1)
      expect(result.message).toMatch(/Added 1 course enrollment/i)
    }
  })

  it("does not create course enrollments for pending enrollments", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1", program_type: "bachelor" },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      offerings: matchingOfferings,
    }
    const result = await runCreateEnrollment(enrollmentForm({ status: "Pending" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.courseEnrollmentInserts).toHaveLength(0)
    if (result.ok) {
      expect(result.courseSync).toBeUndefined()
      expect(result.message).toBe("Enrollment created successfully.")
    }
  })

  it("creates course enrollments once when pending becomes active", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1", program_type: "bachelor" },
      existing: {
        id: "enr-1",
        student_id: "student-user-1",
        status: "pending",
        program_id: "program-uuid-1",
        semester_id: "sem-uuid-1",
      },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      offerings: matchingOfferings,
    }
    const fd = new FormData()
    fd.set("id", "enr-1")
    fd.set("status", "Active")
    const first = await runSetEnrollmentStatus(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    const second = await runSetEnrollmentStatus(fd, {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(first.ok).toBe(true)
    expect(second.ok).toBe(true)
    expect(state.courseEnrollmentInserts).toHaveLength(1)
    if (second.ok) {
      expect(second.courseSync?.addedCount).toBe(0)
      expect(second.courseSync?.alreadyPresentCount).toBe(1)
    }
  })

  it("excludes other-semester and inactive offerings", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1", program_type: "bachelor" },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      offerings: matchingOfferings,
    }
    await runCreateEnrollment(enrollmentForm({ status: "Active" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    const offeringIds = state.courseEnrollmentInserts.map(
      (row) => row.course_offering_id,
    )
    expect(offeringIds).toEqual(["off-active-sem1"])
    expect(offeringIds).not.toContain("off-other-sem")
    expect(offeringIds).not.toContain("off-planned-sem1")
    expect(offeringIds).not.toContain("off-cancelled-sem1")
  })

  it("warns clearly when no eligible offerings exist", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1", program_type: "bachelor" },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      offerings: [],
    }
    const result = await runCreateEnrollment(enrollmentForm({ status: "Active" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.inserts).toHaveLength(1)
    expect(state.courseEnrollmentInserts).toHaveLength(0)
    if (result.ok) {
      expect(result.courseSync?.eligibleCount).toBe(0)
      expect(result.message).toMatch(/No active course offerings/i)
    }
  })

  it("does not auto-enroll when semester is missing on active bachelor update path", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1", program_type: "bachelor" },
      existing: {
        id: "enr-1",
        student_id: "student-user-1",
        status: "pending",
        program_id: "program-uuid-1",
        semester_id: null,
      },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      offerings: matchingOfferings,
    }
    const result = await runUpdateEnrollment(
      enrollmentForm({
        id: "enr-1",
        status: "Active",
        semesterId: "",
      }),
      {
        loadSession: async () => session(["admin"]),
        createSessionClient: async () => createMockSessionClient(state) as never,
      },
    )
    expect(result.ok).toBe(true)
    expect(state.courseEnrollmentInserts).toHaveLength(0)
    if (result.ok) {
      expect(result.courseSync).toMatchObject({
        skipped: true,
        skipReason: "missing_semester",
        addedCount: 0,
      })
    }
  })

  it("keeps program enrollment when course enrollment insert fails", async () => {
    const state: MockState = {
      program: { id: "program-uuid-1", program_type: "bachelor" },
      inserts: [],
      updates: [],
      courseEnrollmentInserts: [],
      offerings: matchingOfferings,
      courseEnrollmentInsertError: {
        code: "42501",
        message: "permission denied for table course_enrollments",
      },
    }
    const result = await runCreateEnrollment(enrollmentForm({ status: "Active" }), {
      loadSession: async () => session(["admin"]),
      createSessionClient: async () => createMockSessionClient(state) as never,
    })
    expect(result.ok).toBe(true)
    expect(state.inserts).toHaveLength(1)
    if (result.ok) {
      expect(result.courseSync?.error?.code).toBe("privilege")
      expect(result.message).toMatch(/program enrollment was kept/i)
    }
  })

  it("rejects non-admin callers for status activation with course sync", async () => {
    const fd = new FormData()
    fd.set("id", "enr-1")
    fd.set("status", "Active")
    const result = await runSetEnrollmentStatus(fd, {
      loadSession: async () => session(["student"]),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
  })
})
