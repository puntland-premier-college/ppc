/**
 * Server-only admin enrollment reads.
 * Call only after requirePortal("admin") / verified admin session.
 * Never import from Client Components.
 *
 * public.enrollments statuses: pending|active|suspended|completed|withdrawn|cancelled
 * UI maps cancelled → Rejected. Applications/Pending tabs both mean pending.
 */

import { createClient } from "@/lib/supabase/server"
import type { Enrollment, EnrollmentStatus, ProgramCategory } from "@/types"

export type AdminEnrollmentsLoadResult =
  | { ok: true; enrollments: Enrollment[] }
  | { ok: false; message: string }

export type AdminEnrollmentLoadResult =
  | { ok: true; enrollment: Enrollment }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

export type EnrollmentFormOptions = {
  students: Array<{
    userId: string
    number: string
    name: string
    email: string
  }>
  programs: Array<{
    id: string
    code: string
    name: string
    type: ProgramCategory
  }>
  academicYears: Array<{
    id: string
    name: string
    programId: string
    programCode: string
    yearNumber: number
  }>
  semesters: Array<{
    id: string
    name: string
    academicYearId: string
    programCode: string
    semesterNumber: number
  }>
}

export type AdminEnrollmentFormOptionsResult =
  | { ok: true; options: EnrollmentFormOptions }
  | { ok: false; message: string }

export const EMPTY_ENROLLMENT_FORM_OPTIONS: EnrollmentFormOptions = {
  students: [],
  programs: [],
  academicYears: [],
  semesters: [],
}

export function mapEnrollmentStatus(db: string): EnrollmentStatus {
  switch (db) {
    case "active":
      return "Active"
    case "completed":
      return "Completed"
    case "cancelled":
      return "Rejected"
    case "suspended":
      return "Suspended"
    case "withdrawn":
      return "Withdrawn"
    case "pending":
    default:
      return "Pending"
  }
}

export function toDbEnrollmentStatus(
  ui: string,
):
  | "pending"
  | "active"
  | "suspended"
  | "completed"
  | "withdrawn"
  | "cancelled"
  | null {
  const n = ui.trim().toLowerCase()
  if (n === "pending") return "pending"
  if (n === "active") return "active"
  if (n === "completed") return "completed"
  if (n === "rejected" || n === "cancelled") return "cancelled"
  if (n === "suspended") return "suspended"
  if (n === "withdrawn") return "withdrawn"
  return null
}

function mapProgramCategory(db: string): ProgramCategory {
  switch (db) {
    case "bachelor":
      return "Bachelor"
    case "diploma":
      return "Diploma"
    case "short_course":
      return "Short Course"
    default:
      return "Bachelor"
  }
}

function formatEnrollmentDate(value: string | null | undefined): string {
  if (!value) return "—"
  const iso = value.slice(0, 10)
  const d = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
}

type NestedProgram = {
  id?: string
  code?: string
  name?: string
  program_type?: string
  duration?: string | null
}

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? value[0] ?? null : value
}

function mapEnrollmentRow(row: Record<string, unknown>): Enrollment | null {
  const studentProfile = firstObj(
    row.student_profiles as
      | {
          user_id?: string
          student_number?: string
          profiles?:
            | { full_name?: string; email?: string | null }
            | { full_name?: string; email?: string | null }[]
            | null
        }
      | {
          user_id?: string
          student_number?: string
          profiles?:
            | { full_name?: string; email?: string | null }
            | { full_name?: string; email?: string | null }[]
            | null
        }[]
      | null,
  )
  if (!studentProfile) return null
  const profile = firstObj(studentProfile.profiles)
  const program = firstObj(row.programs as NestedProgram | NestedProgram[] | null)
  if (!program) return null

  const year = firstObj(
    row.academic_years as
      | { id?: string; name?: string }
      | { id?: string; name?: string }[]
      | null,
  )
  const semester = firstObj(
    row.semesters as
      | { id?: string; name?: string }
      | { id?: string; name?: string }[]
      | null,
  )

  const enrollmentDate = String(row.enrollment_date ?? "")
  const yearId = row.academic_year_id
    ? String(row.academic_year_id)
    : year?.id
      ? String(year.id)
      : ""
  const semesterId = row.semester_id
    ? String(row.semester_id)
    : semester?.id
      ? String(semester.id)
      : ""

  return {
    id: String(row.id ?? ""),
    studentId: String(studentProfile.student_number ?? ""),
    studentUserId: String(studentProfile.user_id ?? row.student_id ?? ""),
    studentName: profile?.full_name ?? String(studentProfile.student_number ?? ""),
    studentEmail: profile?.email ?? "",
    programId: String(program.code ?? ""),
    programUuid: String(program.id ?? row.program_id ?? ""),
    programName: String(program.name ?? ""),
    academicYearId: yearId,
    academicYearName: year?.name,
    semesterId,
    semesterName: semester?.name,
    date: formatEnrollmentDate(enrollmentDate),
    enrollmentDateIso: enrollmentDate.slice(0, 10) || undefined,
    status: mapEnrollmentStatus(String(row.status ?? "pending")),
    type: mapProgramCategory(String(program.program_type ?? "")),
  }
}

const ENROLLMENT_SELECT = `
  id,
  student_id,
  program_id,
  academic_year_id,
  semester_id,
  status,
  enrollment_date,
  completed_at,
  student_profiles!inner (
    user_id,
    student_number,
    profiles!inner (
      full_name,
      email
    )
  ),
  programs!inner (
    id,
    code,
    name,
    program_type,
    duration
  ),
  academic_years (
    id,
    name
  ),
  semesters (
    id,
    name
  )
`

export async function listAdminEnrollments(): Promise<AdminEnrollmentsLoadResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("enrollments")
      .select(ENROLLMENT_SELECT)
      .order("enrollment_date", { ascending: false })

    if (error) {
      return {
        ok: false,
        message:
          "Enrollment records could not be loaded. Confirm you are signed in as an admin.",
      }
    }

    const enrollments = (data ?? [])
      .map((row) => mapEnrollmentRow(row as Record<string, unknown>))
      .filter((row): row is Enrollment => row !== null)

    return { ok: true, enrollments }
  } catch {
    return { ok: false, message: "Enrollment records could not be loaded." }
  }
}

export async function getAdminEnrollmentById(
  enrollmentId: string,
): Promise<AdminEnrollmentLoadResult> {
  const id = enrollmentId.trim()
  if (!id) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("enrollments")
      .select(ENROLLMENT_SELECT)
      .eq("id", id)
      .maybeSingle()

    if (error) {
      return { ok: false, message: "Enrollment record could not be loaded." }
    }
    if (!data) return { ok: false, notFound: true }

    const enrollment = mapEnrollmentRow(data as Record<string, unknown>)
    if (!enrollment) return { ok: false, notFound: true }
    return { ok: true, enrollment }
  } catch {
    return { ok: false, message: "Enrollment record could not be loaded." }
  }
}

export type EnrollmentCourseRow = {
  id: string
  courseCode: string
  courseName: string
  instructorName: string
  credits: number | null
  status: string
}

export type AdminEnrollmentDetailResult =
  | {
      ok: true
      enrollment: Enrollment
      history: Enrollment[]
      courses: EnrollmentCourseRow[]
    }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

async function listStudentEnrollmentHistory(
  studentUserId: string,
  excludeId: string,
): Promise<Enrollment[]> {
  if (!studentUserId) return []
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("enrollments")
      .select(ENROLLMENT_SELECT)
      .eq("student_id", studentUserId)
      .neq("id", excludeId)
      .order("enrollment_date", { ascending: false })

    if (error || !data) return []
    return data
      .map((row) => mapEnrollmentRow(row as Record<string, unknown>))
      .filter((row): row is Enrollment => row !== null)
  } catch {
    return []
  }
}

async function listEnrollmentCourses(
  enrollmentId: string,
): Promise<EnrollmentCourseRow[]> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("course_enrollments")
      .select(
        `
          id,
          status,
          course_offerings!inner (
            courses!inner (
              code,
              title,
              credits
            ),
            instructor_profiles (
              profiles (
                full_name
              )
            )
          )
        `,
      )
      .eq("enrollment_id", enrollmentId)
      .order("enrolled_at", { ascending: false })

    if (error || !data) return []

    const rows: EnrollmentCourseRow[] = []
    for (const row of data) {
      const offering = firstObj(
        (row as {
          course_offerings?:
            | {
                courses?:
                  | { code?: string; title?: string; credits?: number | null }
                  | { code?: string; title?: string; credits?: number | null }[]
                instructor_profiles?:
                  | {
                      profiles?:
                        | { full_name?: string }
                        | { full_name?: string }[]
                        | null
                    }
                  | {
                      profiles?:
                        | { full_name?: string }
                        | { full_name?: string }[]
                        | null
                    }[]
                  | null
              }
            | {
                courses?:
                  | { code?: string; title?: string; credits?: number | null }
                  | { code?: string; title?: string; credits?: number | null }[]
                instructor_profiles?:
                  | {
                      profiles?:
                        | { full_name?: string }
                        | { full_name?: string }[]
                        | null
                    }
                  | {
                      profiles?:
                        | { full_name?: string }
                        | { full_name?: string }[]
                        | null
                    }[]
                  | null
              }[]
            | null
        }).course_offerings,
      )
      const course = firstObj(offering?.courses)
      if (!course) continue
      const instructorProfile = firstObj(offering?.instructor_profiles)
      const instructor = firstObj(instructorProfile?.profiles)
      rows.push({
        id: String((row as { id?: string }).id ?? ""),
        courseCode: String(course.code ?? ""),
        courseName: String(course.title ?? ""),
        instructorName: instructor?.full_name ?? "—",
        credits:
          course.credits === null || course.credits === undefined
            ? null
            : Number(course.credits),
        status: String((row as { status?: string }).status ?? "enrolled"),
      })
    }
    return rows
  } catch {
    return []
  }
}

export async function getAdminEnrollmentDetail(
  enrollmentId: string,
): Promise<AdminEnrollmentDetailResult> {
  const base = await getAdminEnrollmentById(enrollmentId)
  if (!base.ok) return base

  const [history, courses] = await Promise.all([
    listStudentEnrollmentHistory(
      base.enrollment.studentUserId ?? "",
      base.enrollment.id,
    ),
    listEnrollmentCourses(base.enrollment.id),
  ])

  return {
    ok: true,
    enrollment: base.enrollment,
    history,
    courses,
  }
}

export async function loadEnrollmentFormOptions(): Promise<AdminEnrollmentFormOptionsResult> {
  try {
    const supabase = await createClient()
    const [studentsRes, programsRes, yearsRes, semestersRes] = await Promise.all([
      supabase.from("student_profiles").select(
        `
          user_id,
          student_number,
          status,
          profiles!inner (
            full_name,
            email,
            status
          )
        `,
      ),
      supabase
        .from("programs")
        .select("id, code, name, program_type, status")
        .order("code", { ascending: true }),
      supabase.from("academic_years").select(
        `
          id,
          name,
          year_number,
          program_id,
          programs!inner (
            id,
            code
          )
        `,
      ),
      supabase.from("semesters").select(
        `
          id,
          name,
          semester_number,
          academic_year_id,
          academic_years!inner (
            id,
            programs!inner (
              code
            )
          )
        `,
      ),
    ])

    if (
      studentsRes.error ||
      programsRes.error ||
      yearsRes.error ||
      semestersRes.error
    ) {
      return {
        ok: false,
        message: "Enrollment form options could not be loaded.",
      }
    }

    const students: EnrollmentFormOptions["students"] = []
    for (const row of studentsRes.data ?? []) {
      const profile = firstObj(
        (row as { profiles?: { full_name?: string; email?: string | null } | { full_name?: string; email?: string | null }[] })
          .profiles,
      )
      const status = String((row as { status?: string }).status ?? "active")
      if (status === "suspended") continue
      students.push({
        userId: String((row as { user_id?: string }).user_id ?? ""),
        number: String((row as { student_number?: string }).student_number ?? ""),
        name: profile?.full_name ?? "",
        email: profile?.email ?? "",
      })
    }
    students.sort((a, b) => a.number.localeCompare(b.number))

    const programs = (programsRes.data ?? []).map((p) => ({
      id: p.id as string,
      code: p.code as string,
      name: p.name as string,
      type: mapProgramCategory(String(p.program_type)),
    }))

    const academicYears: EnrollmentFormOptions["academicYears"] = []
    for (const row of yearsRes.data ?? []) {
      const program = firstObj(
        (row as { programs?: { id?: string; code?: string } | { id?: string; code?: string }[] })
          .programs,
      )
      if (!program) continue
      academicYears.push({
        id: String((row as { id?: string }).id ?? ""),
        name: String((row as { name?: string }).name ?? ""),
        programId: String(
          (row as { program_id?: string }).program_id ?? program.id ?? "",
        ),
        programCode: String(program.code ?? ""),
        yearNumber: Number((row as { year_number?: number }).year_number ?? 0),
      })
    }
    academicYears.sort((a, b) => {
      const byProgram = a.programCode.localeCompare(b.programCode)
      if (byProgram !== 0) return byProgram
      return a.yearNumber - b.yearNumber
    })

    const semesters: EnrollmentFormOptions["semesters"] = []
    for (const row of semestersRes.data ?? []) {
      const year = firstObj(
        (row as {
          academic_years?:
            | { id?: string; programs?: { code?: string } | { code?: string }[] }
            | { id?: string; programs?: { code?: string } | { code?: string }[] }[]
        }).academic_years,
      )
      if (!year) continue
      const program = firstObj(year.programs)
      semesters.push({
        id: String((row as { id?: string }).id ?? ""),
        name: String((row as { name?: string }).name ?? ""),
        academicYearId: String(
          (row as { academic_year_id?: string }).academic_year_id ?? year.id ?? "",
        ),
        programCode: String(program?.code ?? ""),
        semesterNumber: Number(
          (row as { semester_number?: number }).semester_number ?? 0,
        ),
      })
    }
    semesters.sort((a, b) => {
      const byYear = a.academicYearId.localeCompare(b.academicYearId)
      if (byYear !== 0) return byYear
      return a.semesterNumber - b.semesterNumber
    })

    return {
      ok: true,
      options: { students, programs, academicYears, semesters },
    }
  } catch {
    return {
      ok: false,
      message: "Enrollment form options could not be loaded.",
    }
  }
}
