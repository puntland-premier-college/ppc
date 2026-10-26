/**
 * Student-facing program enrollment reads (session client + RLS).
 * Never import from Client Components.
 *
 * Path: enrollments (own) → programs / academic_years / semesters / course_enrollments
 * Students may only SELECT active programs (programs_select_active); inactive catalog
 * rows resolve as null program details while the enrollment row remains visible.
 */

import { createClient } from "@/lib/supabase/server"
import { buildProgramLearningHints } from "@/lib/student/learning"
import type { Accent, StudentEnrollmentProgram } from "@/types"

export type StudentProgramsLoadResult =
  | { ok: true; programs: StudentEnrollmentProgram[] }
  | { ok: false; message: string }

type NestedProgram = {
  id?: string
  code?: string
  name?: string
  program_type?: string
  status?: string
}

type NestedYear = {
  id?: string
  name?: string
  year_number?: number
  status?: string
}

type NestedSemester = {
  id?: string
  name?: string
  semester_number?: number
  status?: string
}

type NestedCourseEnrollment = {
  id?: string
  status?: string
}

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

export function mapProgramTypeLabel(db: string | null | undefined): string {
  switch (db) {
    case "bachelor":
      return "Bachelor Degree"
    case "diploma":
      return "Diploma"
    case "short_course":
      return "Short Course"
    default:
      return "Program"
  }
}

export function mapEnrollmentFilterStatus(
  db: string,
): StudentEnrollmentProgram["filterStatus"] {
  if (db === "active") return "In progress"
  if (db === "completed") return "Completed"
  return "Other"
}

export function mapEnrollmentStatusLabel(db: string): string {
  switch (db) {
    case "active":
      return "In progress"
    case "completed":
      return "Completed"
    case "pending":
      return "Pending"
    case "suspended":
      return "Suspended"
    case "withdrawn":
      return "Withdrawn"
    case "cancelled":
      return "Cancelled"
    default:
      return db || "Unknown"
  }
}

export function accentForProgramType(db: string | null | undefined): Accent {
  switch (db) {
    case "diploma":
      return "orange"
    case "short_course":
      return "gold"
    case "bachelor":
    default:
      return "navy"
  }
}

function normalizeEnrollmentStatus(
  value: string,
): StudentEnrollmentProgram["enrollmentStatus"] {
  switch (value) {
    case "pending":
    case "active":
    case "suspended":
    case "completed":
    case "withdrawn":
    case "cancelled":
      return value
    default:
      return "pending"
  }
}

/** Pure mapper for enrollment rows returned by the student programs select. */
export function mapStudentEnrollmentProgramRow(
  row: Record<string, unknown>,
): StudentEnrollmentProgram | null {
  const enrollmentId = String(row.id ?? "")
  if (!enrollmentId) return null

  const enrollmentStatus = normalizeEnrollmentStatus(String(row.status ?? "pending"))
  const program = firstObj(row.programs as NestedProgram | NestedProgram[] | null)
  const year = firstObj(row.academic_years as NestedYear | NestedYear[] | null)
  const semester = firstObj(row.semesters as NestedSemester | NestedSemester[] | null)
  const courseRows = Array.isArray(row.course_enrollments)
    ? (row.course_enrollments as NestedCourseEnrollment[])
    : []

  const programType = program?.program_type ?? null
  const programCode = program?.code ? String(program.code) : null
  const title = program?.name
    ? String(program.name)
    : "Program details unavailable"

  const levelParts: string[] = []
  if (year?.name) levelParts.push(String(year.name))
  if (semester?.name) levelParts.push(String(semester.name))
  if (!levelParts.length && programType === "short_course") {
    levelParts.push("Short course")
  }

  const labelParts: string[] = []
  if (programCode) labelParts.push(programCode)
  if (year?.name) labelParts.push(String(year.name))
  else if (mapProgramTypeLabel(programType) !== "Program") {
    labelParts.push(mapProgramTypeLabel(programType))
  }

  return {
    enrollmentId,
    programUuid: program?.id ? String(program.id) : null,
    programCode,
    title,
    typeLabel: mapProgramTypeLabel(programType),
    label: labelParts.join(" · ") || "Enrollment",
    level: levelParts.join(" · ") || "Academic period unavailable",
    courseCount: courseRows.length,
    enrollmentStatus,
    filterStatus: mapEnrollmentFilterStatus(enrollmentStatus),
    statusLabel: mapEnrollmentStatusLabel(enrollmentStatus),
    // Filled by listStudentPrograms via course_enrollments + lesson_progress when available.
    progressPercent: null,
    nextFocus: null,
    continueHref: null,
    accent: accentForProgramType(programType),
  }
}

const STUDENT_PROGRAMS_SELECT = `
  id,
  student_id,
  program_id,
  academic_year_id,
  semester_id,
  status,
  enrollment_date,
  completed_at,
  programs (
    id,
    code,
    name,
    program_type,
    status
  ),
  academic_years (
    id,
    name,
    year_number,
    status
  ),
  semesters (
    id,
    name,
    semester_number,
    status
  ),
  course_enrollments (
    id,
    status
  )
`

/**
 * Lists program enrollments for the signed-in student (RLS: enrollments_select_own).
 * Does not fall back to mock data on failure.
 */
export async function listStudentPrograms(): Promise<StudentProgramsLoadResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("enrollments")
      .select(STUDENT_PROGRAMS_SELECT)
      .order("enrollment_date", { ascending: false })

    if (error) {
      return {
        ok: false,
        message:
          "Your program enrollments could not be loaded. Confirm you are signed in as a student and try again.",
      }
    }

    const programs = (data ?? [])
      .map((row) => mapStudentEnrollmentProgramRow(row as Record<string, unknown>))
      .filter((row): row is StudentEnrollmentProgram => row !== null)

    const hints = await buildProgramLearningHints(
      programs.map((program) => program.enrollmentId),
    )
    const enriched = programs.map((program) => {
      const hint = hints.get(program.enrollmentId)
      if (!hint) return program
      // Only attach continue when the student has at least one course enrollment row.
      if (program.courseCount <= 0) {
        return {
          ...program,
          progressPercent: null,
          nextFocus: null,
          continueHref: null,
        }
      }
      return {
        ...program,
        progressPercent: hint.progressPercent,
        nextFocus: hint.nextFocus,
        continueHref: hint.continueHref,
      }
    })

    return { ok: true, programs: enriched }
  } catch {
    return {
      ok: false,
      message: "Your program enrollments could not be loaded.",
    }
  }
}
