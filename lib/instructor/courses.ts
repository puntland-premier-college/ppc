/**
 * Server-only instructor course reads (session client + RLS).
 * Offerings where the signed-in user is the instructor.
 * Never import from Client Components. Never fall back to mock data.
 */

import { cache } from "react"

import { createClient } from "@/lib/supabase/server"
import { loadCourseLearningContent } from "@/lib/learning/content"
import { summarizeLearningContent } from "@/lib/learning/content-shared"
import type { Accent, TeachingCourse } from "@/types"

export type InstructorCoursesLoadResult =
  | { ok: true; courses: TeachingCourse[] }
  | { ok: false; message: string }

export type InstructorCourseLoadResult =
  | { ok: true; course: TeachingCourse }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

function accentForCode(code: string): Accent {
  const n = code.length % 4
  if (n === 1) return "orange"
  if (n === 2) return "gold"
  if (n === 3) return "blue"
  return "navy"
}

function mapOfferingStatus(db: string): TeachingCourse["status"] {
  switch (db) {
    case "active":
      return "Active"
    case "completed":
      return "Completed"
    case "planned":
    default:
      return "Draft"
  }
}

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

type OfferingRow = Record<string, unknown>

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function mapTeachingCourse(
  row: OfferingRow,
  lessonCount: number,
  studentCount: number,
): TeachingCourse | null {
  const course = asRecord(firstObj(row.courses))
  if (!course) return null
  const semester = asRecord(firstObj(row.semesters))
  const year = asRecord(firstObj(semester?.academic_years))
  const program = asRecord(firstObj(year?.programs))

  const code = String(course.code ?? "")
  if (!code) return null

  const yearName = year?.name ? String(year.name) : ""
  const semesterName = semester?.name ? String(semester.name) : ""
  const placement =
    yearName && semesterName
      ? `${yearName} — ${semesterName}`
      : yearName || semesterName || "—"

  const updatedAt = String(row.updated_at ?? course.updated_at ?? "")
  const updated = updatedAt
    ? new Date(updatedAt).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—"

  return {
    id: String(course.id),
    code,
    name: String(course.title ?? ""),
    programId: program?.code ? String(program.code) : "",
    programName: program?.name ? String(program.name) : undefined,
    academicYearId: year?.id ? String(year.id) : "",
    semesterId: semester?.id ? String(semester.id) : String(row.semester_id ?? ""),
    placement,
    students: studentCount,
    lessons: lessonCount,
    assignments: 0,
    completion: 0,
    status: mapOfferingStatus(String(row.status ?? "planned")),
    updated,
    accent: accentForCode(code),
    description:
      course.description == null ? undefined : String(course.description),
    offeringId: String(row.id ?? ""),
  }
}

const OFFERING_SELECT = `
  id,
  course_id,
  semester_id,
  instructor_id,
  status,
  updated_at,
  courses!inner (
    id,
    code,
    title,
    description,
    status,
    updated_at
  ),
  semesters!inner (
    id,
    name,
    academic_year_id,
    academic_years!inner (
      id,
      name,
      program_id,
      programs!inner (
        id,
        code,
        name
      )
    )
  )
`

async function countStudentsForOffering(
  supabase: Awaited<ReturnType<typeof createClient>>,
  offeringId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("course_enrollments")
    .select("id", { count: "exact", head: true })
    .eq("course_offering_id", offeringId)
    .in("status", ["enrolled", "completed"])
  if (error) return 0
  return count ?? 0
}

/** Deduped per request so nested Suspense slots can share one offerings query. */
export const listInstructorCourses = cache(
  async (): Promise<InstructorCoursesLoadResult> => {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from("course_offerings")
        .select(OFFERING_SELECT)
        .order("updated_at", { ascending: false })

      if (error) {
        return {
          ok: false,
          message:
            "Your courses could not be loaded. Confirm you are signed in as an instructor with assigned offerings.",
        }
      }

      const courses: TeachingCourse[] = []
      for (const row of data ?? []) {
        const offeringId = String((row as OfferingRow).id ?? "")
        const courseId = String((row as OfferingRow).course_id ?? "")
        const [content, students] = await Promise.all([
          loadCourseLearningContent(courseId),
          countStudentsForOffering(supabase, offeringId),
        ])
        const lessonCount = content.ok
          ? summarizeLearningContent(content.modules).lessonCount
          : 0
        const mapped = mapTeachingCourse(row as OfferingRow, lessonCount, students)
        if (mapped) courses.push(mapped)
      }

      // One card per course code (prefer active offering).
      const byCode = new Map<string, TeachingCourse>()
      for (const course of courses) {
        const existing = byCode.get(course.code)
        if (!existing) {
          byCode.set(course.code, course)
          continue
        }
        const rank = (s: TeachingCourse["status"]) =>
          s === "Active" ? 0 : s === "Draft" ? 1 : 2
        if (rank(course.status) < rank(existing.status)) {
          byCode.set(course.code, course)
        }
      }

      return {
        ok: true,
        courses: Array.from(byCode.values()).sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      }
    } catch {
      return { ok: false, message: "Your courses could not be loaded." }
    }
  },
)

export async function getInstructorCourseByCode(
  courseCode: string,
): Promise<InstructorCourseLoadResult> {
  const code = courseCode.trim().toUpperCase()
  if (!code) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const { data: catalog, error: catalogError } = await supabase
      .from("courses")
      .select("id")
      .eq("code", code)
      .maybeSingle()

    if (catalogError) {
      return { ok: false, message: "Course could not be loaded." }
    }
    if (!catalog?.id) return { ok: false, notFound: true }

    const { data, error } = await supabase
      .from("course_offerings")
      .select(OFFERING_SELECT)
      .eq("course_id", catalog.id)

    if (error) {
      return { ok: false, message: "Course could not be loaded." }
    }
    if (!data?.length) return { ok: false, notFound: true }

    const ranked = [...data].sort((a, b) => {
      const rank = (s: string) =>
        s === "active" ? 0 : s === "planned" ? 1 : s === "completed" ? 2 : 3
      return rank(String((a as OfferingRow).status)) - rank(String((b as OfferingRow).status))
    })
    const row = ranked[0] as OfferingRow
    const offeringId = String(row.id ?? "")
    const courseId = String(row.course_id ?? "")
    const [content, students] = await Promise.all([
      loadCourseLearningContent(courseId),
      countStudentsForOffering(supabase, offeringId),
    ])
    const lessonCount = content.ok
      ? summarizeLearningContent(content.modules).lessonCount
      : 0
    const mapped = mapTeachingCourse(row, lessonCount, students)
    if (!mapped) return { ok: false, notFound: true }
    return { ok: true, course: mapped }
  } catch {
    return { ok: false, message: "Course could not be loaded." }
  }
}
