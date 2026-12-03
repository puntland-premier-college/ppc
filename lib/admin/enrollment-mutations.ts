/**
 * Server-only admin enrollment create/update (session client + RLS).
 * Never import from Client Components. Never use a privileged admin client here.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  appendCourseSyncMessage,
  enrollStudentInSemesterOfferings,
  type CourseEnrollmentSyncResult,
} from "@/lib/admin/course-enrollment-sync"
import { toDbEnrollmentStatus } from "@/lib/admin/enrollments"
import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"
import { eatTodayIsoDate } from "@/lib/timezone/somalia"

export type { CourseEnrollmentSyncResult }

export type EnrollmentMutationCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "duplicate"
  | "db_error"
  | "privilege"

export type EnrollmentMutationResult =
  | {
      ok: true
      message: string
      id: string
      courseSync?: CourseEnrollmentSyncResult
    }
  | { ok: false; code: EnrollmentMutationCode; message: string }

export type EnrollmentMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

async function maybeSyncCourseEnrollments(
  supabase: SupabaseClient,
  input: {
    enrollmentId: string
    status: string
    semesterId: string | null | undefined
    programId: string
  },
): Promise<CourseEnrollmentSyncResult | undefined> {
  if (input.status !== "active") return undefined
  // Always invoke sync for active enrollments. The helper skips short courses
  // and missing semester placement with an explicit skipReason / message.
  return enrollStudentInSemesterOfferings(supabase, {
    enrollmentId: input.enrollmentId,
    status: input.status,
    semesterId: input.semesterId ?? null,
    programId: input.programId,
  })
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function trimOrNull(value: string): string | null {
  const t = value.trim()
  return t.length === 0 ? null : t
}

async function resolveClient(
  deps: EnrollmentMutationDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function mapWriteError(error: {
  code?: string
  message?: string
}): EnrollmentMutationResult {
  const pg = error.code ?? ""
  const msg = (error.message ?? "").toLowerCase()
  if (pg === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
    return {
      ok: false,
      code: "duplicate",
      message:
        "This student already has a pending or active enrollment for that program and academic period.",
    }
  }
  if (pg === "23503" || msg.includes("foreign key") || msg.includes("violates")) {
    return {
      ok: false,
      code: "validation",
      message:
        "Selected student, program, academic year, or semester is invalid for this enrollment.",
    }
  }
  if (
    pg === "42501" ||
    msg.includes("permission denied") ||
    msg.includes("privilege")
  ) {
    return {
      ok: false,
      code: "privilege",
      message:
        "Enrollment writes are not granted for this environment yet. Apply the enrollments admin write grants migration locally, then retry.",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: "The enrollment could not be saved. Please try again.",
  }
}

function validateDate(raw: string): string | null | undefined {
  const t = raw.trim()
  if (!t) return null
  if (!DATE_RE.test(t)) return undefined
  const d = new Date(`${t}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return undefined
  if (d.toISOString().slice(0, 10) !== t) return undefined
  return t
}

type Placement = {
  programId: string
  academicYearId: string | null
  semesterId: string | null
  status: "pending" | "active" | "suspended" | "completed" | "withdrawn" | "cancelled"
  enrollmentDate: string
  isShortCourse: boolean
}

async function resolvePlacement(
  supabase: SupabaseClient,
  formData: FormData,
  requireStudent: boolean,
): Promise<
  | { ok: true; studentUserId: string | null; fields: Placement }
  | { ok: false; result: EnrollmentMutationResult }
> {
  const studentUserId = str(formData, "studentUserId").trim()
  const programId = str(formData, "programId").trim()
  const academicYearId = trimOrNull(str(formData, "academicYearId"))
  const semesterId = trimOrNull(str(formData, "semesterId"))
  const status = toDbEnrollmentStatus(str(formData, "status"))
  const enrollmentDate = validateDate(str(formData, "enrollmentDate"))

  if (requireStudent && !studentUserId) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Select an existing student.",
      },
    }
  }
  if (!programId) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Program is required.",
      },
    }
  }
  if (!status) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message:
          "Status must be Pending, Active, Completed, Rejected, Suspended, or Withdrawn.",
      },
    }
  }
  if (enrollmentDate === undefined) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Enrollment date must be a valid YYYY-MM-DD value.",
      },
    }
  }

  const { data: program, error: programError } = await supabase
    .from("programs")
    .select("id, program_type")
    .eq("id", programId)
    .maybeSingle()

  if (programError) {
    return { ok: false, result: mapWriteError(programError) }
  }
  if (!program) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Selected program is invalid.",
      },
    }
  }

  const isShortCourse = program.program_type === "short_course"

  if (isShortCourse) {
    if (academicYearId || semesterId) {
      return {
        ok: false,
        result: {
          ok: false,
          code: "validation",
          message: "Short course enrollments must not include academic year or semester.",
        },
      }
    }
  } else {
    if (!academicYearId) {
      return {
        ok: false,
        result: {
          ok: false,
          code: "validation",
          message: "Academic year is required for Bachelor and Diploma enrollments.",
        },
      }
    }
    if (semesterId && !academicYearId) {
      return {
        ok: false,
        result: {
          ok: false,
          code: "validation",
          message: "Semester requires an academic year.",
        },
      }
    }
  }

  const dateValue = enrollmentDate ?? eatTodayIsoDate()

  return {
    ok: true,
    studentUserId: studentUserId || null,
    fields: {
      programId,
      academicYearId: isShortCourse ? null : academicYearId,
      semesterId: isShortCourse ? null : semesterId,
      status,
      enrollmentDate: dateValue,
      isShortCourse,
    },
  }
}

export async function runCreateEnrollment(
  formData: FormData,
  deps: EnrollmentMutationDeps = {},
): Promise<EnrollmentMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  try {
    const supabase = await resolveClient(deps)
    const resolved = await resolvePlacement(supabase, formData, true)
    if (!resolved.ok) return resolved.result

    const { studentUserId, fields } = resolved
    const completedAt =
      fields.status === "completed" ? new Date().toISOString() : null

    const { data, error } = await supabase
      .from("enrollments")
      .insert({
        student_id: studentUserId,
        program_id: fields.programId,
        academic_year_id: fields.academicYearId,
        semester_id: fields.semesterId,
        status: fields.status,
        enrollment_date: fields.enrollmentDate,
        completed_at: completedAt,
      })
      .select("id")
      .maybeSingle()

    if (error) return mapWriteError(error)
    if (!data?.id) {
      return {
        ok: false,
        code: "db_error",
        message: "The enrollment could not be saved.",
      }
    }

    const enrollmentId = data.id as string
    const courseSync = await maybeSyncCourseEnrollments(supabase, {
      enrollmentId,
      status: fields.status,
      semesterId: fields.semesterId,
      programId: fields.programId,
    })
    const baseMessage = "Enrollment created successfully."
    return {
      ok: true,
      id: enrollmentId,
      message: courseSync
        ? appendCourseSyncMessage(baseMessage, courseSync)
        : baseMessage,
      courseSync,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The enrollment could not be saved.",
    }
  }
}

export async function runUpdateEnrollment(
  formData: FormData,
  deps: EnrollmentMutationDeps = {},
): Promise<EnrollmentMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const id = str(formData, "id").trim()
  if (!id) {
    return {
      ok: false,
      code: "validation",
      message: "Enrollment id is required.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data: existing, error: lookupError } = await supabase
      .from("enrollments")
      .select("id, student_id, program_id, academic_year_id, semester_id, status")
      .eq("id", id)
      .maybeSingle()

    if (lookupError) return mapWriteError(lookupError)
    if (!existing) {
      return { ok: false, code: "not_found", message: "Enrollment not found." }
    }

    // Keep student immutable; program/year/semester/status may change unless a
    // registered admission links this enrollment (DB trigger also enforces).
    if (!formData.get("studentUserId")) {
      formData.set("studentUserId", String(existing.student_id))
    }

    const resolved = await resolvePlacement(supabase, formData, false)
    if (!resolved.ok) return resolved.result
    const { fields } = resolved

    const { canChangeEnrollmentPlacement } = await import(
      "@/lib/admin/student-registration/integrity"
    )
    const { data: linkedRegistered } = await supabase
      .from("admission_records")
      .select("id")
      .eq("enrollment_id", id)
      .eq("status", "registered")
      .limit(1)
      .maybeSingle()

    const placementGuard = canChangeEnrollmentPlacement({
      hasRegisteredAdmission: Boolean(linkedRegistered?.id),
      change: {
        studentIdChanged: false,
        programIdChanged:
          String((existing as { program_id?: string }).program_id ?? "") !==
          fields.programId,
        academicYearIdChanged:
          String(
            (existing as { academic_year_id?: string | null }).academic_year_id ??
              "",
          ) !== String(fields.academicYearId ?? ""),
        semesterIdChanged:
          String(
            (existing as { semester_id?: string | null }).semester_id ?? "",
          ) !== String(fields.semesterId ?? ""),
      },
    })
    if (!placementGuard.ok) {
      return {
        ok: false,
        code: "validation",
        message: placementGuard.message,
      }
    }

    const prevStatus = String(existing.status)
    const completedAt =
      fields.status === "completed"
        ? prevStatus === "completed"
          ? undefined
          : new Date().toISOString()
        : null

    const payload: Record<string, unknown> = {
      program_id: fields.programId,
      academic_year_id: fields.academicYearId,
      semester_id: fields.semesterId,
      status: fields.status,
      enrollment_date: fields.enrollmentDate,
    }
    if (completedAt !== undefined) {
      payload.completed_at = completedAt
    }

    const { error, count } = await supabase
      .from("enrollments")
      .update(payload, { count: "exact" })
      .eq("id", id)

    if (error) return mapWriteError(error)
    if (count === 0) {
      return { ok: false, code: "not_found", message: "Enrollment not found." }
    }

    const courseSync = await maybeSyncCourseEnrollments(supabase, {
      enrollmentId: id,
      status: fields.status,
      semesterId: fields.semesterId,
      programId: fields.programId,
    })
    const baseMessage = "Enrollment updated successfully."
    return {
      ok: true,
      id,
      message: courseSync
        ? appendCourseSyncMessage(baseMessage, courseSync)
        : baseMessage,
      courseSync,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The enrollment could not be saved.",
    }
  }
}

/** Convenience status transitions used by list/detail actions. */
export async function runSetEnrollmentStatus(
  formData: FormData,
  deps: EnrollmentMutationDeps = {},
): Promise<EnrollmentMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const id = str(formData, "id").trim()
  const status = toDbEnrollmentStatus(str(formData, "status"))
  if (!id) {
    return {
      ok: false,
      code: "validation",
      message: "Enrollment id is required.",
    }
  }
  if (!status) {
    return {
      ok: false,
      code: "validation",
      message: "A valid status is required.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data: existing, error: lookupError } = await supabase
      .from("enrollments")
      .select(
        "id, student_id, program_id, academic_year_id, semester_id, enrollment_date, status",
      )
      .eq("id", id)
      .maybeSingle()

    if (lookupError) return mapWriteError(lookupError)
    if (!existing) {
      return { ok: false, code: "not_found", message: "Enrollment not found." }
    }

    const payload: Record<string, unknown> = { status }
    if (status === "completed" && existing.status !== "completed") {
      payload.completed_at = new Date().toISOString()
    }
    if (status !== "completed") {
      payload.completed_at = null
    }

    const { error, count } = await supabase
      .from("enrollments")
      .update(payload, { count: "exact" })
      .eq("id", id)

    if (error) return mapWriteError(error)
    if (count === 0) {
      return { ok: false, code: "not_found", message: "Enrollment not found." }
    }

    const label =
      status === "active"
        ? "Enrollment activated successfully."
        : status === "cancelled"
          ? "Enrollment rejected successfully."
          : status === "completed"
            ? "Enrollment marked completed."
            : "Enrollment status updated successfully."

    const semesterId =
      existing.semester_id == null ? null : String(existing.semester_id)
    const courseSync = await maybeSyncCourseEnrollments(supabase, {
      enrollmentId: id,
      status,
      semesterId,
      programId: String(existing.program_id ?? ""),
    })

    return {
      ok: true,
      id,
      message: courseSync ? appendCourseSyncMessage(label, courseSync) : label,
      courseSync,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The enrollment status could not be updated.",
    }
  }
}
