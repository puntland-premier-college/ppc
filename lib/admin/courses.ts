/**
 * Server-only admin course reads.
 * Call only after requirePortal("admin") / verified admin session.
 * Never import from Client Components.
 *
 * Catalog fields live on public.courses.
 * Program / semester / instructor come from public.course_offerings
 * (program_id → programs; semester → global academic_years; instructor_profiles).
 */

import { createClient } from "@/lib/supabase/server"
import type { Course, CourseStatus } from "@/types"

export type AdminCoursesLoadResult =
  | { ok: true; courses: Course[] }
  | { ok: false; message: string }

export type AdminCourseLoadResult =
  | { ok: true; course: Course }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

export type CourseFormOptions = {
  faculties: Array<{ id: string; code: string; name: string }>
  departments: Array<{
    id: string
    code: string
    name: string
    facultyId: string
  }>
  programs: Array<{
    id: string
    code: string
    name: string
    type: string
    departmentId: string | null
  }>
  /**
   * Global academic years (public.academic_years), listed once per program so
   * the program → year picker keeps working.
   */
  academicYears: Array<{
    id: string
    name: string
    programId: string
    programCode: string
  }>
  /** Semesters belonging to a global academic year (public.semesters). */
  semesters: Array<{
    id: string
    name: string
    semesterNumber: number
    academicYearId: string
  }>
  instructors: Array<{
    userId: string
    number: string
    name: string
    status: string
  }>
}

/** Empty options used when catalog lookups fail partially. */
export const EMPTY_COURSE_FORM_OPTIONS: CourseFormOptions = {
  faculties: [],
  departments: [],
  programs: [],
  academicYears: [],
  semesters: [],
  instructors: [],
}

export type AdminCourseFormOptionsResult =
  | { ok: true; options: CourseFormOptions }
  | { ok: false; message: string }

type CourseRow = {
  id: string
  code: string
  title: string
  description: string | null
  short_description?: string | null
  credits: number | string | null
  status: string
  level?: string | null
  course_type?: string | null
  language?: string | null
  duration_weeks?: number | string | null
  thumbnail_path?: string | null
}

export function mapCourseStatus(db: string): CourseStatus {
  switch (db) {
    case "active":
      return "Active"
    case "archived":
      return "Archived"
    case "inactive":
      return "Inactive"
    default:
      return "Inactive"
  }
}

export function toDbCourseStatus(ui: string): "active" | "inactive" | "archived" | null {
  const n = ui.trim().toLowerCase()
  if (n === "active") return "active"
  if (n === "archived") return "archived"
  if (n === "draft" || n === "inactive" || n === "pending") return "inactive"
  return null
}

type CurriculumLink = {
  programId: string
  isRequired: boolean
}

function mapProgramTypeLabel(db: string): string {
  switch (db) {
    case "bachelor":
      return "Bachelor Degree"
    case "diploma":
      return "Diploma"
    case "short_course":
      return "Short Course"
    default:
      return ""
  }
}

function offeringRank(status: string): number {
  switch (status) {
    case "active":
      return 0
    case "planned":
      return 1
    case "completed":
      return 2
    default:
      return 3
  }
}

type OfferingContext = {
  offeringId: string
  semesterId: string
  instructorUserId: string
  instructorNumber: string
  instructorName: string
  academicYearId: string
  yearName: string
  semesterName: string
  programId: string
  programCode: string
  programName: string
  programType: string
  status: string
}

async function loadPrimaryOfferings(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, OfferingContext>> {
  const byCourse = new Map<string, OfferingContext>()
  const { data, error } = await supabase.from("course_offerings").select(
    `
      id,
      course_id,
      semester_id,
      instructor_id,
      program_id,
      status,
      programs!inner (
        id,
        code,
        name,
        program_type
      ),
      semesters!inner (
        id,
        name,
        academic_year_id,
        academic_years!inner (
          id,
          name
        )
      ),
      instructor_profiles (
        user_id,
        instructor_number,
        profiles (
          full_name
        )
      )
    `,
  )
  if (error || !data) return byCourse

  for (const row of data as Array<Record<string, unknown>>) {
    const courseId = row.course_id as string
    const semester = Array.isArray(row.semesters) ? row.semesters[0] : row.semesters
    if (!semester || typeof semester !== "object") continue
    const yearRaw = (semester as { academic_years?: unknown }).academic_years
    const year = Array.isArray(yearRaw) ? yearRaw[0] : yearRaw
    if (!year || typeof year !== "object") continue
    const programRaw = row.programs
    const program = Array.isArray(programRaw) ? programRaw[0] : programRaw
    if (!program || typeof program !== "object") continue
    const instructorRaw = row.instructor_profiles
    const instructor = Array.isArray(instructorRaw) ? instructorRaw[0] : instructorRaw
    // Offerings opened automatically from the curriculum have no instructor yet.
    const hasInstructor = Boolean(instructor && typeof instructor === "object")
    const profileRaw = hasInstructor ? (instructor as { profiles?: unknown }).profiles : null
    const profile = Array.isArray(profileRaw) ? profileRaw[0] : profileRaw
    const fullName =
      profile && typeof profile === "object"
        ? String((profile as { full_name?: string }).full_name ?? "")
        : ""

    const ctx: OfferingContext = {
      offeringId: String(row.id),
      semesterId: String(row.semester_id),
      instructorUserId: row.instructor_id ? String(row.instructor_id) : "",
      instructorNumber: hasInstructor
        ? String((instructor as { instructor_number?: string }).instructor_number ?? "")
        : "",
      instructorName: fullName,
      academicYearId: String((year as { id?: string }).id ?? ""),
      yearName: String((year as { name?: string }).name ?? ""),
      semesterName: String((semester as { name?: string }).name ?? ""),
      programId: String(
        (program as { id?: string }).id ?? row.program_id ?? "",
      ),
      programCode: String((program as { code?: string }).code ?? ""),
      programName: String((program as { name?: string }).name ?? ""),
      programType: mapProgramTypeLabel(
        String((program as { program_type?: string }).program_type ?? ""),
      ),
      status: String(row.status ?? ""),
    }

    const existing = byCourse.get(courseId)
    if (!existing || offeringRank(ctx.status) < offeringRank(existing.status)) {
      byCourse.set(courseId, ctx)
    }
  }
  return byCourse
}

async function loadLessonCounts(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  const { data, error } = await supabase.from("course_modules").select(
    `
      course_id,
      lessons ( id )
    `,
  )
  if (error || !data) return counts

  for (const row of data as Array<{ course_id: string; lessons: { id: string }[] | null }>) {
    const n = Array.isArray(row.lessons) ? row.lessons.length : 0
    counts.set(row.course_id, (counts.get(row.course_id) ?? 0) + n)
  }
  return counts
}

type StudentCountRow = {
  status: string
  course_offerings: { course_id: string } | { course_id: string }[] | null
  enrollments: { student_id: string } | { student_id: string }[] | null
}

/**
 * Distinct students per catalog course among eligible course enrollments
 * (status enrolled | completed). Counts unique student_id values across
 * offerings of the same course — not raw course_enrollment rows.
 */
export function aggregateDistinctStudentCountsByCourse(
  rows: StudentCountRow[],
): Map<string, number> {
  const studentsByCourse = new Map<string, Set<string>>()

  for (const row of rows) {
    if (row.status !== "enrolled" && row.status !== "completed") continue
    const offering = Array.isArray(row.course_offerings)
      ? row.course_offerings[0]
      : row.course_offerings
    const enrollment = Array.isArray(row.enrollments)
      ? row.enrollments[0]
      : row.enrollments
    const courseId = offering?.course_id
    const studentId = enrollment?.student_id
    if (!courseId || !studentId) continue
    const set = studentsByCourse.get(courseId) ?? new Set<string>()
    set.add(studentId)
    studentsByCourse.set(courseId, set)
  }

  const counts = new Map<string, number>()
  for (const [courseId, students] of studentsByCourse) {
    counts.set(courseId, students.size)
  }
  return counts
}

async function loadStudentCounts(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, number>> {
  const { data, error } = await supabase.from("course_enrollments").select(
    `
      status,
      course_offerings!inner (
        course_id
      ),
      enrollments!inner (
        student_id
      )
    `,
  )
  if (error || !data) return new Map()
  return aggregateDistinctStudentCountsByCourse(data as StudentCountRow[])
}

function mapCourseRow(
  row: CourseRow,
  offering: OfferingContext | undefined,
  students: number,
  lessons: number,
  curriculum?: CurriculumLink,
  thumbnailUrl?: string | null,
): Course {
  const credits =
    row.credits === null || row.credits === undefined
      ? null
      : Number(row.credits)
  const durationRaw =
    row.duration_weeks === null || row.duration_weeks === undefined
      ? null
      : Number(row.duration_weeks)

  return {
    id: row.id,
    code: row.code,
    name: row.title,
    // UI Course.programId historically stores program code for filters/forms.
    programId: offering?.programCode ?? "",
    instructorId: offering?.instructorNumber ?? "",
    academicYearId: offering?.academicYearId ?? "",
    semesterId: offering?.semesterId ?? "",
    placement: offering
      ? `${offering.yearName} — ${offering.semesterName}`
      : "—",
    department: "—",
    students,
    lessons,
    assignments: 0,
    liveClasses: 0,
    progress: 0,
    status: mapCourseStatus(row.status),
    description: row.description?.trim() || undefined,
    shortDescription: row.short_description?.trim() || undefined,
    credits: Number.isFinite(credits as number) ? (credits as number) : null,
    level: row.level ?? null,
    courseType: row.course_type ?? null,
    language: row.language?.trim() || null,
    durationWeeks: Number.isFinite(durationRaw as number)
      ? (durationRaw as number)
      : null,
    thumbnailPath: row.thumbnail_path ?? null,
    thumbnailUrl: thumbnailUrl ?? null,
    curriculumProgramId: curriculum?.programId,
    curriculumRequired: curriculum?.isRequired ?? null,
    programName: offering?.programName,
    programType: offering?.programType,
    instructorName: offering?.instructorName,
    instructorUserId: offering?.instructorUserId,
    offeringId: offering?.offeringId,
  }
}

const COURSE_SELECT_COLUMNS =
  "id, code, title, description, short_description, credits, status, level, course_type, language, duration_weeks, thumbnail_path"

async function loadCurriculumByCourse(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, CurriculumLink>> {
  const map = new Map<string, CurriculumLink>()
  const { data, error } = await supabase
    .from("program_courses")
    .select("course_id, program_id, is_required, sort_order")
    .order("sort_order", { ascending: true })
  if (error || !data) return map
  for (const row of data as Array<{
    course_id: string
    program_id: string
    is_required: boolean
  }>) {
    if (map.has(row.course_id)) continue
    map.set(row.course_id, {
      programId: row.program_id,
      isRequired: Boolean(row.is_required),
    })
  }
  return map
}

export async function listAdminCourses(): Promise<AdminCoursesLoadResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("courses")
      .select(COURSE_SELECT_COLUMNS)
      .order("code", { ascending: true })

    if (error) {
      // Fallback when catalog enrichment migration is not applied yet.
      const legacy = await supabase
        .from("courses")
        .select("id, code, title, description, credits, status")
        .order("code", { ascending: true })
      if (legacy.error) {
        return {
          ok: false,
          message:
            "Course records could not be loaded. Confirm you are signed in as an admin.",
        }
      }
      const [offerings, lessonCounts, studentCounts, curriculum] = await Promise.all([
        loadPrimaryOfferings(supabase),
        loadLessonCounts(supabase),
        loadStudentCounts(supabase),
        loadCurriculumByCourse(supabase),
      ])
      return {
        ok: true,
        courses: (legacy.data ?? []).map((row) =>
          mapCourseRow(
            row as CourseRow,
            offerings.get(row.id),
            studentCounts.get(row.id) ?? 0,
            lessonCounts.get(row.id) ?? 0,
            curriculum.get(row.id),
          ),
        ),
      }
    }

    const [offerings, lessonCounts, studentCounts, curriculum] = await Promise.all([
      loadPrimaryOfferings(supabase),
      loadLessonCounts(supabase),
      loadStudentCounts(supabase),
      loadCurriculumByCourse(supabase),
    ])

    const { createCourseThumbnailSignedUrl } = await import(
      "@/lib/admin/course-storage"
    )

    const courses = await Promise.all(
      (data ?? []).map(async (row) => {
        const typed = row as CourseRow
        const thumbnailUrl = await createCourseThumbnailSignedUrl(
          typed.thumbnail_path,
        )
        return mapCourseRow(
          typed,
          offerings.get(typed.id),
          studentCounts.get(typed.id) ?? 0,
          lessonCounts.get(typed.id) ?? 0,
          curriculum.get(typed.id),
          thumbnailUrl,
        )
      }),
    )

    return { ok: true, courses }
  } catch {
    return { ok: false, message: "Course records could not be loaded." }
  }
}

export async function getAdminCourseByCode(
  courseCode: string,
): Promise<AdminCourseLoadResult> {
  const normalized = courseCode.trim().toUpperCase()
  if (!normalized) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const enriched = await supabase
      .from("courses")
      .select(COURSE_SELECT_COLUMNS)
      .eq("code", normalized)
      .maybeSingle()

    let data: CourseRow | null = null
    let error = enriched.error
    if (!error && enriched.data) {
      data = enriched.data as CourseRow
    } else {
      const legacy = await supabase
        .from("courses")
        .select("id, code, title, description, credits, status")
        .eq("code", normalized)
        .maybeSingle()
      error = legacy.error
      data = legacy.data ? (legacy.data as CourseRow) : null
    }

    if (error) {
      return { ok: false, message: "Course record could not be loaded." }
    }
    if (!data) return { ok: false, notFound: true }

    const [offerings, lessonCounts, studentCounts, curriculum] = await Promise.all([
      loadPrimaryOfferings(supabase),
      loadLessonCounts(supabase),
      loadStudentCounts(supabase),
      loadCurriculumByCourse(supabase),
    ])
    const { createCourseThumbnailSignedUrl } = await import(
      "@/lib/admin/course-storage"
    )
    const thumbnailUrl = await createCourseThumbnailSignedUrl(data.thumbnail_path)

    return {
      ok: true,
      course: mapCourseRow(
        data,
        offerings.get(data.id),
        studentCounts.get(data.id) ?? 0,
        lessonCounts.get(data.id) ?? 0,
        curriculum.get(data.id),
        thumbnailUrl,
      ),
    }
  } catch {
    return { ok: false, message: "Course record could not be loaded." }
  }
}

export async function loadCourseFormOptions(): Promise<AdminCourseFormOptionsResult> {
  try {
    const supabase = await createClient()
    const [
      facultiesRes,
      departmentsRes,
      programsRes,
      yearsRes,
      semestersRes,
      instructorsRes,
    ] = await Promise.all([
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
        .select("id, name")
        .order("name", { ascending: true }),
      supabase
        .from("semesters")
        .select("id, name, semester_number, academic_year_id"),
      supabase.from("instructor_profiles").select(
        `
          user_id,
          instructor_number,
          status,
          profiles!inner (
            full_name,
            status
          )
        `,
      ),
    ])

    if (
      programsRes.error ||
      yearsRes.error ||
      semestersRes.error ||
      instructorsRes.error
    ) {
      return {
        ok: false,
        message: "Course form options could not be loaded.",
      }
    }

    const faculties = (facultiesRes.data ?? [])
      .filter((row) => String((row as { status?: string }).status ?? "") !== "inactive")
      .map((row) => ({
        id: String((row as { id?: string }).id ?? ""),
        code: String((row as { code?: string }).code ?? ""),
        name: String((row as { name?: string }).name ?? ""),
      }))

    const departments = (departmentsRes.data ?? [])
      .filter((row) => String((row as { status?: string }).status ?? "") !== "inactive")
      .map((row) => ({
        id: String((row as { id?: string }).id ?? ""),
        code: String((row as { code?: string }).code ?? ""),
        name: String((row as { name?: string }).name ?? ""),
        facultyId: String((row as { faculty_id?: string }).faculty_id ?? ""),
      }))

    const programs = (programsRes.data ?? []).map((p) => ({
      id: p.id as string,
      code: p.code as string,
      name: p.name as string,
      type: mapProgramTypeLabel(String(p.program_type)),
      departmentId: (p as { department_id?: string | null }).department_id
        ? String((p as { department_id?: string | null }).department_id)
        : null,
    }))

    const academicYears: CourseFormOptions["academicYears"] = (
      yearsRes.data ?? []
    ).map((row) => ({
      id: String((row as { id?: string }).id ?? ""),
      name: String((row as { name?: string }).name ?? ""),
      programId: "",
      programCode: "",
    }))
    academicYears.sort((a, b) => a.name.localeCompare(b.name))

    const semesters: CourseFormOptions["semesters"] = []
    for (const row of semestersRes.data ?? []) {
      semesters.push({
        id: String((row as { id?: string }).id ?? ""),
        name: String((row as { name?: string }).name ?? ""),
        semesterNumber: Number(
          (row as { semester_number?: number }).semester_number ?? 0,
        ),
        academicYearId: String(
          (row as { academic_year_id?: string }).academic_year_id ?? "",
        ),
      })
    }
    semesters.sort((a, b) => {
      const byYear = a.academicYearId.localeCompare(b.academicYearId)
      if (byYear !== 0) return byYear
      return a.semesterNumber - b.semesterNumber
    })

    const instructors: CourseFormOptions["instructors"] = []
    for (const row of instructorsRes.data ?? []) {
      const profileRaw = (row as { profiles?: unknown }).profiles
      const profile = Array.isArray(profileRaw) ? profileRaw[0] : profileRaw
      const name =
        profile && typeof profile === "object"
          ? String((profile as { full_name?: string }).full_name ?? "")
          : ""
      const status = String((row as { status?: string }).status ?? "active")
      if (status === "suspended") continue
      instructors.push({
        userId: String((row as { user_id?: string }).user_id ?? ""),
        number: String((row as { instructor_number?: string }).instructor_number ?? ""),
        name,
        status,
      })
    }
    instructors.sort((a, b) => a.number.localeCompare(b.number))

    return {
      ok: true,
      options: {
        faculties,
        departments,
        programs,
        academicYears,
        semesters,
        instructors,
      },
    }
  } catch {
    return { ok: false, message: "Course form options could not be loaded." }
  }
}
