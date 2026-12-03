/**
 * Enrollment actions on the student profile page (replaces the old Admin → Enrollments page).
 *
 * Both reuse the tested enrollment mutations, so validation, RLS, the
 * one-active-enrollment-per-semester rule and course-offering sync all still apply.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  runCreateEnrollment,
  runSetEnrollmentStatus,
  type EnrollmentMutationDeps,
  type EnrollmentMutationResult,
} from "@/lib/admin/enrollment-mutations"
import { authorizeAdminCaller } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"
import { eatTodayIsoDate } from "@/lib/timezone/somalia"

export const ENROLLMENT_STATUS_CHOICES = ["Active", "Suspended", "Completed", "Withdrawn"] as const
export type EnrollmentStatusChoice = (typeof ENROLLMENT_STATUS_CHOICES)[number]

type Deps = EnrollmentMutationDeps

function form(values: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.set(key, value)
  return data
}

export async function changeEnrollmentStatus(
  enrollmentId: string,
  status: string,
  deps: Deps = {},
): Promise<EnrollmentMutationResult> {
  if (!(ENROLLMENT_STATUS_CHOICES as readonly string[]).includes(status)) {
    return { ok: false, code: "validation", message: "Choose Active, Suspended, Completed, or Withdrawn." }
  }
  return runSetEnrollmentStatus(form({ id: enrollmentId, status }), deps)
}

/**
 * Starts the student in a new semester: creates an Active enrollment there,
 * then marks the previous enrollment Completed. If the new enrollment cannot be
 * created, nothing changes.
 */
export async function moveToSemester(
  input: { enrollmentId: string; semesterId: string },
  deps: Deps = {},
): Promise<EnrollmentMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) return { ok: false, code: "forbidden", message: authz.message }

  const supabase: SupabaseClient = await (deps.createSessionClient ?? createClient)()
  const [{ data: current }, { data: target }] = await Promise.all([
    supabase
      .from("enrollments")
      .select("id, student_id, program_id, semester_id, status")
      .eq("id", input.enrollmentId)
      .maybeSingle(),
    supabase.from("semesters").select("id, academic_year_id, name").eq("id", input.semesterId).maybeSingle(),
  ])
  if (!current) return { ok: false, code: "not_found", message: "Current enrollment not found." }
  if (!target) return { ok: false, code: "validation", message: "Choose a valid semester." }
  if (current.semester_id === target.id) {
    return { ok: false, code: "validation", message: "The student is already enrolled in that semester." }
  }

  const created = await runCreateEnrollment(
    form({
      studentUserId: String(current.student_id),
      programId: String(current.program_id),
      academicYearId: String(target.academic_year_id),
      semesterId: String(target.id),
      status: "Active",
      enrollmentDate: eatTodayIsoDate(),
    }),
    deps,
  )
  if (!created.ok) return created

  // Close the previous semester. Already-finished enrollments are left as they are.
  if (current.status === "active" || current.status === "pending") {
    const closed = await runSetEnrollmentStatus(form({ id: String(current.id), status: "Completed" }), deps)
    if (!closed.ok) {
      return {
        ok: false,
        code: closed.code,
        message: `The student was enrolled in ${target.name}, but the previous enrollment could not be marked Completed: ${closed.message}`,
      }
    }
  }

  return {
    ...created,
    message: `Moved to ${target.name}. ${created.message.replace("Enrollment created successfully.", "New enrollment created; the previous one is marked Completed.")}`.trim(),
  }
}
