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

/**
 * Enrolls a student who has no current enrollment in a programme + semester. The database then
 * opens that semester's curriculum courses for the student (sync_program_semester).
 */
export async function enrollInProgram(
  input: { studentUserId: string; programId: string; semesterId: string },
  deps: Deps = {},
): Promise<EnrollmentMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) return { ok: false, code: "forbidden", message: authz.message }
  if (!input.programId) return { ok: false, code: "validation", message: "Choose a program." }
  if (!input.semesterId) return { ok: false, code: "validation", message: "Choose a semester." }

  const supabase: SupabaseClient = await (deps.createSessionClient ?? createClient)()
  const { data: target } = await supabase
    .from("semesters")
    .select("id, academic_year_id, name")
    .eq("id", input.semesterId)
    .maybeSingle()
  if (!target) return { ok: false, code: "validation", message: "Choose a valid semester." }

  const created = await runCreateEnrollment(
    form({
      studentUserId: input.studentUserId,
      programId: input.programId,
      academicYearId: String(target.academic_year_id),
      semesterId: String(target.id),
      status: "Active",
      enrollmentDate: eatTodayIsoDate(),
    }),
    deps,
  )
  if (!created.ok) return created
  return { ...created, message: `Enrolled in ${target.name}. The semester's courses are now open for the student.` }
}

export type PromotionOutcome = {
  enrollmentId: string
  ok: boolean
  message: string
}

export type PromotionResult =
  | { ok: true; promoted: number; failed: number; outcomes: PromotionOutcome[]; message: string }
  | { ok: false; code: string; message: string }

/**
 * Moves many students of one programme + semester to the next semester at once. Each student goes
 * through moveToSemester (new Active enrollment, previous one Completed, the new semester's
 * curriculum courses open automatically). One student failing does not stop the others.
 */
export async function promoteStudents(
  input: { programId: string; fromSemesterId: string; toSemesterId: string; enrollmentIds: string[] },
  deps: Deps = {},
): Promise<PromotionResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) return { ok: false, code: "forbidden", message: authz.message }

  const ids = [...new Set(input.enrollmentIds.map((id) => id.trim()).filter(Boolean))]
  if (!ids.length) return { ok: false, code: "validation", message: "Select at least one student." }
  if (!input.toSemesterId) return { ok: false, code: "validation", message: "Choose the semester to move to." }
  if (input.toSemesterId === input.fromSemesterId) {
    return { ok: false, code: "validation", message: "Choose a different semester to move the students to." }
  }

  // Only active enrollments of this programme in the source semester can be promoted from here.
  const supabase: SupabaseClient = await (deps.createSessionClient ?? createClient)()
  const { data: rows, error } = await supabase
    .from("enrollments")
    .select("id")
    .in("id", ids)
    .eq("program_id", input.programId)
    .eq("semester_id", input.fromSemesterId)
    .eq("status", "active")
  if (error) return { ok: false, code: "db_error", message: "The students could not be loaded." }
  const eligible = new Set(((rows ?? []) as Array<{ id: string }>).map((r) => String(r.id)))

  const outcomes: PromotionOutcome[] = []
  for (const enrollmentId of ids) {
    if (!eligible.has(enrollmentId)) {
      outcomes.push({ enrollmentId, ok: false, message: "Not an active enrollment of this program in this semester." })
      continue
    }
    const result = await moveToSemester({ enrollmentId, semesterId: input.toSemesterId }, deps)
    outcomes.push({ enrollmentId, ok: result.ok, message: result.message })
  }

  const promoted = outcomes.filter((o) => o.ok).length
  const failed = outcomes.length - promoted
  return {
    ok: true,
    promoted,
    failed,
    outcomes,
    message:
      failed === 0
        ? `${promoted} student${promoted === 1 ? "" : "s"} moved to the next semester.`
        : `${promoted} moved, ${failed} not moved. See the list for reasons.`,
  }
}
