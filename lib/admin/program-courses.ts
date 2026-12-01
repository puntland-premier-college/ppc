/**
 * Server-only program curriculum (program_courses) reads.
 */

import { createClient } from "@/lib/supabase/server"

export type AdminProgramCourse = {
  id: string
  programId: string
  courseId: string
  courseCode: string
  courseTitle: string
  isRequired: boolean
  sortOrder: number
}

export type AdminProgramCoursesLoadResult =
  | { ok: true; items: AdminProgramCourse[]; catalog: Array<{ id: string; code: string; title: string }> }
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

export async function listProgramCourses(
  programId: string,
): Promise<AdminProgramCoursesLoadResult> {
  const id = programId.trim()
  if (!id) {
    return { ok: false, message: "Program id is required." }
  }

  try {
    const supabase = await createClient()
    const [curriculumResult, catalogResult] = await Promise.all([
      supabase
        .from("program_courses")
        .select(
          `
          id,
          program_id,
          course_id,
          is_required,
          sort_order,
          courses!inner (
            id,
            code,
            title
          )
        `,
        )
        .eq("program_id", id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("courses")
        .select("id, code, title")
        .eq("status", "active")
        .order("code", { ascending: true }),
    ])

    if (curriculumResult.error) {
      if (isMissingRelation(curriculumResult.error)) {
        return {
          ok: false,
          unavailable: true,
          message:
            "Program curriculum is not available yet. Apply the Phase 2 program_courses migration, then retry.",
        }
      }
      return { ok: false, message: "Curriculum could not be loaded." }
    }

    const items: AdminProgramCourse[] = (curriculumResult.data ?? []).map((row) => {
      const courseRaw = (row as { courses?: unknown }).courses
      const course = Array.isArray(courseRaw) ? courseRaw[0] : courseRaw
      return {
        id: String((row as { id?: string }).id ?? ""),
        programId: String((row as { program_id?: string }).program_id ?? ""),
        courseId: String((row as { course_id?: string }).course_id ?? ""),
        courseCode: String((course as { code?: string } | null)?.code ?? ""),
        courseTitle: String((course as { title?: string } | null)?.title ?? ""),
        isRequired: Boolean((row as { is_required?: boolean }).is_required),
        sortOrder: Number((row as { sort_order?: number }).sort_order ?? 0),
      }
    })

    const assigned = new Set(items.map((item) => item.courseId))
    const catalog = (catalogResult.data ?? [])
      .map((row) => ({
        id: String(row.id),
        code: String(row.code),
        title: String(row.title),
      }))
      .filter((row) => !assigned.has(row.id))

    return { ok: true, items, catalog }
  } catch {
    return { ok: false, message: "Curriculum could not be loaded." }
  }
}
