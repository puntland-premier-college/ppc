import { createClient } from "@/lib/supabase/server"
import type { RegistrationFormOptions } from "@/lib/admin/student-registration/types"

export type RegistrationOptionsResult =
  | { ok: true; options: RegistrationFormOptions }
  | { ok: false; message: string }

export async function loadRegistrationFormOptions(): Promise<RegistrationOptionsResult> {
  try {
    const supabase = await createClient()
    const [facultiesRes, departmentsRes, programsRes, yearsRes, semestersRes] =
      await Promise.all([
        supabase
          .from("faculties")
          .select("id, code, name, status")
          .order("code", { ascending: true }),
        supabase
          .from("departments")
          .select("id, code, name, faculty_id, status")
          .order("code", { ascending: true }),
        supabase
          .from("programs")
          .select("id, code, name, program_type, status, department_id")
          .order("code", { ascending: true }),
        supabase
          .from("academic_years")
          .select("id, name, status")
          .order("name", { ascending: true }),
        supabase
          .from("semesters")
          .select("id, name, semester_number, academic_year_id"),
      ])

    if (
      facultiesRes.error ||
      departmentsRes.error ||
      programsRes.error ||
      yearsRes.error ||
      semestersRes.error
    ) {
      return {
        ok: false,
        message: "Registration form options could not be loaded.",
      }
    }

    const faculties = (facultiesRes.data ?? [])
      .filter((row) => String((row as { status?: string }).status ?? "") !== "inactive")
      .map((row) => ({
        id: String((row as { id?: string }).id ?? ""),
        code: String((row as { code?: string }).code ?? ""),
        name: String((row as { name?: string }).name ?? ""),
      }))
      .filter((row) => row.id)

    const departments = (departmentsRes.data ?? [])
      .filter((row) => String((row as { status?: string }).status ?? "") !== "inactive")
      .map((row) => ({
        id: String((row as { id?: string }).id ?? ""),
        code: String((row as { code?: string }).code ?? ""),
        name: String((row as { name?: string }).name ?? ""),
        facultyId: String((row as { faculty_id?: string }).faculty_id ?? ""),
      }))
      .filter((row) => row.id && row.facultyId)

    const programs = (programsRes.data ?? [])
      .filter((row) => {
        const type = String((row as { program_type?: string }).program_type ?? "")
        const status = String((row as { status?: string }).status ?? "")
        const departmentId = (row as { department_id?: string | null }).department_id
        return (
          (type === "bachelor" || type === "diploma") &&
          status === "active" &&
          Boolean(departmentId)
        )
      })
      .map((row) => ({
        id: String((row as { id?: string }).id ?? ""),
        code: String((row as { code?: string }).code ?? ""),
        name: String((row as { name?: string }).name ?? ""),
        type: String((row as { program_type?: string }).program_type) as
          | "bachelor"
          | "diploma",
        departmentId: String(
          (row as { department_id?: string | null }).department_id ?? "",
        ),
      }))
      .filter((row) => row.id && row.departmentId)

    const academicYears = (yearsRes.data ?? [])
      .map((row) => ({
        id: String((row as { id?: string }).id ?? ""),
        name: String((row as { name?: string }).name ?? ""),
        status: String((row as { status?: string }).status ?? ""),
      }))
      .filter((row) => row.id)

    const semesters = (semestersRes.data ?? [])
      .map((row) => ({
        id: String((row as { id?: string }).id ?? ""),
        name: String((row as { name?: string }).name ?? ""),
        semesterNumber: Number(
          (row as { semester_number?: number }).semester_number ?? 0,
        ),
        academicYearId: String(
          (row as { academic_year_id?: string }).academic_year_id ?? "",
        ),
      }))
      .filter((row) => row.id && row.academicYearId)
      .sort((a, b) => {
        const byYear = a.academicYearId.localeCompare(b.academicYearId)
        if (byYear !== 0) return byYear
        return a.semesterNumber - b.semesterNumber
      })

    return {
      ok: true,
      options: { faculties, departments, programs, academicYears, semesters },
    }
  } catch {
    return {
      ok: false,
      message: "Registration form options could not be loaded.",
    }
  }
}
