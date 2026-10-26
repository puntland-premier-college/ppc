/**
 * Server-only bidirectional course-enrollment sync (session client + RLS).
 * Never import from Client Components. Never use service_role.
 *
 * Directions:
 *  1. Active program enrollment → active offerings (same program + semester)
 *  2. Active course offering → active program enrollments (same program + semester)
 *
 * Idempotent via UNIQUE (enrollment_id, course_offering_id).
 * Short courses are skipped until semester/enrollment rules are defined.
 * Does not delete, move, or rewrite existing course_enrollment rows/statuses.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

export type CourseEnrollmentSyncSkipReason =
  | "not_active"
  | "missing_semester"
  | "short_course"

export type CourseEnrollmentSyncInput = {
  enrollmentId: string
  status: string
  semesterId: string | null
  programId: string
}

export type CourseEnrollmentSyncResult = {
  attempted: boolean
  skipped: boolean
  skipReason?: CourseEnrollmentSyncSkipReason
  eligibleCount: number
  addedCount: number
  alreadyPresentCount: number
  error?: {
    code: "privilege" | "db_error" | "not_found"
    message: string
  }
}

type NestedProgram = {
  id?: string
  program_type?: string
}

type NestedYear = {
  id?: string
  program_id?: string
  programs?: NestedProgram | NestedProgram[] | null
}

type NestedSemester = {
  id?: string
  academic_year_id?: string
  academic_years?: NestedYear | NestedYear[] | null
}

type OfferingRow = {
  id?: string
  status?: string
  semester_id?: string
  semesters?: NestedSemester | NestedSemester[] | null
}

type SyncPair = {
  enrollmentId: string
  courseOfferingId: string
}

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

export function mapCourseSyncWriteError(error: {
  code?: string
  message?: string
}): NonNullable<CourseEnrollmentSyncResult["error"]> {
  const pg = error.code ?? ""
  const msg = (error.message ?? "").toLowerCase()
  if (
    pg === "42501" ||
    msg.includes("permission denied") ||
    msg.includes("privilege")
  ) {
    return {
      code: "privilege",
      message:
        "Course enrollment writes are not granted for this environment yet. Confirm authenticated INSERT on course_enrollments for admins, then retry.",
    }
  }
  return {
    code: "db_error",
    message:
      "Course enrollments could not be saved. Confirm active offerings for this semester and try again.",
  }
}

function emptySkipped(
  skipReason: CourseEnrollmentSyncSkipReason,
): CourseEnrollmentSyncResult {
  return {
    attempted: false,
    skipped: true,
    skipReason,
    eligibleCount: 0,
    addedCount: 0,
    alreadyPresentCount: 0,
  }
}

function emptyAttempt(
  partial?: Partial<CourseEnrollmentSyncResult>,
): CourseEnrollmentSyncResult {
  return {
    attempted: true,
    skipped: false,
    eligibleCount: 0,
    addedCount: 0,
    alreadyPresentCount: 0,
    ...partial,
  }
}

function programTypeFromYear(year: NestedYear | null): string {
  const program = firstObj(year?.programs)
  return String(program?.program_type ?? "").trim()
}

function isShortCourseProgramType(programType: string): boolean {
  return programType === "short_course"
}

/**
 * Shared idempotent insert for missing (enrollment, offering) pairs.
 * Never updates existing course_enrollment status rows.
 */
export async function insertMissingCourseEnrollmentPairs(
  supabase: SupabaseClient,
  pairs: SyncPair[],
  meta: { eligibleCount: number; alreadyPresentCount: number },
): Promise<CourseEnrollmentSyncResult> {
  if (pairs.length === 0) {
    return emptyAttempt({
      eligibleCount: meta.eligibleCount,
      alreadyPresentCount: meta.alreadyPresentCount,
    })
  }

  const payload = pairs.map((pair) => ({
    enrollment_id: pair.enrollmentId,
    course_offering_id: pair.courseOfferingId,
    status: "enrolled",
  }))

  const { error: insertError } = await supabase
    .from("course_enrollments")
    .insert(payload)

  if (insertError) {
    const pg = insertError.code ?? ""
    const msg = (insertError.message ?? "").toLowerCase()
    // Concurrent retry hit UNIQUE — treat as successful idempotent outcome.
    if (pg === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
      return emptyAttempt({
        eligibleCount: meta.eligibleCount,
        addedCount: 0,
        alreadyPresentCount: meta.eligibleCount,
      })
    }
    return emptyAttempt({
      eligibleCount: meta.eligibleCount,
      addedCount: 0,
      alreadyPresentCount: meta.alreadyPresentCount,
      error: mapCourseSyncWriteError(insertError),
    })
  }

  return emptyAttempt({
    eligibleCount: meta.eligibleCount,
    addedCount: pairs.length,
    alreadyPresentCount: meta.alreadyPresentCount,
  })
}

async function loadProgramType(
  supabase: SupabaseClient,
  programId: string,
): Promise<
  | { ok: true; programType: string }
  | { ok: false; error: NonNullable<CourseEnrollmentSyncResult["error"]> }
> {
  const { data, error } = await supabase
    .from("programs")
    .select("id, program_type")
    .eq("id", programId)
    .maybeSingle()

  if (error) {
    return { ok: false, error: mapCourseSyncWriteError(error) }
  }
  if (!data) {
    return {
      ok: false,
      error: {
        code: "not_found",
        message: "Program was not found for course enrollment sync.",
      },
    }
  }
  return {
    ok: true,
    programType: String((data as { program_type?: string }).program_type ?? ""),
  }
}

const OFFERING_PROGRAM_SELECT = `
  id,
  status,
  semester_id,
  semesters!inner (
    id,
    academic_year_id,
    academic_years!inner (
      id,
      program_id,
      programs!inner (
        id,
        program_type
      )
    )
  )
`

/**
 * Enrolls the student in every active course offering for the enrollment's
 * semester and program. Safe to retry.
 *
 * Callers must pass the post-write enrollment placement (status / semester /
 * program). Auto-enroll runs only when status is `active`, semesterId is set,
 * and the program is not a short course.
 */
export async function enrollStudentInSemesterOfferings(
  supabase: SupabaseClient,
  input: CourseEnrollmentSyncInput,
): Promise<CourseEnrollmentSyncResult> {
  const enrollmentId = input.enrollmentId.trim()
  const programId = input.programId.trim()
  const semesterId = input.semesterId?.trim() ? input.semesterId.trim() : null
  const status = input.status.trim()

  if (!enrollmentId) {
    return emptyAttempt({
      error: {
        code: "not_found",
        message: "Enrollment id is required for course enrollment sync.",
      },
    })
  }

  if (status !== "active") {
    return emptySkipped("not_active")
  }
  if (!programId) {
    return emptySkipped("missing_semester")
  }

  const programTypeResult = await loadProgramType(supabase, programId)
  if (!programTypeResult.ok) {
    return emptyAttempt({ error: programTypeResult.error })
  }
  if (isShortCourseProgramType(programTypeResult.programType)) {
    return emptySkipped("short_course")
  }
  if (!semesterId) {
    return emptySkipped("missing_semester")
  }

  const { data: offeringRows, error: offeringsError } = await supabase
    .from("course_offerings")
    .select(OFFERING_PROGRAM_SELECT)
    .eq("semester_id", semesterId)
    .eq("status", "active")

  if (offeringsError) {
    return emptyAttempt({ error: mapCourseSyncWriteError(offeringsError) })
  }

  const eligibleIds: string[] = []
  for (const row of (offeringRows ?? []) as OfferingRow[]) {
    const offeringId = String(row.id ?? "")
    if (!offeringId) continue
    if (String(row.status ?? "") !== "active") continue
    if (String(row.semester_id ?? "") !== semesterId) continue

    const semester = firstObj(row.semesters)
    const year = firstObj(semester?.academic_years)
    if (String(year?.program_id ?? "") !== programId) continue
    if (isShortCourseProgramType(programTypeFromYear(year))) continue

    eligibleIds.push(offeringId)
  }

  const { data: existingRows, error: existingError } = await supabase
    .from("course_enrollments")
    .select("id, course_offering_id")
    .eq("enrollment_id", enrollmentId)

  if (existingError) {
    return emptyAttempt({
      eligibleCount: eligibleIds.length,
      error: mapCourseSyncWriteError(existingError),
    })
  }

  const already = new Set(
    (existingRows ?? [])
      .map((row) =>
        String((row as { course_offering_id?: string }).course_offering_id ?? ""),
      )
      .filter(Boolean),
  )
  const toAdd = eligibleIds.filter((offeringId) => !already.has(offeringId))
  const alreadyPresentCount = eligibleIds.length - toAdd.length

  return insertMissingCourseEnrollmentPairs(
    supabase,
    toAdd.map((courseOfferingId) => ({
      enrollmentId,
      courseOfferingId,
    })),
    { eligibleCount: eligibleIds.length, alreadyPresentCount },
  )
}

/**
 * When an active course offering is created (or becomes active) after program
 * enrollments already exist for that semester/program, backfill
 * course_enrollments. Idempotent via UNIQUE (enrollment_id, course_offering_id).
 *
 * Resolves program through offering → semester → academic_year → program.
 * Skips short-course programs and non-active offerings.
 */
export async function enrollActiveStudentsInOffering(
  supabase: SupabaseClient,
  input: { offeringId: string },
): Promise<CourseEnrollmentSyncResult> {
  const offeringId = input.offeringId.trim()
  if (!offeringId) {
    return emptyAttempt({
      error: {
        code: "not_found",
        message: "Course offering id is required for course enrollment sync.",
      },
    })
  }

  const { data: offeringRow, error: offeringError } = await supabase
    .from("course_offerings")
    .select(OFFERING_PROGRAM_SELECT)
    .eq("id", offeringId)
    .maybeSingle()

  if (offeringError) {
    return emptyAttempt({ error: mapCourseSyncWriteError(offeringError) })
  }
  if (!offeringRow) {
    return emptyAttempt({
      error: {
        code: "not_found",
        message: "Course offering was not found for enrollment sync.",
      },
    })
  }

  const offering = offeringRow as OfferingRow
  if (String(offering.status ?? "") !== "active") {
    return emptySkipped("not_active")
  }

  const semesterId = String(offering.semester_id ?? "").trim()
  const semester = firstObj(offering.semesters)
  const year = firstObj(semester?.academic_years)
  const programId = String(year?.program_id ?? "").trim()
  const programType = programTypeFromYear(year)
  if (!semesterId || !programId) {
    return emptySkipped("missing_semester")
  }
  if (isShortCourseProgramType(programType)) {
    return emptySkipped("short_course")
  }

  const { data: enrollmentRows, error: enrollmentsError } = await supabase
    .from("enrollments")
    .select("id, status, semester_id, program_id")
    .eq("status", "active")
    .eq("semester_id", semesterId)
    .eq("program_id", programId)

  if (enrollmentsError) {
    return emptyAttempt({ error: mapCourseSyncWriteError(enrollmentsError) })
  }

  const eligibleEnrollmentIds = (enrollmentRows ?? [])
    .map((row) => String((row as { id?: string }).id ?? ""))
    .filter(Boolean)

  const { data: existingRows, error: existingError } = await supabase
    .from("course_enrollments")
    .select("id, enrollment_id")
    .eq("course_offering_id", offeringId)

  if (existingError) {
    return emptyAttempt({
      eligibleCount: eligibleEnrollmentIds.length,
      error: mapCourseSyncWriteError(existingError),
    })
  }

  const already = new Set(
    (existingRows ?? [])
      .map((row) => String((row as { enrollment_id?: string }).enrollment_id ?? ""))
      .filter(Boolean),
  )
  const toAdd = eligibleEnrollmentIds.filter((id) => !already.has(id))
  const alreadyPresentCount = eligibleEnrollmentIds.length - toAdd.length

  return insertMissingCourseEnrollmentPairs(
    supabase,
    toAdd.map((enrollmentId) => ({
      enrollmentId,
      courseOfferingId: offeringId,
    })),
    {
      eligibleCount: eligibleEnrollmentIds.length,
      alreadyPresentCount,
    },
  )
}

/** Compose admin-facing success copy after program enrollment is saved. */
export function appendCourseSyncMessage(
  baseMessage: string,
  sync: CourseEnrollmentSyncResult,
): string {
  if (sync.skipped) {
    if (sync.skipReason === "short_course") {
      return `${baseMessage} Short-course automatic course enrollments are not enabled yet.`
    }
    return baseMessage
  }
  if (!sync.attempted) {
    return baseMessage
  }
  if (sync.error) {
    return `${baseMessage} Course enrollments could not be completed: ${sync.error.message} The program enrollment was kept — fix the issue and retry activation or course enrollment sync.`
  }
  if (sync.eligibleCount === 0) {
    return `${baseMessage} No active course offerings were found for this semester. Review course offerings for the enrolled semester before students can continue learning.`
  }
  if (sync.addedCount > 0) {
    const noun =
      sync.addedCount === 1 ? "course enrollment" : "course enrollments"
    return `${baseMessage} Added ${sync.addedCount} ${noun} for this semester.`
  }
  if (sync.alreadyPresentCount > 0) {
    return `${baseMessage} Course enrollments for this semester were already present.`
  }
  return baseMessage
}

/** Compose admin-facing success copy after an offering is created or activated. */
export function appendOfferingSyncMessage(
  baseMessage: string,
  sync: CourseEnrollmentSyncResult,
): string {
  if (sync.skipped) {
    if (sync.skipReason === "short_course") {
      return `${baseMessage} Short-course automatic course enrollments are not enabled yet.`
    }
    if (sync.skipReason === "not_active") {
      return `${baseMessage} Course enrollment sync was skipped because the offering is not active.`
    }
    return baseMessage
  }
  if (!sync.attempted) {
    return baseMessage
  }
  if (sync.error) {
    return `${baseMessage} Existing program enrollments were not linked to this offering: ${sync.error.message} The offering was kept — fix grants or retry enrollment sync.`
  }
  if (sync.eligibleCount === 0) {
    return `${baseMessage} No active program enrollments matched this offering's semester yet.`
  }
  if (sync.addedCount > 0) {
    const noun =
      sync.addedCount === 1 ? "course enrollment" : "course enrollments"
    return `${baseMessage} Linked ${sync.addedCount} existing ${noun} to this offering.`
  }
  if (sync.alreadyPresentCount > 0) {
    return `${baseMessage} Matching students were already enrolled in this offering.`
  }
  return baseMessage
}
