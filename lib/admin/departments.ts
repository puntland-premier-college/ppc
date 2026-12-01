/**
 * Server-only admin department reads.
 * Call only after requirePortal("admin") / verified admin session.
 */

import { createClient } from "@/lib/supabase/server"
import { mapOrgStatus, type FacultyStatus } from "@/lib/admin/faculties"

export type AdminDepartment = {
  id: string
  code: string
  name: string
  description: string
  status: FacultyStatus
  facultyId: string
  facultyCode: string
  facultyName: string
  programCount: number
}

export type DepartmentFacultyOption = {
  id: string
  code: string
  name: string
  status: FacultyStatus
}

export type AdminDepartmentsLoadResult =
  | {
      ok: true
      departments: AdminDepartment[]
      faculties: DepartmentFacultyOption[]
    }
  | { ok: false; message: string; unavailable?: boolean }

function isMissingRelation(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false
  const msg = (error.message ?? "").toLowerCase()
  return (
    msg.includes("could not find the table") ||
    msg.includes("schema cache") ||
    msg.includes("does not exist") ||
    error.code === "42P01" ||
    error.code === "PGRST205"
  )
}

export async function listAdminDepartments(): Promise<AdminDepartmentsLoadResult> {
  try {
    const supabase = await createClient()
    const [deptResult, facultyResult, programResult] = await Promise.all([
      supabase
        .from("departments")
        .select(
          `
          id,
          code,
          name,
          description,
          status,
          faculty_id,
          faculties (
            id,
            code,
            name
          )
        `,
        )
        .order("code", { ascending: true }),
      supabase
        .from("faculties")
        .select("id, code, name, status")
        .order("code", { ascending: true }),
      supabase.from("programs").select("department_id"),
    ])

    if (deptResult.error) {
      if (isMissingRelation(deptResult.error)) {
        return {
          ok: false,
          unavailable: true,
          message:
            "Department tables are not available yet. Apply the Phase 2 academic organization migrations, then retry.",
        }
      }
      return {
        ok: false,
        message: "Departments could not be loaded. Confirm you are signed in as an admin.",
      }
    }

    const programCounts = new Map<string, number>()
    if (!programResult.error && programResult.data) {
      for (const row of programResult.data as Array<{ department_id: string | null }>) {
        if (!row.department_id) continue
        programCounts.set(
          row.department_id,
          (programCounts.get(row.department_id) ?? 0) + 1,
        )
      }
    }

    const departments: AdminDepartment[] = (deptResult.data ?? []).map((row) => {
      const facultyRaw = row.faculties as
        | { id?: string; code?: string; name?: string }
        | { id?: string; code?: string; name?: string }[]
        | null
      const faculty = Array.isArray(facultyRaw) ? facultyRaw[0] : facultyRaw
      return {
        id: String(row.id),
        code: String(row.code),
        name: String(row.name),
        description: row.description ? String(row.description) : "",
        status: mapOrgStatus(String(row.status)),
        facultyId: String(row.faculty_id ?? faculty?.id ?? ""),
        facultyCode: String(faculty?.code ?? ""),
        facultyName: String(faculty?.name ?? ""),
        programCount: programCounts.get(String(row.id)) ?? 0,
      }
    })

    const faculties: DepartmentFacultyOption[] = (facultyResult.data ?? []).map(
      (row) => ({
        id: String(row.id),
        code: String(row.code),
        name: String(row.name),
        status: mapOrgStatus(String(row.status)),
      }),
    )

    return { ok: true, departments, faculties }
  } catch {
    return { ok: false, message: "Departments could not be loaded." }
  }
}
