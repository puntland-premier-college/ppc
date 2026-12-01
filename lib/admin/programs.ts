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
  department_id?: string | null
  departments?:
    | {
        id?: string
        code?: string
        name?: string
        faculties?:
          | { id?: string; code?: string; name?: string }
          | { id?: string; code?: string; name?: string }[]
          | null
      }
    | {
        id?: string
        code?: string
        name?: string
        faculties?:
          | { id?: string; code?: string; name?: string }
          | { id?: string; code?: string; name?: string }[]
          | null
      }[]
    | null
}

export type ProgramDepartmentOption = {
  id: string
  code: string
  name: string
  facultyId: string
  facultyCode: string
  facultyName: string
  status: "Active" | "Inactive"
}

const PROGRAM_SELECT_WITH_ORG = `
  id,
  code,
  name,
  program_type,
  description,
  duration,
  status,
  department_id,
  departments (
    id,
    code,
    name,
    faculties (
      id,
      code,
      name
    )
  )
`

const PROGRAM_SELECT_BASE =
  "id, code, name, program_type, description, duration, status"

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

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? value[0] ?? null : value
}

function mapProgramRow(
  row: ProgramRow,
  studentCount: number,
  unitCount: number,
): Program {
  const department = firstObj(row.departments)
  const faculty = firstObj(department?.faculties ?? null)
  const hasDepartment = Boolean(row.department_id && department?.name)
  return {
    id: String(row.id),
    code: row.code,
    name: row.name,
    type: mapProgramType(row.program_type),
    department: hasDepartment ? String(department?.name) : "Unassigned",
    departmentId: row.department_id ? String(row.department_id) : null,
    departmentCode: department?.code ? String(department.code) : null,
    facultyId: faculty?.id ? String(faculty.id) : null,
    facultyCode: faculty?.code ? String(faculty.code) : null,
    facultyName: faculty?.name ? String(faculty.name) : null,
    duration: row.duration?.trim() || "—",
    students: studentCount,
    units: unitCount,
    status: mapProgramStatus(row.status),
    description: row.description?.trim() || undefined,
  }
}

function isMissingDepartmentColumn(error: {
  message?: string
  code?: string
} | null): boolean {
  if (!error) return false
  const msg = (error.message ?? "").toLowerCase()
  return (
    msg.includes("department_id") ||
    msg.includes("departments") ||
    msg.includes("schema cache") ||
    error.code === "PGRST204" ||
    error.code === "42703"
  )
}

export async function listProgramDepartmentOptions(): Promise<
  ProgramDepartmentOption[]
> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("departments")
      .select(
        `
        id,
        code,
        name,
        status,
        faculty_id,
        faculties (
          id,
          code,
          name
        )
      `,
      )
      .eq("status", "active")
      .order("code", { ascending: true })
    if (error || !data) return []
    return data.map((row) => {
      const faculty = firstObj(
        row.faculties as
          | { id?: string; code?: string; name?: string }
          | { id?: string; code?: string; name?: string }[]
          | null,
      )
      return {
        id: String(row.id),
        code: String(row.code),
        name: String(row.name),
        facultyId: String(row.faculty_id ?? faculty?.id ?? ""),
        facultyCode: String(faculty?.code ?? ""),
        facultyName: String(faculty?.name ?? ""),
        status: row.status === "active" ? "Active" : "Inactive",
      }
    })
  } catch {
    return []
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
 * course_offerings.program_id (academic_years is global).
 */
async function loadCourseCounts(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  const { data, error } = await supabase.from("course_offerings").select(
    `
      course_id,
      program_id
    `,
  )
  if (error || !data) return counts

  const seen = new Map<string, Set<string>>()
  for (const row of data as Array<{
    course_id: string
    program_id: string | null
  }>) {
    const programId = row.program_id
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
    let data: ProgramRow[] | null = null
    const withOrg = await supabase
      .from("programs")
      .select(PROGRAM_SELECT_WITH_ORG)
      .order("code", { ascending: true })

    if (withOrg.error && isMissingDepartmentColumn(withOrg.error)) {
      const fallback = await supabase
        .from("programs")
        .select(PROGRAM_SELECT_BASE)
        .order("code", { ascending: true })
      if (fallback.error) {
        return {
          ok: false,
          message:
            "Program records could not be loaded. Confirm you are signed in as an admin.",
        }
      }
      data = (fallback.data ?? []) as ProgramRow[]
    } else if (withOrg.error) {
      return {
        ok: false,
        message:
          "Program records could not be loaded. Confirm you are signed in as an admin.",
      }
    } else {
      data = (withOrg.data ?? []) as ProgramRow[]
    }

    const [enrollmentRows, courseCounts] = await Promise.all([
      loadEnrollmentRows(supabase),
      loadCourseCounts(supabase),
    ])
    const enrollmentCounts = countEnrolledStudents(enrollmentRows)

    const programs = (data ?? []).map((row) =>
      mapProgramRow(
        row,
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
    let data: ProgramRow | null = null
    const withOrg = await supabase
      .from("programs")
      .select(PROGRAM_SELECT_WITH_ORG)
      .eq("code", normalized)
      .maybeSingle()

    if (withOrg.error && isMissingDepartmentColumn(withOrg.error)) {
      const fallback = await supabase
        .from("programs")
        .select(PROGRAM_SELECT_BASE)
        .eq("code", normalized)
        .maybeSingle()
      if (fallback.error) {
        return { ok: false, message: "Program record could not be loaded." }
      }
      data = (fallback.data as ProgramRow | null) ?? null
    } else if (withOrg.error) {
      return { ok: false, message: "Program record could not be loaded." }
    } else {
      data = (withOrg.data as ProgramRow | null) ?? null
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
        data,
        enrollmentCounts.get(data.id) ?? 0,
        courseCounts.get(data.id) ?? 0,
      ),
      enrollment,
    }
  } catch {
    return { ok: false, message: "Program record could not be loaded." }
  }
}
