import { beforeEach, describe, expect, it, vi } from "vitest"

import type { InstructorRosterStudent } from "@/types"

const listInstructorCourses = vi.hoisted(() => vi.fn())
const createClient = vi.hoisted(() => vi.fn())

vi.mock("@/lib/instructor/courses", () => ({
  listInstructorCourses,
}))

vi.mock("@/lib/supabase/server", () => ({
  createClient,
}))

import {
  buildRosterStats,
  dedupeRosterByStudent,
  loadInstructorStudents,
  mapRosterRow,
  userFacingRosterErrorMessage,
} from "@/lib/instructor/students"

function rosterStudent(
  overrides: Partial<InstructorRosterStudent> & Pick<InstructorRosterStudent, "id">,
): InstructorRosterStudent {
  return {
    userId: "user-1",
    name: "Amina Hassan",
    courseCode: "CS101",
    courseName: "Intro to Computing",
    programId: "BCS",
    programName: "Bachelor of Computer Science",
    progress: null,
    assignments: "—",
    activity: "—",
    status: "Active",
    courseEnrollmentId: "ce-1",
    offeringId: "off-1",
    ...overrides,
  }
}

function enrollmentRow(overrides: {
  studentNumber: string
  courseCode: string
  courseTitle?: string
  fullName?: string
  courseEnrollmentId?: string
  offeringId?: string
  status?: string
  programCode?: string
  programName?: string
}) {
  return {
    id: overrides.courseEnrollmentId ?? `ce-${overrides.studentNumber}-${overrides.courseCode}`,
    status: overrides.status ?? "enrolled",
    enrolled_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    course_offering_id: overrides.offeringId ?? "off-1",
    course_offerings: {
      id: overrides.offeringId ?? "off-1",
      instructor_id: "ins-1",
      status: "active",
      courses: {
        id: "course-1",
        code: overrides.courseCode,
        title: overrides.courseTitle ?? overrides.courseCode,
      },
    },
    enrollments: {
      id: "enr-1",
      student_id: "stu-user-1",
      status: "active",
      programs: {
        id: "prog-1",
        code: overrides.programCode ?? "BCS",
        name: overrides.programName ?? "Bachelor of Computer Science",
      },
      student_profiles: {
        user_id: "stu-user-1",
        student_number: overrides.studentNumber,
        status: "active",
        profiles: {
          id: "stu-user-1",
          full_name: overrides.fullName ?? "Amina Hassan",
        },
      },
    },
  }
}

function mockSelectChain(result: { data: unknown; error: unknown }) {
  const chain = {
    select: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue(result),
  }
  createClient.mockResolvedValue({ from: vi.fn(() => chain) })
  return chain
}

describe("instructor roster helpers", () => {
  it("maps a course enrollment embed into a roster row", () => {
    const mapped = mapRosterRow(
      enrollmentRow({
        studentNumber: "PPC-2026-001",
        courseCode: "CS101",
        courseTitle: "Intro to Computing",
      }),
    )
    expect(mapped).toMatchObject({
      id: "PPC-2026-001",
      name: "Amina Hassan",
      courseCode: "CS101",
      courseName: "Intro to Computing",
      programId: "BCS",
      status: "Active",
    })
  })

  it("dedupes multiple offerings for the same student number", () => {
    const rows = [
      rosterStudent({
        id: "PPC-2026-001",
        courseCode: "CS101",
        courseEnrollmentId: "ce-a",
      }),
      rosterStudent({
        id: "PPC-2026-001",
        courseCode: "CS201",
        courseEnrollmentId: "ce-b",
        courseName: "Data Structures",
      }),
      rosterStudent({ id: "PPC-2026-002", name: "Omar Ali", courseEnrollmentId: "ce-c" }),
    ]
    expect(dedupeRosterByStudent(rows).map((r) => r.id)).toEqual([
      "PPC-2026-001",
      "PPC-2026-002",
    ])
    expect(dedupeRosterByStudent(rows)[0]?.courseCode).toBe("CS101")
  })

  it("builds unique-student stats", () => {
    const stats = buildRosterStats([
      rosterStudent({ id: "PPC-2026-001", status: "Active", progress: 40 }),
      rosterStudent({ id: "PPC-2026-001", status: "Active", progress: 80, courseCode: "CS201" }),
      rosterStudent({ id: "PPC-2026-002", status: "Inactive", progress: null }),
    ])
    expect(stats).toEqual({
      totalStudents: 2,
      activeStudents: 1,
      averageProgress: 60,
      atRiskStudents: 1,
    })
  })

  it("distinguishes RLS recursion errors from the generic roster failure message", () => {
    expect(userFacingRosterErrorMessage({ code: "42P17", message: "infinite recursion detected" })).toMatch(
      /policy configuration/i,
    )
    expect(userFacingRosterErrorMessage({ code: "PGRST301", message: "JWT expired" })).toMatch(
      /signed in as an instructor/i,
    )
  })
})

describe("loadInstructorStudents", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns enrolled students when the instructor has offerings and enrollments", async () => {
    listInstructorCourses.mockResolvedValue({
      ok: true,
      courses: [{ code: "CS101", offeringId: "off-1" }],
    })
    mockSelectChain({
      data: [
        enrollmentRow({
          studentNumber: "PPC-2026-001",
          courseCode: "CS101",
          courseTitle: "Intro to Computing",
        }),
      ],
      error: null,
    })

    const result = await loadInstructorStudents()
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.emptyReason).toBeUndefined()
    expect(result.students).toHaveLength(1)
    expect(result.students[0]?.id).toBe("PPC-2026-001")
    expect(result.stats.totalStudents).toBe(1)
  })

  it("returns no_offerings when the instructor has no assigned offerings", async () => {
    listInstructorCourses.mockResolvedValue({ ok: true, courses: [] })

    const result = await loadInstructorStudents()
    expect(result).toEqual({
      ok: true,
      students: [],
      stats: {
        totalStudents: 0,
        activeStudents: 0,
        averageProgress: null,
        atRiskStudents: 0,
      },
      emptyReason: "no_offerings",
    })
    expect(createClient).not.toHaveBeenCalled()
  })

  it("returns no_enrollments when offerings exist but no students are enrolled", async () => {
    listInstructorCourses.mockResolvedValue({
      ok: true,
      courses: [{ code: "CS101", offeringId: "off-1" }],
    })
    mockSelectChain({ data: [], error: null })

    const result = await loadInstructorStudents()
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.emptyReason).toBe("no_enrollments")
    expect(result.students).toEqual([])
  })

  it("does not duplicate roster rows when a student is in multiple offerings", async () => {
    listInstructorCourses.mockResolvedValue({
      ok: true,
      courses: [
        { code: "CS101", offeringId: "off-1" },
        { code: "CS201", offeringId: "off-2" },
      ],
    })
    mockSelectChain({
      data: [
        enrollmentRow({
          studentNumber: "PPC-2026-001",
          courseCode: "CS201",
          courseTitle: "Data Structures",
          offeringId: "off-2",
          courseEnrollmentId: "ce-2",
        }),
        enrollmentRow({
          studentNumber: "PPC-2026-001",
          courseCode: "CS101",
          courseTitle: "Intro to Computing",
          offeringId: "off-1",
          courseEnrollmentId: "ce-1",
        }),
      ],
      error: null,
    })

    const result = await loadInstructorStudents()
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.students).toHaveLength(1)
    expect(result.stats.totalStudents).toBe(1)
  })

  it("surfaces course-loader auth/authorization failures instead of an empty roster", async () => {
    listInstructorCourses.mockResolvedValue({
      ok: false,
      message:
        "Your courses could not be loaded. Confirm you are signed in as an instructor with assigned offerings.",
    })

    const result = await loadInstructorStudents()
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.message).toMatch(/signed in as an instructor/i)
    expect(createClient).not.toHaveBeenCalled()
  })

  it("treats database/query errors as failures, not empty results", async () => {
    listInstructorCourses.mockResolvedValue({
      ok: true,
      courses: [{ code: "CS101", offeringId: "off-1" }],
    })
    mockSelectChain({
      data: null,
      error: { code: "42P17", message: "infinite recursion detected in policy for relation \"course_enrollments\"" },
    })

    const result = await loadInstructorStudents()
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.message).toMatch(/policy configuration/i)
  })
})
