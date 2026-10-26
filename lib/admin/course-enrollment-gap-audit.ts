/**
 * Read-only admin diagnostic: active program enrollments that lack a
 * course_enrollment for an eligible active offering (same program + semester).
 *
 * Session client + RLS. Never mutates data. Never uses service_role.
 * Short courses are excluded until their enrollment rules are defined.
 */

import { createClient } from "@/lib/supabase/server"

export type CourseEnrollmentGap = {
  studentId: string
  studentNumber: string | null
  enrollmentId: string
  programId: string
  programCode: string
  programName: string
  academicYearName: string | null
  semesterId: string
  semesterName: string | null
  courseId: string
  courseCode: string
  courseTitle: string
  offeringId: string
}

export type CourseEnrollmentGapAuditResult =
  | { ok: true; gaps: CourseEnrollmentGap[]; gapCount: number }
  | { ok: false; message: string }

export type GapAuditEnrollment = {
  enrollmentId: string
  studentId: string
  studentNumber: string | null
  programId: string
  programCode: string
  programName: string
  programType: string
  status: string
  semesterId: string | null
  academicYearName: string | null
  semesterName: string | null
}

export type GapAuditOffering = {
  offeringId: string
  status: string
  semesterId: string
  programId: string
  courseId: string
  courseCode: string
  courseTitle: string
}

export type GapAuditExistingPair = {
  enrollmentId: string
  courseOfferingId: string
}

function pairKey(enrollmentId: string, offeringId: string): string {
  return `${enrollmentId}::${offeringId}`
}

/**
 * Pure matcher used by the audit and unit tests.
 * One gap row per missing (enrollment, offering) pair — no duplicates.
 */
export function findMissingCourseEnrollmentGaps(input: {
  enrollments: GapAuditEnrollment[]
  offerings: GapAuditOffering[]
  existingPairs: GapAuditExistingPair[]
}): CourseEnrollmentGap[] {
  const existing = new Set(
    input.existingPairs.map((pair) =>
      pairKey(pair.enrollmentId, pair.courseOfferingId),
    ),
  )

  const eligibleEnrollments = input.enrollments.filter((row) => {
    if (row.status !== "active") return false
    if (!row.semesterId) return false
    if (row.programType === "short_course") return false
    if (row.programType !== "bachelor" && row.programType !== "diploma") {
      return false
    }
    return true
  })

  const eligibleOfferings = input.offerings.filter(
    (row) => row.status === "active" && row.semesterId && row.programId,
  )

  const gaps: CourseEnrollmentGap[] = []
  const seen = new Set<string>()

  for (const enrollment of eligibleEnrollments) {
    const semesterId = enrollment.semesterId
    if (!semesterId) continue

    for (const offering of eligibleOfferings) {
      if (offering.semesterId !== semesterId) continue
      if (offering.programId !== enrollment.programId) continue

      const key = pairKey(enrollment.enrollmentId, offering.offeringId)
      if (existing.has(key) || seen.has(key)) continue
      seen.add(key)

      gaps.push({
        studentId: enrollment.studentId,
        studentNumber: enrollment.studentNumber,
        enrollmentId: enrollment.enrollmentId,
        programId: enrollment.programId,
        programCode: enrollment.programCode,
        programName: enrollment.programName,
        academicYearName: enrollment.academicYearName,
        semesterId,
        semesterName: enrollment.semesterName,
        courseId: offering.courseId,
        courseCode: offering.courseCode,
        courseTitle: offering.courseTitle,
        offeringId: offering.offeringId,
      })
    }
  }

  return gaps.sort((a, b) => {
    const byProgram = a.programCode.localeCompare(b.programCode)
    if (byProgram !== 0) return byProgram
    const byStudent = String(a.studentNumber ?? "").localeCompare(
      String(b.studentNumber ?? ""),
    )
    if (byStudent !== 0) return byStudent
    return a.courseCode.localeCompare(b.courseCode)
  })
}

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

/**
 * Loads active bachelor/diploma enrollments with semester placement and
 * compares them to active offerings for the same program/semester.
 */
export async function listMissingCourseEnrollmentGaps(): Promise<CourseEnrollmentGapAuditResult> {
  try {
    const supabase = await createClient()

    const [enrollmentsRes, offeringsRes, pairsRes] = await Promise.all([
      supabase
        .from("enrollments")
        .select(
          `
          id,
          student_id,
          program_id,
          semester_id,
          status,
          student_profiles (
            student_number
          ),
          programs!inner (
            id,
            code,
            name,
            program_type
          ),
          academic_years (
            name
          ),
          semesters (
            id,
            name
          )
        `,
        )
        .eq("status", "active"),
      supabase
        .from("course_offerings")
        .select(
          `
          id,
          status,
          semester_id,
          courses!inner (
            id,
            code,
            title
          ),
          semesters!inner (
            id,
            academic_years!inner (
              id,
              program_id
            )
          )
        `,
        )
        .eq("status", "active"),
      supabase.from("course_enrollments").select("enrollment_id, course_offering_id"),
    ])

    if (enrollmentsRes.error || offeringsRes.error || pairsRes.error) {
      return {
        ok: false,
        message:
          "Course enrollment gaps could not be loaded. Confirm you are signed in as an admin.",
      }
    }

    const enrollments: GapAuditEnrollment[] = []
    for (const row of enrollmentsRes.data ?? []) {
      const record = row as Record<string, unknown>
      const program = firstObj(
        record.programs as
          | {
              id?: string
              code?: string
              name?: string
              program_type?: string
            }
          | {
              id?: string
              code?: string
              name?: string
              program_type?: string
            }[]
          | null,
      )
      const year = firstObj(
        record.academic_years as { name?: string } | { name?: string }[] | null,
      )
      const semester = firstObj(
        record.semesters as
          | { id?: string; name?: string }
          | { id?: string; name?: string }[]
          | null,
      )
      const profile = firstObj(
        record.student_profiles as
          | { student_number?: string }
          | { student_number?: string }[]
          | null,
      )
      const enrollmentId = String(record.id ?? "")
      const studentId = String(record.student_id ?? "")
      const programId = String(record.program_id ?? program?.id ?? "")
      if (!enrollmentId || !studentId || !programId) continue

      enrollments.push({
        enrollmentId,
        studentId,
        studentNumber: profile?.student_number
          ? String(profile.student_number)
          : null,
        programId,
        programCode: String(program?.code ?? ""),
        programName: String(program?.name ?? ""),
        programType: String(program?.program_type ?? ""),
        status: String(record.status ?? ""),
        semesterId: record.semester_id ? String(record.semester_id) : null,
        academicYearName: year?.name ? String(year.name) : null,
        semesterName: semester?.name ? String(semester.name) : null,
      })
    }

    const offerings: GapAuditOffering[] = []
    for (const row of offeringsRes.data ?? []) {
      const record = row as Record<string, unknown>
      const course = firstObj(
        record.courses as
          | { id?: string; code?: string; title?: string }
          | { id?: string; code?: string; title?: string }[]
          | null,
      )
      const semester = firstObj(
        record.semesters as
          | {
              id?: string
              academic_years?:
                | { id?: string; program_id?: string }
                | { id?: string; program_id?: string }[]
                | null
            }
          | {
              id?: string
              academic_years?:
                | { id?: string; program_id?: string }
                | { id?: string; program_id?: string }[]
                | null
            }[]
          | null,
      )
      const year = firstObj(semester?.academic_years ?? null)
      const offeringId = String(record.id ?? "")
      const semesterId = String(record.semester_id ?? semester?.id ?? "")
      const programId = String(year?.program_id ?? "")
      const courseId = String(course?.id ?? "")
      if (!offeringId || !semesterId || !programId || !courseId) continue

      offerings.push({
        offeringId,
        status: String(record.status ?? ""),
        semesterId,
        programId,
        courseId,
        courseCode: String(course?.code ?? ""),
        courseTitle: String(course?.title ?? ""),
      })
    }

    const existingPairs: GapAuditExistingPair[] = (pairsRes.data ?? [])
      .map((row) => {
        const record = row as {
          enrollment_id?: string
          course_offering_id?: string
        }
        return {
          enrollmentId: String(record.enrollment_id ?? ""),
          courseOfferingId: String(record.course_offering_id ?? ""),
        }
      })
      .filter((pair) => pair.enrollmentId && pair.courseOfferingId)

    const gaps = findMissingCourseEnrollmentGaps({
      enrollments,
      offerings,
      existingPairs,
    })

    return { ok: true, gaps, gapCount: gaps.length }
  } catch {
    return {
      ok: false,
      message: "Course enrollment gaps could not be loaded.",
    }
  }
}

/**
 * Proposed repair scope for review only — never executes inserts.
 * One suggested INSERT per gap; callers must obtain explicit approval.
 */
export function buildProposedCourseEnrollmentRepairs(
  gaps: CourseEnrollmentGap[],
): Array<{
  enrollmentId: string
  courseOfferingId: string
  status: "enrolled"
  studentNumber: string | null
  programCode: string
  courseCode: string
}> {
  return gaps.map((gap) => ({
    enrollmentId: gap.enrollmentId,
    courseOfferingId: gap.offeringId,
    status: "enrolled" as const,
    studentNumber: gap.studentNumber,
    programCode: gap.programCode,
    courseCode: gap.courseCode,
  }))
}
