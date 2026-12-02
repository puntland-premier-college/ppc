/**
 * Student-facing learning reads (session client + RLS).
 * Course access requires course_enrollments — never program enrollment alone.
 * Unpublished lessons are filtered by RLS; this layer also drops unpublished as defense in depth.
 * Never import from Client Components. Never use service_role. Never fall back to mock data.
 */

import { loadCourseLearningContent } from "@/lib/learning/content"
import { PPC_STORAGE_BUCKET } from "@/lib/assignments/storage-config"
import { createClient } from "@/lib/supabase/server"
import type {
  Accent,
  LearningLesson,
  LearningModule,
  StudentCourseOutline,
  StudentLearningCourse,
  StudentLessonDetail,
  StudentLessonNavItem,
  StudentLessonProgress,
} from "@/types"

export type StudentCoursesLoadResult =
  | { ok: true; courses: StudentLearningCourse[] }
  | { ok: false; message: string }

export type StudentCourseOutlineResult =
  | { ok: true; outline: StudentCourseOutline }
  | { ok: false; notFound: true }
  | { ok: false; message: string; emptyEnrollment?: boolean }

export type StudentLessonDetailResult =
  | { ok: true; detail: StudentLessonDetail }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function accentForCode(code: string): Accent {
  const n = code.length % 4
  if (n === 1) return "orange"
  if (n === 2) return "gold"
  if (n === 3) return "blue"
  return "navy"
}

function lessonHref(courseCode: string, lessonId: string): string {
  return `/student/courses/${encodeURIComponent(courseCode)}/lessons/${encodeURIComponent(lessonId)}`
}

/** Keep published lessons; drop modules that have none (RLS already hides drafts). */
export function filterPublishedModules(modules: LearningModule[]): LearningModule[] {
  return modules
    .map((mod) => ({
      ...mod,
      lessons: mod.lessons.filter((lesson) => lesson.isPublished),
    }))
    .filter((mod) => mod.lessons.length > 0)
}

export function buildLessonNav(
  courseCode: string,
  modules: LearningModule[],
): StudentLessonNavItem[] {
  const published = filterPublishedModules(modules)
  const items: StudentLessonNavItem[] = []
  for (const mod of [...published].sort((a, b) => a.sortOrder - b.sortOrder)) {
    for (const lesson of [...mod.lessons].sort((a, b) => a.sortOrder - b.sortOrder)) {
      if (!lesson.isPublished) continue
      items.push({
        id: lesson.id,
        title: lesson.title,
        moduleId: mod.id,
        moduleTitle: mod.title,
        moduleSortOrder: mod.sortOrder,
        lessonSortOrder: lesson.sortOrder,
        lessonType: lesson.lessonType,
        href: lessonHref(courseCode, lesson.id),
      })
    }
  }
  return items
}

export function computeProgressPercent(
  publishedCount: number,
  completedCount: number,
): number | null {
  if (publishedCount <= 0) return null
  return Math.round((completedCount / publishedCount) * 100)
}

export function selectContinueLesson(
  nav: StudentLessonNavItem[],
  progressByLesson: Map<string, StudentLessonProgress>,
): StudentLessonNavItem | null {
  if (!nav.length) return null

  const incomplete = nav.filter((item) => {
    const progress = progressByLesson.get(item.id)
    return !progress || progress.status !== "completed"
  })
  if (!incomplete.length) return null

  let best: StudentLessonNavItem | null = null
  let bestAccessed = ""
  for (const item of incomplete) {
    const accessed = progressByLesson.get(item.id)?.lastAccessedAt
    if (accessed && (!bestAccessed || accessed > bestAccessed)) {
      best = item
      bestAccessed = accessed
    }
  }
  return best ?? incomplete[0] ?? null
}

function mapProgressRow(row: Record<string, unknown>): StudentLessonProgress | null {
  const lessonId = String(row.lesson_id ?? "")
  if (!lessonId) return null
  const statusRaw = String(row.status ?? "not_started")
  const status: StudentLessonProgress["status"] =
    statusRaw === "completed" || statusRaw === "in_progress"
      ? statusRaw
      : "not_started"
  return {
    lessonId,
    status,
    progressPercent: Number(row.progress_percent ?? 0),
    lastAccessedAt: row.last_accessed_at == null ? null : String(row.last_accessed_at),
    completedAt: row.completed_at == null ? null : String(row.completed_at),
  }
}

async function loadProgressForLessons(
  lessonIds: string[],
): Promise<Map<string, StudentLessonProgress>> {
  const map = new Map<string, StudentLessonProgress>()
  if (!lessonIds.length) return map
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("lesson_progress")
      .select(
        "lesson_id, status, progress_percent, last_accessed_at, completed_at",
      )
      .in("lesson_id", lessonIds)

    if (error || !data) return map
    for (const row of data) {
      const mapped = mapProgressRow(row as Record<string, unknown>)
      if (mapped) map.set(mapped.lessonId, mapped)
    }
  } catch {
    return map
  }
  return map
}

const COURSE_ENROLLMENT_SELECT = `
  id,
  status,
  enrolled_at,
  enrollment_id,
  course_offering_id,
  enrollments!inner (
    id,
    status,
    program_id,
    programs (
      id,
      code,
      name
    )
  ),
  course_offerings!inner (
    id,
    status,
    course_id,
    semester_id,
    courses!inner (
      id,
      code,
      title,
      description,
      status,
      short_description,
      thumbnail_path,
      credits,
      level,
      course_type,
      language,
      duration_weeks
    ),
    semesters (
      id,
      name,
      academic_years (
        id,
        name
      )
    )
  )
`

function mapCourseEnrollmentRow(
  row: Record<string, unknown>,
): Omit<
  StudentLearningCourse,
  | "publishedLessonCount"
  | "completedLessonCount"
  | "progressPercent"
  | "continueLessonId"
  | "continueLessonTitle"
  | "continueHref"
  | "coverUrl"
  | "instructorName"
  | "instructorTitle"
  | "lastActivityAt"
> & { thumbnailPath: string | null } | null {
  const courseEnrollmentId = String(row.id ?? "")
  const enrollment = asRecord(firstObj(row.enrollments))
  const offering = asRecord(firstObj(row.course_offerings))
  const course = asRecord(firstObj(offering?.courses))
  if (!courseEnrollmentId || !enrollment || !offering || !course) return null

  const code = String(course.code ?? "")
  if (!code) return null

  const semester = asRecord(firstObj(offering.semesters))
  const year = asRecord(firstObj(semester?.academic_years))
  const program = asRecord(firstObj(enrollment.programs))
  const yearName = year?.name ? String(year.name) : ""
  const semesterName = semester?.name ? String(semester.name) : ""
  const placement =
    yearName && semesterName
      ? `${yearName} — ${semesterName}`
      : yearName || semesterName || "—"

  const ceStatus = String(row.status ?? "")
  if (ceStatus !== "enrolled" && ceStatus !== "completed") return null

  return {
    courseEnrollmentId,
    enrollmentId: String(enrollment.id ?? row.enrollment_id ?? ""),
    offeringId: String(offering.id ?? row.course_offering_id ?? ""),
    courseId: String(course.id ?? offering.course_id ?? ""),
    courseCode: code,
    title: String(course.title ?? ""),
    description: course.description == null ? null : String(course.description),
    enrollmentStatus: ceStatus,
    offeringStatus: String(offering.status ?? ""),
    programCode: program?.code ? String(program.code) : null,
    programName: program?.name ? String(program.name) : null,
    placement,
    accent: accentForCode(code),
    shortDescription: course.short_description ? String(course.short_description) : null,
    credits: course.credits == null ? null : Number(course.credits),
    level: course.level ? String(course.level) : null,
    courseType: course.course_type ? String(course.course_type) : null,
    language: course.language ? String(course.language) : null,
    durationWeeks: course.duration_weeks == null ? null : Number(course.duration_weeks),
    thumbnailPath: course.thumbnail_path ? String(course.thumbnail_path) : null,
  }
}

async function enrichCourseLearning(
  base: ReturnType<typeof mapCourseEnrollmentRow> & object,
): Promise<StudentLearningCourse | null> {
  if (!base) return null
  const content = await loadCourseLearningContent(base.courseId)
  const modules = content.ok ? filterPublishedModules(content.modules) : []
  const nav = buildLessonNav(base.courseCode, modules)
  const progressByLesson = await loadProgressForLessons(nav.map((item) => item.id))
  const completedLessonCount = nav.filter(
    (item) => progressByLesson.get(item.id)?.status === "completed",
  ).length
  const continueLesson = selectContinueLesson(nav, progressByLesson)
  let lastActivityAt: string | null = null
  for (const p of progressByLesson.values()) {
    if (p.lastAccessedAt && (!lastActivityAt || p.lastAccessedAt > lastActivityAt)) lastActivityAt = p.lastAccessedAt
  }
  const { thumbnailPath: _thumbnailPath, ...rest } = base
  void _thumbnailPath

  return {
    ...rest,
    coverUrl: null,
    instructorName: null,
    instructorTitle: null,
    lastActivityAt,
    publishedLessonCount: nav.length,
    completedLessonCount,
    progressPercent: computeProgressPercent(nav.length, completedLessonCount),
    continueLessonId: continueLesson?.id ?? null,
    continueLessonTitle: continueLesson?.title ?? null,
    continueHref: continueLesson
      ? continueLesson.href
      : nav.length
        ? `/student/courses/${encodeURIComponent(base.courseCode)}`
        : `/student/courses/${encodeURIComponent(base.courseCode)}`,
  }
}

type SessionClient = Awaited<ReturnType<typeof createClient>>

/** Signs private cover images in one call. Missing or unreadable covers map to nothing. */
async function signCoverUrls(supabase: SessionClient, paths: Array<string | null>): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))]
  const map = new Map<string, string>()
  if (!unique.length) return map
  try {
    const { data, error } = await supabase.storage.from(PPC_STORAGE_BUCKET).createSignedUrls(unique, 3600)
    if (error || !data) return map
    for (const item of data) {
      if (item.path && item.signedUrl && !item.error) map.set(item.path, item.signedUrl)
    }
  } catch {
    return map
  }
  return map
}

/** Instructor display names for the caller's own offerings (SECURITY DEFINER RPC). */
async function loadOfferingInstructors(
  supabase: SessionClient,
  offeringIds: string[],
): Promise<Map<string, { name: string; title: string | null }>> {
  const map = new Map<string, { name: string; title: string | null }>()
  const ids = [...new Set(offeringIds.filter(Boolean))]
  if (!ids.length) return map
  try {
    const { data, error } = await supabase.rpc("student_offering_instructors", { p_offering_ids: ids })
    if (error || !Array.isArray(data)) return map
    for (const row of data as Array<Record<string, unknown>>) {
      const name = String(row.instructor_name ?? "").trim()
      if (!name) continue
      map.set(String(row.offering_id), { name, title: row.academic_title ? String(row.academic_title) : null })
    }
  } catch {
    return map
  }
  return map
}

/**
 * Lists courses the signed-in student is enrolled in via course_enrollments.
 */
export async function listStudentCourses(): Promise<StudentCoursesLoadResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("course_enrollments")
      .select(COURSE_ENROLLMENT_SELECT)
      .in("status", ["enrolled", "completed"])
      .order("enrolled_at", { ascending: false })

    if (error) {
      return {
        ok: false,
        message:
          "Your courses could not be loaded. Confirm you are signed in as a student and try again.",
      }
    }

    const bases = (data ?? [])
      .map((row) => mapCourseEnrollmentRow(row as Record<string, unknown>))
      .filter((row): row is NonNullable<typeof row> => row !== null)

    const [enrichedList, covers, instructors] = await Promise.all([
      Promise.all(bases.map((base) => enrichCourseLearning(base))),
      signCoverUrls(supabase, bases.map((b) => b.thumbnailPath)),
      loadOfferingInstructors(supabase, bases.map((b) => b.offeringId)),
    ])
    const courses: StudentLearningCourse[] = []
    enrichedList.forEach((enriched, index) => {
      if (!enriched) return
      const path = bases[index]?.thumbnailPath
      const teacher = instructors.get(enriched.offeringId)
      courses.push({
        ...enriched,
        coverUrl: path ? (covers.get(path) ?? null) : null,
        instructorName: teacher?.name ?? null,
        instructorTitle: teacher?.title ?? null,
      })
    })

    // Prefer one card per course code (most recent enrollment first).
    const byCode = new Map<string, StudentLearningCourse>()
    for (const course of courses) {
      if (!byCode.has(course.courseCode)) byCode.set(course.courseCode, course)
    }

    return {
      ok: true,
      courses: Array.from(byCode.values()).sort((a, b) =>
        a.title.localeCompare(b.title),
      ),
    }
  } catch {
    return { ok: false, message: "Your courses could not be loaded." }
  }
}

export async function getStudentCourseByCode(
  courseCode: string,
): Promise<StudentCourseOutlineResult> {
  const code = courseCode.trim().toUpperCase()
  if (!code) return { ok: false, notFound: true }

  const listed = await listStudentCourses()
  if (!listed.ok) return { ok: false, message: listed.message }

  const course = listed.courses.find((item) => item.courseCode === code)
  if (!course) {
    // Distinguish catalog-visible but unauthorized vs missing.
    return {
      ok: false,
      message:
        "You are not enrolled in this course offering yet. When an administrator adds a course enrollment, it will appear here.",
      emptyEnrollment: true,
    }
  }

  const content = await loadCourseLearningContent(course.courseId)
  if (!content.ok) {
    return { ok: false, message: content.message }
  }

  const modules = filterPublishedModules(content.modules)
  const lessonNav = buildLessonNav(course.courseCode, modules)

  return {
    ok: true,
    outline: {
      course,
      modules,
      lessonNav,
    },
  }
}

export async function getStudentLessonDetail(
  courseCode: string,
  lessonId: string,
): Promise<StudentLessonDetailResult> {
  const outlineResult = await getStudentCourseByCode(courseCode)
  if (!outlineResult.ok) {
    if ("notFound" in outlineResult && outlineResult.notFound) {
      return { ok: false, notFound: true }
    }
    return {
      ok: false,
      message:
        "message" in outlineResult
          ? outlineResult.message
          : "Course content could not be loaded.",
    }
  }

  const { outline } = outlineResult
  const navIndex = outline.lessonNav.findIndex((item) => item.id === lessonId)
  if (navIndex < 0) return { ok: false, notFound: true }

  let lesson: LearningLesson | null = null
  let moduleMeta: StudentLessonDetail["module"] | null = null
  for (const mod of outline.modules) {
    const found = mod.lessons.find((item) => item.id === lessonId)
    if (found) {
      lesson = found
      moduleMeta = {
        id: mod.id,
        title: mod.title,
        sortOrder: mod.sortOrder,
        description: mod.description,
      }
      break
    }
  }
  if (!lesson || !moduleMeta || !lesson.isPublished) {
    return { ok: false, notFound: true }
  }

  const progressMap = await loadProgressForLessons(
    outline.lessonNav.map((item) => item.id),
  )
  const previous = navIndex > 0 ? outline.lessonNav[navIndex - 1] : null
  const next =
    navIndex < outline.lessonNav.length - 1
      ? outline.lessonNav[navIndex + 1]
      : null

  const progressByLesson: Record<string, StudentLessonProgress> = {}
  for (const [id, row] of progressMap) {
    progressByLesson[id] = row
  }

  return {
    ok: true,
    detail: {
      course: outline.course,
      module: moduleMeta,
      lesson,
      materials: lesson.materials,
      progress: progressMap.get(lessonId) ?? null,
      previous,
      next,
      modules: outline.modules,
      lessonNav: outline.lessonNav,
      progressByLesson,
    },
  }
}

/**
 * Aggregates continue targets across the student's course enrollments
 * for My Programs / dashboard cards.
 */
export async function buildProgramLearningHints(
  enrollmentIds: string[],
): Promise<
  Map<
    string,
    {
      progressPercent: number | null
      nextFocus: string | null
      continueHref: string | null
    }
  >
> {
  const hints = new Map<
    string,
    {
      progressPercent: number | null
      nextFocus: string | null
      continueHref: string | null
    }
  >()
  for (const id of enrollmentIds) {
    hints.set(id, {
      progressPercent: null,
      nextFocus: null,
      continueHref: null,
    })
  }
  if (!enrollmentIds.length) return hints

  const coursesResult = await listStudentCourses()
  if (!coursesResult.ok) return hints

  const byEnrollment = new Map<string, StudentLearningCourse[]>()
  for (const course of coursesResult.courses) {
    const list = byEnrollment.get(course.enrollmentId) ?? []
    list.push(course)
    byEnrollment.set(course.enrollmentId, list)
  }

  for (const enrollmentId of enrollmentIds) {
    const courses = byEnrollment.get(enrollmentId) ?? []
    if (!courses.length) {
      hints.set(enrollmentId, {
        progressPercent: null,
        nextFocus: null,
        continueHref: "/student/courses",
      })
      continue
    }

    let published = 0
    let completed = 0
    for (const course of courses) {
      published += course.publishedLessonCount
      completed += course.completedLessonCount
    }

    const withContinue =
      courses.find((c) => c.continueLessonId) ?? courses[0] ?? null

    hints.set(enrollmentId, {
      progressPercent: computeProgressPercent(published, completed),
      nextFocus: withContinue?.continueLessonTitle ?? null,
      continueHref: withContinue?.continueHref ?? "/student/courses",
    })
  }

  return hints
}
