/**
 * Server-only instructor roster reads (session client + RLS).
 * Students enrolled in offerings where the signed-in user is the instructor.
 * Never import from Client Components. Never fall back to mock data.
 */

import { cache } from "react"

import { listInstructorCourses } from "@/lib/instructor/courses"
import { createClient } from "@/lib/supabase/server"
import type {
  InstructorRosterEmptyReason,
  InstructorRosterStats,
  InstructorRosterStudent,
} from "@/types"

export type { InstructorRosterEmptyReason }

export type InstructorStudentsLoadResult =
  | {
      ok: true
      students: InstructorRosterStudent[]
      stats: InstructorRosterStats
      emptyReason?: InstructorRosterEmptyReason
    }
  | { ok: false; message: string }

export type InstructorStudentLoadResult =
  | { ok: true; student: InstructorRosterStudent; courses: InstructorRosterStudent[] }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function mapEnrollmentStatus(db: string): InstructorRosterStudent["status"] {
  return db === "enrolled" || db === "completed" ? "Active" : "Inactive"
}

/** Safe server log — never includes tokens, SQL, or row payloads. */
export function logInstructorRosterFailure(context: string, error: unknown) {
  const err = error as {
    code?: string
    message?: string
    details?: string
    hint?: string
  } | null
  console.error("[instructor/students]", context, {
    code: err?.code ?? null,
    message: err?.message ?? (error instanceof Error ? error.message : "unknown"),
    details: err?.details ?? null,
    hint: err?.hint ?? null,
  })
}

export function userFacingRosterErrorMessage(error: unknown): string {
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code?: string }).code ?? "")
      : ""
  // 42P17 = infinite recursion in RLS policies
  if (code === "42P17" || /infinite recursion/i.test(String(
    error && typeof error === "object" && "message" in error
      ? (error as { message?: string }).message
      : "",
  ))) {
    return "Your student roster could not be loaded because of a database policy configuration issue. Please contact support."
  }
  return "Your student roster could not be loaded. Confirm you are signed in as an instructor with assigned course offerings."
}

const ROSTER_SELECT = `
  id,
  status,
  enrolled_at,
  updated_at,
  course_offering_id,
  course_offerings!inner (
    id,
    instructor_id,
    status,
    courses!inner (
      id,
      code,
      title
    )
  ),
  enrollments!inner (
    id,
    student_id,
    status,
    programs (
      id,
      code,
      name
    ),
    student_profiles!inner (
      user_id,
      student_number,
      status,
      profiles!inner (
        id,
        full_name
      )
    )
  )
`

export function mapRosterRow(
  row: Record<string, unknown>,
): InstructorRosterStudent | null {
  const offering = asRecord(firstObj(row.course_offerings))
  const course = asRecord(firstObj(offering?.courses))
  const enrollment = asRecord(firstObj(row.enrollments))
  const program = asRecord(firstObj(enrollment?.programs))
  const studentProfile = asRecord(firstObj(enrollment?.student_profiles))
  const profile = asRecord(firstObj(studentProfile?.profiles))

  const studentNumber = studentProfile?.student_number
    ? String(studentProfile.student_number)
    : ""
  const courseCode = course?.code ? String(course.code) : ""
  if (!studentNumber || !courseCode) return null

  return {
    id: studentNumber,
    userId: String(studentProfile?.user_id ?? enrollment?.student_id ?? ""),
    name: profile?.full_name ? String(profile.full_name) : studentNumber,
    courseCode,
    courseName: course?.title ? String(course.title) : courseCode,
    programId: program?.code ? String(program.code) : "",
    programName: program?.name
      ? String(program.name)
      : program?.code
        ? String(program.code)
        : "—",
    progress: null,
    assignments: "—",
    activity: "—",
    status: mapEnrollmentStatus(String(row.status ?? "")),
    courseEnrollmentId: String(row.id ?? ""),
    offeringId: String(row.course_offering_id ?? offering?.id ?? ""),
  }
}

/** One row per student number; keeps first occurrence (caller should sort newest first). */
export function dedupeRosterByStudent(
  rows: InstructorRosterStudent[],
): InstructorRosterStudent[] {
  const seen = new Set<string>()
  const out: InstructorRosterStudent[] = []
  for (const row of rows) {
    if (seen.has(row.id)) continue
    seen.add(row.id)
    out.push(row)
  }
  return out
}

export function buildRosterStats(
  students: InstructorRosterStudent[],
): InstructorRosterStats {
  const uniqueIds = new Set(students.map((s) => s.id))
  const activeUnique = new Set(
    students.filter((s) => s.status === "Active").map((s) => s.id),
  )
  const inactiveUnique = new Set(
    students.filter((s) => s.status === "Inactive").map((s) => s.id),
  )
  const withProgress = students.filter((s) => s.progress != null)
  const averageProgress =
    withProgress.length === 0
      ? null
      : Math.round(
          withProgress.reduce((sum, s) => sum + (s.progress ?? 0), 0) /
            withProgress.length,
        )

  return {
    totalStudents: uniqueIds.size,
    activeStudents: activeUnique.size,
    averageProgress,
    atRiskStudents: inactiveUnique.size,
  }
}

function emptyStats(): InstructorRosterStats {
  return {
    totalStudents: 0,
    activeStudents: 0,
    averageProgress: null,
    atRiskStudents: 0,
  }
}

/** Uncached loader — prefer `listInstructorStudents` in App Router pages. */
export async function loadInstructorStudents(): Promise<InstructorStudentsLoadResult> {
  try {
    const coursesResult = await listInstructorCourses()
    if (!coursesResult.ok) {
      logInstructorRosterFailure("listInstructorCourses", {
        message: coursesResult.message,
      })
      return { ok: false, message: coursesResult.message }
    }
    if (coursesResult.courses.length === 0) {
      return {
        ok: true,
        students: [],
        stats: emptyStats(),
        emptyReason: "no_offerings",
      }
    }

    const supabase = await createClient()
    const { data, error } = await supabase
      .from("course_enrollments")
      .select(ROSTER_SELECT)
      .in("status", ["enrolled", "completed", "dropped", "failed", "withdrawn"])
      .order("enrolled_at", { ascending: false })

    if (error) {
      logInstructorRosterFailure("course_enrollments roster select", error)
      return { ok: false, message: userFacingRosterErrorMessage(error) }
    }

    const mapped = (data ?? [])
      .map((row) => mapRosterRow(row as Record<string, unknown>))
      .filter((row): row is InstructorRosterStudent => row !== null)

    const students = dedupeRosterByStudent(mapped).sort((a, b) => {
      const byName = a.name.localeCompare(b.name)
      if (byName !== 0) return byName
      return a.courseCode.localeCompare(b.courseCode)
    })

    if (students.length === 0) {
      return {
        ok: true,
        students: [],
        stats: emptyStats(),
        emptyReason: "no_enrollments",
      }
    }

    return { ok: true, students, stats: buildRosterStats(students) }
  } catch (error) {
    logInstructorRosterFailure("listInstructorStudents unexpected", error)
    return {
      ok: false,
      message: "Your student roster could not be loaded.",
    }
  }
}

/** Deduped per request for nested Suspense slots. */
export const listInstructorStudents = cache(loadInstructorStudents)

export async function getInstructorStudentByNumber(
  studentNumber: string,
): Promise<InstructorStudentLoadResult> {
  const id = studentNumber.trim().toUpperCase()
  if (!id) return { ok: false, notFound: true }

  // Detail view needs every course row for this student — query without dedupe.
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("course_enrollments")
      .select(ROSTER_SELECT)
      .in("status", ["enrolled", "completed", "dropped", "failed", "withdrawn"])
      .order("enrolled_at", { ascending: false })

    if (error) {
      logInstructorRosterFailure("getInstructorStudentByNumber", error)
      return { ok: false, message: userFacingRosterErrorMessage(error) }
    }

    const courses = (data ?? [])
      .map((row) => mapRosterRow(row as Record<string, unknown>))
      .filter((row): row is InstructorRosterStudent => row !== null)
      .filter((row) => row.id === id)

    if (!courses.length) return { ok: false, notFound: true }
    return { ok: true, student: courses[0], courses }
  } catch (error) {
    logInstructorRosterFailure("getInstructorStudentByNumber unexpected", error)
    return { ok: false, message: "Your student roster could not be loaded." }
  }
}
