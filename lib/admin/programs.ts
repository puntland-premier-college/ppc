/**
 * Server-only admin program reads.
 * Call only after requirePortal("admin") / verified admin session.
 * Never import from Client Components.
 */

import { createClient } from "@/lib/supabase/server"
import type { Program, ProgramStatus, ProgramType } from "@/types"

export type ProgramEnrollmentBreakdown = {
  total: number
  active: number
  completed: number
  pending: number
}

export type AdminProgramsLoadResult =
  | { ok: true; programs: Program[] }
  | { ok: false; message: string }

export type AdminProgramLoadResult =
  | {
      ok: true
      program: Program
      enrollment: ProgramEnrollmentBreakdown
    }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

type ProgramRow = {
  id: string
  code: string
  name: string
  program_type: string
  description: string | null
  duration: string | null
  status: string
}

export function mapProgramType(db: string): ProgramType {
  switch (db) {
    case "bachelor":
      return "Bachelor Degree"
    case "diploma":
      return "Diploma"
    case "short_course":
      return "Short Course"
    default:
      return "Short Course"
  }
}

export function mapProgramStatus(db: string): ProgramStatus {
  switch (db) {
    case "active":
      return "Active"
    case "archived":
      return "Archived"
    case "inactive":
      return "Draft"
    default:
      return "Draft"
  }
}

export function toDbProgramType(ui: string): "bachelor" | "diploma" | "short_course" | null {
  const n = ui.trim().toLowerCase()
  if (n === "bachelor" || n === "bachelor degree") return "bachelor"
  if (n === "diploma") return "diploma"
  if (n === "short course" || n === "short_course") return "short_course"
  return null
}

export function toDbProgramStatus(ui: string): "active" | "inactive" | "archived" | null {
  const n = ui.trim().toLowerCase()
  if (n === "active") return "active"
  if (n === "archived") return "archived"
  if (n === "draft" || n === "inactive" || n === "pending") return "inactive"
  return null
}

function mapProgramRow(
  row: ProgramRow,
  studentCount: number,
  unitCount: number,
): Program {
  return {
    code: row.code,
    name: row.name,
    type: mapProgramType(row.program_type),
    // No department column in public.programs — keep UI slot empty.
    department: "—",
    duration: row.duration?.trim() || "—",
    students: studentCount,
    units: unitCount,
    status: mapProgramStatus(row.status),
    description: row.description?.trim() || undefined,
  }
}

async function loadEnrollmentRows(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Array<{ program_id: string; status: string }>> {
  const { data, error } = await supabase
    .from("enrollments")
    .select("program_id, status")
  if (error || !data) return []
  return data as Array<{ program_id: string; status: string }>
}

function countEnrolledStudents(
  rows: Array<{ program_id: string; status: string }>,
): Map<string, number> {
  const counts = new Map<string, number>()
  for (const row of rows) {
    if (row.status !== "active" && row.status !== "pending") continue
    counts.set(row.program_id, (counts.get(row.program_id) ?? 0) + 1)
  }
  return counts
}

function enrollmentBreakdownForProgram(
  rows: Array<{ program_id: string; status: string }>,
  programId: string,
): ProgramEnrollmentBreakdown {
  let active = 0
  let completed = 0
  let pending = 0
  let total = 0
  for (const row of rows) {
    if (row.program_id !== programId) continue
    total += 1
    if (row.status === "active") active += 1
    else if (row.status === "completed") completed += 1
    else if (row.status === "pending") pending += 1
  }
  return { total, active, completed, pending }
}

/**
 * Distinct courses offered under each program via
 * course_offerings → semesters → academic_years.
 */
async function loadCourseCounts(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  const { data, error } = await supabase.from("course_offerings").select(
    `
      course_id,
      semesters!inner (
        academic_years!inner (
          program_id
        )
      )
    `,
  )
  if (error || !data) return counts

  const seen = new Map<string, Set<string>>()
  for (const row of data as Array<{
    course_id: string
    semesters:
      | { academic_years: { program_id: string } | { program_id: string }[] }
      | { academic_years: { program_id: string } | { program_id: string }[] }[]
      | null
  }>) {
    const semester = Array.isArray(row.semesters)
      ? row.semesters[0]
      : row.semesters
    const year = semester
      ? Array.isArray(semester.academic_years)
        ? semester.academic_years[0]
        : semester.academic_years
      : null
    const programId = year?.program_id
    if (!programId || !row.course_id) continue
    let set = seen.get(programId)
    if (!set) {
      set = new Set()
      seen.set(programId, set)
    }
    set.add(row.course_id)
  }
  for (const [programId, set] of seen) {
    counts.set(programId, set.size)
  }
  return counts
}

export async function listAdminPrograms(): Promise<AdminProgramsLoadResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("programs")
      .select("id, code, name, program_type, description, duration, status")
      .order("code", { ascending: true })

    if (error) {
      return {
        ok: false,
        message:
          "Program records could not be loaded. Confirm you are signed in as an admin.",
      }
    }

    const [enrollmentRows, courseCounts] = await Promise.all([
      loadEnrollmentRows(supabase),
      loadCourseCounts(supabase),
    ])
    const enrollmentCounts = countEnrolledStudents(enrollmentRows)

    const programs = (data ?? []).map((row) =>
      mapProgramRow(
        row as ProgramRow,
        enrollmentCounts.get(row.id) ?? 0,
        courseCounts.get(row.id) ?? 0,
      ),
    )

    return { ok: true, programs }
  } catch {
    return { ok: false, message: "Program records could not be loaded." }
  }
}

export async function getAdminProgramByCode(
  programCode: string,
): Promise<AdminProgramLoadResult> {
  const normalized = programCode.trim().toUpperCase()
  if (!normalized) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("programs")
      .select("id, code, name, program_type, description, duration, status")
      .eq("code", normalized)
      .maybeSingle()

    if (error) {
      return { ok: false, message: "Program record could not be loaded." }
    }
    if (!data) return { ok: false, notFound: true }

    const [enrollmentRows, courseCounts] = await Promise.all([
      loadEnrollmentRows(supabase),
      loadCourseCounts(supabase),
    ])
    const enrollmentCounts = countEnrolledStudents(enrollmentRows)
    const enrollment = enrollmentBreakdownForProgram(enrollmentRows, data.id)

    return {
      ok: true,
      program: mapProgramRow(
        data as ProgramRow,
        enrollmentCounts.get(data.id) ?? 0,
        courseCounts.get(data.id) ?? 0,
      ),
      enrollment,
    }
  } catch {
    return { ok: false, message: "Program record could not be loaded." }
  }
}
