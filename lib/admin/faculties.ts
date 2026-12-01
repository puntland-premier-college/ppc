/**
 * Server-only admin faculty reads.
 * Call only after requirePortal("admin") / verified admin session.
 */

import { createClient } from "@/lib/supabase/server"

export type FacultyStatus = "Active" | "Inactive"

export type AdminFaculty = {
  id: string
  code: string
  name: string
  description: string
  status: FacultyStatus
  departmentCount: number
}

export type AdminFacultiesLoadResult =
  | { ok: true; faculties: AdminFaculty[] }
  | { ok: false; message: string; unavailable?: boolean }

export type AdminFacultyLoadResult =
  | {
      ok: true
      faculty: AdminFaculty
      departments: Array<{
        id: string
        code: string
        name: string
        status: FacultyStatus
      }>
    }
  | { ok: false; notFound: true }
  | { ok: false; message: string; unavailable?: boolean }

export function mapOrgStatus(db: string): FacultyStatus {
  return db === "active" ? "Active" : "Inactive"
}

export function toDbOrgStatus(ui: string): "active" | "inactive" | null {
  const n = ui.trim().toLowerCase()
  if (n === "active") return "active"
  if (n === "inactive" || n === "draft") return "inactive"
  return null
}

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

export async function listAdminFaculties(): Promise<AdminFacultiesLoadResult> {
  try {
    const supabase = await createClient()
    const [facultiesResult, deptResult] = await Promise.all([
      supabase
        .from("faculties")
        .select("id, code, name, description, status")
        .order("code", { ascending: true }),
      supabase.from("departments").select("faculty_id"),
    ])

    if (facultiesResult.error) {
      if (isMissingRelation(facultiesResult.error)) {
        return {
          ok: false,
          unavailable: true,
          message:
            "Faculty tables are not available yet. Apply the Phase 2 academic organization migrations, then retry.",
        }
      }
      return {
        ok: false,
        message: "Faculties could not be loaded. Confirm you are signed in as an admin.",
      }
    }

    const counts = new Map<string, number>()
    if (!deptResult.error && deptResult.data) {
      for (const row of deptResult.data as Array<{ faculty_id: string }>) {
        counts.set(row.faculty_id, (counts.get(row.faculty_id) ?? 0) + 1)
      }
    }

    const faculties = (facultiesResult.data ?? []).map((row) => ({
      id: String(row.id),
      code: String(row.code),
      name: String(row.name),
      description: row.description ? String(row.description) : "",
      status: mapOrgStatus(String(row.status)),
      departmentCount: counts.get(String(row.id)) ?? 0,
    }))

    return { ok: true, faculties }
  } catch {
    return { ok: false, message: "Faculties could not be loaded." }
  }
}

export async function getAdminFacultyById(
  facultyId: string,
): Promise<AdminFacultyLoadResult> {
  const id = facultyId.trim()
  if (!id) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("faculties")
      .select("id, code, name, description, status")
      .eq("id", id)
      .maybeSingle()

    if (error) {
      if (isMissingRelation(error)) {
        return {
          ok: false,
          unavailable: true,
          message:
            "Faculty tables are not available yet. Apply the Phase 2 academic organization migrations, then retry.",
        }
      }
      return { ok: false, message: "Faculty could not be loaded." }
    }
    if (!data) return { ok: false, notFound: true }

    const { data: departments } = await supabase
      .from("departments")
      .select("id, code, name, status")
      .eq("faculty_id", id)
      .order("code", { ascending: true })

    return {
      ok: true,
      faculty: {
        id: String(data.id),
        code: String(data.code),
        name: String(data.name),
        description: data.description ? String(data.description) : "",
        status: mapOrgStatus(String(data.status)),
        departmentCount: departments?.length ?? 0,
      },
      departments: (departments ?? []).map((row) => ({
        id: String(row.id),
        code: String(row.code),
        name: String(row.name),
        status: mapOrgStatus(String(row.status)),
      })),
    }
  } catch {
    return { ok: false, message: "Faculty could not be loaded." }
  }
}
