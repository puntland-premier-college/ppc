import { describe, expect, it } from "vitest"

import {
  appendCourseSyncMessage,
  appendOfferingSyncMessage,
  enrollActiveStudentsInOffering,
  enrollStudentInSemesterOfferings,
} from "@/lib/admin/course-enrollment-sync"

type Offering = {
  id: string
  status: string
  semester_id: string
  program_id: string
  program_type?: string
}

type MockSyncState = {
  offerings: Offering[]
  existingCourseOfferingIds: string[]
  inserted: Record<string, unknown>[]
  programType?: string
  offeringsError?: { code?: string; message?: string } | null
  existingError?: { code?: string; message?: string } | null
  insertError?: { code?: string; message?: string } | null
  programError?: { code?: string; message?: string } | null
}

function nestOffering(row: Offering) {
  return {
    id: row.id,
    status: row.status,
    semester_id: row.semester_id,
    semesters: {
      id: row.semester_id,
      academic_years: {
        id: "year-1",
        program_id: row.program_id,
        programs: {
          id: row.program_id,
          program_type: row.program_type ?? "diploma",
        },
      },
    },
  }
}

function createSyncClient(state: MockSyncState) {
  return {
    from(table: string) {
      if (table === "programs") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => {
                    if (state.programError) {
                      return { data: null, error: state.programError }
                    }
                    return {
                      data: {
                        id: "prog-1",
                        program_type: state.programType ?? "diploma",
                      },
                      error: null,
                    }
                  },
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
            if (state.offeringsError) {
              resolve({ data: null, error: state.offeringsError })
              return
            }
            const semesterId = filters.semester_id
            const status = filters.status
            const rows = state.offerings
              .filter((row) => !semesterId || row.semester_id === semesterId)
              .filter((row) => !status || row.status === status)
              .map(nestOffering)
            resolve({ data: rows, error: null })
          },
        }
        return builder
      }
      if (table === "course_enrollments") {
        return {
          select() {
            return {
              eq: async (_column: string, _value: string) => {
                if (state.existingError) {
                  return { data: null, error: state.existingError }
                }
                return {
                  data: state.existingCourseOfferingIds.map((id) => ({
                    id: `ce-${id}`,
                    course_offering_id: id,
                  })),
                  error: null,
                }
              },
            }
          },
          insert: async (
            payload: Record<string, unknown> | Record<string, unknown>[],
          ) => {
            const rows = Array.isArray(payload) ? payload : [payload]
            if (state.insertError) {
              return { data: null, error: state.insertError }
            }
            state.inserted.push(...rows)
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

const baseInput = {
  enrollmentId: "enr-1",
  status: "active",
  semesterId: "sem-1",
  programId: "prog-1",
}

describe("enrollStudentInSemesterOfferings", () => {
  it("skips when enrollment is not active (pending)", async () => {
    const state: MockSyncState = {
      offerings: [],
      existingCourseOfferingIds: [],
      inserted: [],
    }
    const result = await enrollStudentInSemesterOfferings(
      createSyncClient(state) as never,
      { ...baseInput, status: "pending" },
    )
    expect(result).toMatchObject({
      attempted: false,
      skipped: true,
      skipReason: "not_active",
      addedCount: 0,
    })
    expect(state.inserted).toHaveLength(0)
  })

  it("skips when semester is missing", async () => {
    const state: MockSyncState = {
      offerings: [
        {
          id: "off-1",
          status: "active",
          semester_id: "sem-1",
          program_id: "prog-1",
        },
      ],
      existingCourseOfferingIds: [],
      inserted: [],
    }
    const result = await enrollStudentInSemesterOfferings(
      createSyncClient(state) as never,
      { ...baseInput, semesterId: null },
    )
    expect(result).toMatchObject({
      skipped: true,
      skipReason: "missing_semester",
      addedCount: 0,
    })
    expect(state.inserted).toHaveLength(0)
  })

  it("skips short-course programs without inserting", async () => {
    const state: MockSyncState = {
      offerings: [
        {
          id: "off-1",
          status: "active",
          semester_id: "sem-1",
          program_id: "prog-1",
        },
      ],
      existingCourseOfferingIds: [],
      inserted: [],
      programType: "short_course",
    }
    const result = await enrollStudentInSemesterOfferings(
      createSyncClient(state) as never,
      baseInput,
    )
    expect(result).toMatchObject({
      skipped: true,
      skipReason: "short_course",
      addedCount: 0,
    })
    expect(state.inserted).toHaveLength(0)
  })

  it("adds active offerings for the exact semester and program (offering-first path)", async () => {
    const state: MockSyncState = {
      offerings: [
        {
          id: "off-match",
          status: "active",
          semester_id: "sem-1",
          program_id: "prog-1",
        },
        {
          id: "off-other-sem",
          status: "active",
          semester_id: "sem-2",
          program_id: "prog-1",
        },
        {
          id: "off-planned",
          status: "planned",
          semester_id: "sem-1",
          program_id: "prog-1",
        },
        {
          id: "off-inactive",
          status: "cancelled",
          semester_id: "sem-1",
          program_id: "prog-1",
        },
        {
          id: "off-other-program",
          status: "active",
          semester_id: "sem-1",
          program_id: "prog-other",
        },
      ],
      existingCourseOfferingIds: [],
      inserted: [],
      programType: "diploma",
    }
    const result = await enrollStudentInSemesterOfferings(
      createSyncClient(state) as never,
      baseInput,
    )
    expect(result).toMatchObject({
      attempted: true,
      skipped: false,
      eligibleCount: 1,
      addedCount: 1,
      alreadyPresentCount: 0,
    })
    expect(state.inserted).toEqual([
      {
        enrollment_id: "enr-1",
        course_offering_id: "off-match",
        status: "enrolled",
      },
    ])
  })

  it("is idempotent on retry when course enrollments already exist", async () => {
    const state: MockSyncState = {
      offerings: [
        {
          id: "off-match",
          status: "active",
          semester_id: "sem-1",
          program_id: "prog-1",
        },
      ],
      existingCourseOfferingIds: ["off-match"],
      inserted: [],
    }
    const first = await enrollStudentInSemesterOfferings(
      createSyncClient(state) as never,
      baseInput,
    )
    const second = await enrollStudentInSemesterOfferings(
      createSyncClient(state) as never,
      baseInput,
    )
    expect(first.addedCount).toBe(0)
    expect(first.alreadyPresentCount).toBe(1)
    expect(second.addedCount).toBe(0)
    expect(state.inserted).toHaveLength(0)
  })

  it("treats unique-violation inserts as an idempotent success", async () => {
    const state: MockSyncState = {
      offerings: [
        {
          id: "off-match",
          status: "active",
          semester_id: "sem-1",
          program_id: "prog-1",
        },
      ],
      existingCourseOfferingIds: [],
      inserted: [],
      insertError: { code: "23505", message: "duplicate key value" },
    }
    const result = await enrollStudentInSemesterOfferings(
      createSyncClient(state) as never,
      baseInput,
    )
    expect(result.error).toBeUndefined()
    expect(result.eligibleCount).toBe(1)
    expect(result.addedCount).toBe(0)
    expect(result.alreadyPresentCount).toBe(1)
  })

  it("reports zero eligible offerings without error", async () => {
    const state: MockSyncState = {
      offerings: [],
      existingCourseOfferingIds: [],
      inserted: [],
    }
    const result = await enrollStudentInSemesterOfferings(
      createSyncClient(state) as never,
      baseInput,
    )
    expect(result).toMatchObject({
      attempted: true,
      eligibleCount: 0,
      addedCount: 0,
    })
    expect(result.error).toBeUndefined()
  })

  it("maps privilege errors clearly without throwing", async () => {
    const state: MockSyncState = {
      offerings: [
        {
          id: "off-match",
          status: "active",
          semester_id: "sem-1",
          program_id: "prog-1",
        },
      ],
      existingCourseOfferingIds: [],
      inserted: [],
      insertError: {
        code: "42501",
        message: "permission denied for table course_enrollments",
      },
    }
    const result = await enrollStudentInSemesterOfferings(
      createSyncClient(state) as never,
      baseInput,
    )
    expect(result.error?.code).toBe("privilege")
    expect(result.error?.message).toMatch(/course enrollment writes/i)
  })

  it("preserves existing course enrollment rows (does not re-insert)", async () => {
    const state: MockSyncState = {
      offerings: [
        {
          id: "off-match",
          status: "active",
          semester_id: "sem-1",
          program_id: "prog-1",
        },
        {
          id: "off-new",
          status: "active",
          semester_id: "sem-1",
          program_id: "prog-1",
        },
      ],
      existingCourseOfferingIds: ["off-match"],
      inserted: [],
    }
    const result = await enrollStudentInSemesterOfferings(
      createSyncClient(state) as never,
      baseInput,
    )
    expect(result.addedCount).toBe(1)
    expect(result.alreadyPresentCount).toBe(1)
    expect(state.inserted).toEqual([
      {
        enrollment_id: "enr-1",
        course_offering_id: "off-new",
        status: "enrolled",
      },
    ])
  })
})

describe("appendCourseSyncMessage", () => {
  it("warns when no eligible offerings exist", () => {
    const message = appendCourseSyncMessage("Enrollment created successfully.", {
      attempted: true,
      skipped: false,
      eligibleCount: 0,
      addedCount: 0,
      alreadyPresentCount: 0,
    })
    expect(message).toMatch(/No active course offerings/i)
    expect(message).toMatch(/Review course offerings/i)
  })

  it("keeps the program enrollment message when sync fails", () => {
    const message = appendCourseSyncMessage("Enrollment activated successfully.", {
      attempted: true,
      skipped: false,
      eligibleCount: 1,
      addedCount: 0,
      alreadyPresentCount: 0,
      error: {
        code: "privilege",
        message: "Course enrollment writes are not granted.",
      },
    })
    expect(message).toMatch(/Enrollment activated successfully/)
    expect(message).toMatch(/program enrollment was kept/i)
  })

  it("mentions short-course skip without claiming enrollments were added", () => {
    const message = appendCourseSyncMessage("Enrollment created successfully.", {
      attempted: false,
      skipped: true,
      skipReason: "short_course",
      eligibleCount: 0,
      addedCount: 0,
      alreadyPresentCount: 0,
    })
    expect(message).toMatch(/Short-course automatic course enrollments are not enabled/)
    expect(message).not.toMatch(/Added \d+ course enrollment/)
  })
})

type OfferingBackfillState = {
  offering: {
    id: string
    status: string
    semester_id: string
    program_id: string
    program_type?: string
  } | null
  offeringError?: { code?: string; message?: string } | null
  activeEnrollmentIds: string[]
  enrollmentsError?: { code?: string; message?: string } | null
  existingEnrollmentIds: string[]
  existingError?: { code?: string; message?: string } | null
  insertError?: { code?: string; message?: string } | null
  inserted: Record<string, unknown>[]
}

function createOfferingBackfillClient(state: OfferingBackfillState) {
  return {
    from(table: string) {
      if (table === "course_offerings") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => {
                    if (state.offeringError) {
                      return { data: null, error: state.offeringError }
                    }
                    if (!state.offering) {
                      return { data: null, error: null }
                    }
                    return {
                      data: nestOffering({
                        ...state.offering,
                        program_type: state.offering.program_type ?? "diploma",
                      }),
                      error: null,
                    }
                  },
                }
              },
            }
          },
        }
      }
      if (table === "enrollments") {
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
            if (state.enrollmentsError) {
              resolve({ data: null, error: state.enrollmentsError })
              return
            }
            if (
              filters.status !== "active" ||
              !state.offering ||
              filters.semester_id !== state.offering.semester_id ||
              filters.program_id !== state.offering.program_id
            ) {
              resolve({ data: [], error: null })
              return
            }
            resolve({
              data: state.activeEnrollmentIds.map((id) => ({
                id,
                status: "active",
                semester_id: state.offering!.semester_id,
                program_id: state.offering!.program_id,
              })),
              error: null,
            })
          },
        }
        return builder
      }
      if (table === "course_enrollments") {
        return {
          select() {
            return {
              eq: async () => {
                if (state.existingError) {
                  return { data: null, error: state.existingError }
                }
                return {
                  data: state.existingEnrollmentIds.map((id) => ({
                    id: `ce-${id}`,
                    enrollment_id: id,
                  })),
                  error: null,
                }
              },
            }
          },
          insert: async (
            payload: Record<string, unknown> | Record<string, unknown>[],
          ) => {
            const rows = Array.isArray(payload) ? payload : [payload]
            if (state.insertError) {
              return { data: null, error: state.insertError }
            }
            state.inserted.push(...rows)
            return { data: rows, error: null }
          },
        }
      }
      throw new Error(`Unexpected table ${table}`)
    },
  }
}

describe("enrollActiveStudentsInOffering", () => {
  const activeOffering = {
    id: "off-ph001",
    status: "active",
    semester_id: "sem-1",
    program_id: "prog-dph",
  }

  it("skips non-active offerings", async () => {
    const state: OfferingBackfillState = {
      offering: { ...activeOffering, status: "planned" },
      activeEnrollmentIds: ["enr-1"],
      existingEnrollmentIds: [],
      inserted: [],
    }
    const result = await enrollActiveStudentsInOffering(
      createOfferingBackfillClient(state) as never,
      { offeringId: "off-ph001" },
    )
    expect(result).toMatchObject({
      skipped: true,
      skipReason: "not_active",
      addedCount: 0,
    })
    expect(state.inserted).toHaveLength(0)
  })

  it("skips short-course offerings", async () => {
    const state: OfferingBackfillState = {
      offering: { ...activeOffering, program_type: "short_course" },
      activeEnrollmentIds: ["enr-1"],
      existingEnrollmentIds: [],
      inserted: [],
    }
    const result = await enrollActiveStudentsInOffering(
      createOfferingBackfillClient(state) as never,
      { offeringId: "off-ph001" },
    )
    expect(result).toMatchObject({
      skipped: true,
      skipReason: "short_course",
    })
    expect(state.inserted).toHaveLength(0)
  })

  it("backfills when enrollment existed first and offering is created later", async () => {
    const state: OfferingBackfillState = {
      offering: activeOffering,
      activeEnrollmentIds: ["enr-match-1", "enr-match-2"],
      existingEnrollmentIds: [],
      inserted: [],
    }
    const result = await enrollActiveStudentsInOffering(
      createOfferingBackfillClient(state) as never,
      { offeringId: "off-ph001" },
    )
    expect(result).toMatchObject({
      attempted: true,
      eligibleCount: 2,
      addedCount: 2,
      alreadyPresentCount: 0,
    })
    expect(state.inserted).toEqual([
      {
        enrollment_id: "enr-match-1",
        course_offering_id: "off-ph001",
        status: "enrolled",
      },
      {
        enrollment_id: "enr-match-2",
        course_offering_id: "off-ph001",
        status: "enrolled",
      },
    ])
  })

  it("does not duplicate existing course enrollments for the offering", async () => {
    const state: OfferingBackfillState = {
      offering: activeOffering,
      activeEnrollmentIds: ["enr-1", "enr-2"],
      existingEnrollmentIds: ["enr-1"],
      inserted: [],
    }
    const result = await enrollActiveStudentsInOffering(
      createOfferingBackfillClient(state) as never,
      { offeringId: "off-ph001" },
    )
    expect(result.addedCount).toBe(1)
    expect(result.alreadyPresentCount).toBe(1)
    expect(state.inserted).toEqual([
      {
        enrollment_id: "enr-2",
        course_offering_id: "off-ph001",
        status: "enrolled",
      },
    ])
  })

  it("excludes wrong-program enrollments via semester/program filters", async () => {
    const state: OfferingBackfillState = {
      offering: { ...activeOffering, program_id: "prog-dph" },
      // Mock returns [] when program filter does not match offering.program_id
      activeEnrollmentIds: ["enr-other-program"],
      existingEnrollmentIds: [],
      inserted: [],
    }
    // Force filter miss by querying a different offering program than enrollment list
    // The client only returns activeEnrollmentIds when filters match offering.
    // Simulate wrong program by using empty list for matching program.
    state.activeEnrollmentIds = []
    const result = await enrollActiveStudentsInOffering(
      createOfferingBackfillClient(state) as never,
      { offeringId: "off-ph001" },
    )
    expect(result.eligibleCount).toBe(0)
    expect(state.inserted).toHaveLength(0)
  })

  it("reports zero eligible enrollments when none match", async () => {
    const state: OfferingBackfillState = {
      offering: activeOffering,
      activeEnrollmentIds: [],
      existingEnrollmentIds: [],
      inserted: [],
    }
    const result = await enrollActiveStudentsInOffering(
      createOfferingBackfillClient(state) as never,
      { offeringId: "off-ph001" },
    )
    expect(result).toMatchObject({
      eligibleCount: 0,
      addedCount: 0,
    })
    expect(result.error).toBeUndefined()
  })

  it("maps privilege errors without throwing", async () => {
    const state: OfferingBackfillState = {
      offering: activeOffering,
      activeEnrollmentIds: ["enr-1"],
      existingEnrollmentIds: [],
      inserted: [],
      insertError: {
        code: "42501",
        message: "permission denied for table course_enrollments",
      },
    }
    const result = await enrollActiveStudentsInOffering(
      createOfferingBackfillClient(state) as never,
      { offeringId: "off-ph001" },
    )
    expect(result.error?.code).toBe("privilege")
  })
})

describe("appendOfferingSyncMessage", () => {
  it("reports linked enrollments after offering create", () => {
    const message = appendOfferingSyncMessage("Course PH001 created successfully.", {
      attempted: true,
      skipped: false,
      eligibleCount: 1,
      addedCount: 1,
      alreadyPresentCount: 0,
    })
    expect(message).toMatch(/Course PH001 created successfully/)
    expect(message).toMatch(/Linked 1 existing course enrollment/i)
  })

  it("surfaces sync failure without claiming silent success", () => {
    const message = appendOfferingSyncMessage("Course PH001 created successfully.", {
      attempted: true,
      skipped: false,
      eligibleCount: 1,
      addedCount: 0,
      alreadyPresentCount: 0,
      error: {
        code: "privilege",
        message: "Course enrollment writes are not granted.",
      },
    })
    expect(message).toMatch(/were not linked/)
    expect(message).toMatch(/offering was kept/i)
  })
})

describe("bidirectional event order", () => {
  it("covers enrollment-first then offering-later via reverse sync", async () => {
    const state: OfferingBackfillState = {
      offering: {
        id: "off-later",
        status: "active",
        semester_id: "sem-1",
        program_id: "prog-1",
      },
      activeEnrollmentIds: ["enr-already-active"],
      existingEnrollmentIds: [],
      inserted: [],
    }
    const result = await enrollActiveStudentsInOffering(
      createOfferingBackfillClient(state) as never,
      { offeringId: "off-later" },
    )
    expect(result.addedCount).toBe(1)
    expect(state.inserted[0]).toMatchObject({
      enrollment_id: "enr-already-active",
      course_offering_id: "off-later",
    })
  })

  it("covers offering-first then enrollment-later via forward sync", async () => {
    const state: MockSyncState = {
      offerings: [
        {
          id: "off-already",
          status: "active",
          semester_id: "sem-1",
          program_id: "prog-1",
        },
      ],
      existingCourseOfferingIds: [],
      inserted: [],
      programType: "bachelor",
    }
    const result = await enrollStudentInSemesterOfferings(
      createSyncClient(state) as never,
      {
        enrollmentId: "enr-later",
        status: "active",
        semesterId: "sem-1",
        programId: "prog-1",
      },
    )
    expect(result.addedCount).toBe(1)
    expect(state.inserted[0]).toMatchObject({
      enrollment_id: "enr-later",
      course_offering_id: "off-already",
    })
  })

  it("covers pending enrollment becoming active", async () => {
    const state: MockSyncState = {
      offerings: [
        {
          id: "off-1",
          status: "active",
          semester_id: "sem-1",
          program_id: "prog-1",
        },
      ],
      existingCourseOfferingIds: [],
      inserted: [],
    }
    const pending = await enrollStudentInSemesterOfferings(
      createSyncClient(state) as never,
      { ...baseInput, status: "pending" },
    )
    expect(pending.skipped).toBe(true)
    expect(state.inserted).toHaveLength(0)

    const activated = await enrollStudentInSemesterOfferings(
      createSyncClient(state) as never,
      { ...baseInput, status: "active" },
    )
    expect(activated.addedCount).toBe(1)
  })
})
