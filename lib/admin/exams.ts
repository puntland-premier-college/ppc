/**
 * Server-only admin exam / exam_result reads.
 * Call only after requirePortal("admin") / verified admin session.
 * Never import from Client Components — use lib/admin/exam-shared.ts instead.
 *
 * exams.status: draft|scheduled|open|closed|published|cancelled
 * exam_results.status: draft|published|withheld
 * exams.exam_type: quiz|midterm|final|assessment
 */

import {
  EMPTY_EXAM_FORM_OPTIONS,
  EMPTY_RESULT_STATS,
  formatDuration,
  formatExamDate,
  formatExamScore,
  mapExamStatus,
  mapExamType,
  mapResultStatus,
  type EligibleExamStudent,
  type ExamFormOptions,
  type ExamResultAggregate,
} from "@/lib/admin/exam-shared"
import { createClient } from "@/lib/supabase/server"
import type { Exam, ExamResult } from "@/types"

export type {
  EligibleExamStudent,
  ExamFormOptions,
  ExamResultAggregate,
} from "@/lib/admin/exam-shared"
export {
  EMPTY_EXAM_FORM_OPTIONS,
  EMPTY_RESULT_STATS,
  formatDuration,
  formatExamDate,
  formatExamScore,
  formatStartTime,
  mapExamStatus,
  mapExamType,
  mapResultStatus,
  toDbExamStatus,
  toDbExamType,
  toDbResultStatus,
} from "@/lib/admin/exam-shared"

export type AdminExamsLoadResult =
  | { ok: true; exams: Exam[]; resultStats: ExamResultAggregate }
  | { ok: false; message: string }

export type AdminExamLoadResult =
  | { ok: true; exam: Exam }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

export type AdminExamFormOptionsResult =
  | { ok: true; options: ExamFormOptions }
  | { ok: false; message: string }

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? value[0] ?? null : value
}

type OfferingNest = {
  id?: string
  status?: string
  courses?:
    | { id?: string; code?: string; title?: string }
    | { id?: string; code?: string; title?: string }[]
    | null
  semesters?:
    | {
        id?: string
        name?: string
        academic_years?:
          | {
              id?: string
              name?: string
              programs?:
                | { id?: string; code?: string; name?: string }
                | { id?: string; code?: string; name?: string }[]
                | null
            }
          | {
              id?: string
              name?: string
              programs?:
                | { id?: string; code?: string; name?: string }
                | { id?: string; code?: string; name?: string }[]
                | null
            }[]
          | null
      }
    | {
        id?: string
        name?: string
        academic_years?:
          | {
              id?: string
              name?: string
              programs?:
                | { id?: string; code?: string; name?: string }
                | { id?: string; code?: string; name?: string }[]
                | null
            }
          | {
              id?: string
              name?: string
              programs?:
                | { id?: string; code?: string; name?: string }
                | { id?: string; code?: string; name?: string }[]
                | null
            }[]
          | null
      }[]
    | null
}

const EXAM_SELECT = `
  id,
  course_offering_id,
  title,
  exam_type,
  exam_date,
  start_time,
  duration_minutes,
  max_score,
  instructions,
  status,
  course_offerings!inner (
    id,
    status,
    courses!inner (
      id,
      code,
      title
    ),
    semesters!inner (
      id,
      name,
      academic_years!inner (
        id,
        name,
        programs!inner (
          id,
          code,
          name
        )
      )
    )
  )
`

function mapExamRow(
  row: Record<string, unknown>,
  eligible = 0,
  resultsCount = 0,
  publishedCount = 0,
): Exam | null {
  const offering = firstObj(row.course_offerings as OfferingNest | OfferingNest[] | null)
  if (!offering) return null
  const course = firstObj(offering.courses)
  const semester = firstObj(offering.semesters)
  const year = firstObj(semester?.academic_years)
  const program = firstObj(year?.programs)
  if (!course || !semester || !year || !program) return null

  const maxScore = Number(row.max_score ?? 100)
  const durationMinutes =
    row.duration_minutes === null || row.duration_minutes === undefined
      ? null
      : Number(row.duration_minutes)

  return {
    id: String(row.id ?? ""),
    title: String(row.title ?? ""),
    courseOfferingId: String(row.course_offering_id ?? offering.id ?? ""),
    courseCode: String(course.code ?? ""),
    courseName: String(course.title ?? ""),
    programId: String(program.code ?? ""),
    programUuid: String(program.id ?? ""),
    programName: String(program.name ?? ""),
    academicYearId: String(year.id ?? ""),
    academicYearName: String(year.name ?? ""),
    semesterId: String(semester.id ?? ""),
    semesterName: String(semester.name ?? ""),
    examType: mapExamType(String(row.exam_type ?? "quiz")),
    date: formatExamDate(
      row.exam_date ? String(row.exam_date) : undefined,
    ),
    examDateIso: row.exam_date ? String(row.exam_date).slice(0, 10) : undefined,
    startTime: row.start_time
      ? String(row.start_time).slice(0, 5)
      : undefined,
    duration: formatDuration(durationMinutes),
    durationMinutes,
    maxScore: Number.isFinite(maxScore) ? maxScore : 100,
    instructions: row.instructions ? String(row.instructions) : undefined,
    status: mapExamStatus(String(row.status ?? "draft")),
    students: eligible,
    submitted: resultsCount,
    graded: publishedCount,
    resultsPending: Math.max(0, eligible - publishedCount),
  }
}

async function loadEligibleCounts(
  supabase: Awaited<ReturnType<typeof createClient>>,
  offeringIds: string[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  if (offeringIds.length === 0) return counts

  const { data, error } = await supabase
    .from("course_enrollments")
    .select("course_offering_id, status")
    .in("course_offering_id", offeringIds)
    .in("status", ["enrolled", "completed"])

  if (error || !data) return counts
  for (const row of data) {
    const id = String((row as { course_offering_id?: string }).course_offering_id ?? "")
    if (!id) continue
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
}

async function loadResultCounts(
  supabase: Awaited<ReturnType<typeof createClient>>,
  examIds: string[],
): Promise<{
  totals: Map<string, number>
  published: Map<string, number>
  aggregate: ExamResultAggregate
}> {
  const totals = new Map<string, number>()
  const published = new Map<string, number>()
  const aggregate: ExamResultAggregate = { ...EMPTY_RESULT_STATS }
  if (examIds.length === 0) return { totals, published, aggregate }

  const { data, error } = await supabase
    .from("exam_results")
    .select("exam_id, score, status")
    .in("exam_id", examIds)

  if (error || !data) return { totals, published, aggregate }

  const publishedScores: number[] = []
  for (const row of data) {
    const examId = String((row as { exam_id?: string }).exam_id ?? "")
    const status = String((row as { status?: string }).status ?? "draft")
    const score = Number((row as { score?: number }).score)
    if (!examId) continue
    totals.set(examId, (totals.get(examId) ?? 0) + 1)
    if (status === "published") {
      published.set(examId, (published.get(examId) ?? 0) + 1)
      aggregate.published += 1
      if (Number.isFinite(score)) publishedScores.push(score)
    } else if (status === "withheld") {
      aggregate.withheld += 1
    } else {
      aggregate.draft += 1
    }
  }

  if (publishedScores.length) {
    const sum = publishedScores.reduce((a, b) => a + b, 0)
    aggregate.averageScore = Math.round((sum / publishedScores.length) * 10) / 10
    aggregate.highestScore = Math.max(...publishedScores)
    aggregate.lowestScore = Math.min(...publishedScores)
  }

  return { totals, published, aggregate }
}

export async function listAdminExams(): Promise<AdminExamsLoadResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("exams")
      .select(EXAM_SELECT)
      .order("exam_date", { ascending: false, nullsFirst: false })

    if (error) {
      return {
        ok: false,
        message:
          "Exam records could not be loaded. Confirm exams grants are applied and you are signed in as an admin.",
      }
    }

    const rows = data ?? []
    const offeringIds = Array.from(
      new Set(
        rows.map((row) => String((row as { course_offering_id?: string }).course_offering_id ?? "")).filter(Boolean),
      ),
    )
    const examIds = rows.map((row) => String((row as { id?: string }).id ?? "")).filter(Boolean)

    const [eligible, resultCounts] = await Promise.all([
      loadEligibleCounts(supabase, offeringIds),
      loadResultCounts(supabase, examIds),
    ])

    const exams = rows
      .map((row) => {
        const offeringId = String(
          (row as { course_offering_id?: string }).course_offering_id ?? "",
        )
        const id = String((row as { id?: string }).id ?? "")
        return mapExamRow(
          row as Record<string, unknown>,
          eligible.get(offeringId) ?? 0,
          resultCounts.totals.get(id) ?? 0,
          resultCounts.published.get(id) ?? 0,
        )
      })
      .filter((row): row is Exam => row !== null)

    const pendingEligible = exams.reduce(
      (sum, exam) => sum + (exam.resultsPending ?? 0),
      0,
    )

    return {
      ok: true,
      exams,
      resultStats: { ...resultCounts.aggregate, pendingEligible },
    }
  } catch {
    return { ok: false, message: "Exam records could not be loaded." }
  }
}

export async function getAdminExamById(
  examId: string,
): Promise<AdminExamLoadResult> {
  const id = examId.trim()
  if (!id) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("exams")
      .select(EXAM_SELECT)
      .eq("id", id)
      .maybeSingle()

    if (error) {
      return { ok: false, message: "Exam record could not be loaded." }
    }
    if (!data) return { ok: false, notFound: true }

    const offeringId = String(
      (data as { course_offering_id?: string }).course_offering_id ?? "",
    )
    const [eligible, resultCounts] = await Promise.all([
      loadEligibleCounts(supabase, offeringId ? [offeringId] : []),
      loadResultCounts(supabase, [id]),
    ])

    const exam = mapExamRow(
      data as Record<string, unknown>,
      eligible.get(offeringId) ?? 0,
      resultCounts.totals.get(id) ?? 0,
      resultCounts.published.get(id) ?? 0,
    )
    if (!exam) return { ok: false, notFound: true }
    return { ok: true, exam }
  } catch {
    return { ok: false, message: "Exam record could not be loaded." }
  }
}

export type AdminExamDetailResult =
  | {
      ok: true
      exam: Exam
      results: ExamResult[]
      eligibleStudents: EligibleExamStudent[]
    }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

export async function getAdminExamDetail(
  examId: string,
): Promise<AdminExamDetailResult> {
  const base = await getAdminExamById(examId)
  if (!base.ok) return base

  try {
    const supabase = await createClient()
    const offeringId = base.exam.courseOfferingId ?? ""

    const [resultsRes, enrollmentsRes] = await Promise.all([
      supabase
        .from("exam_results")
        .select(
          `
            id,
            exam_id,
            student_id,
            score,
            grade,
            remarks,
            status,
            student_profiles!inner (
              user_id,
              student_number,
              profiles!inner (
                full_name,
                email
              )
            )
          `,
        )
        .eq("exam_id", base.exam.id),
      offeringId
        ? supabase
            .from("course_enrollments")
            .select(
              `
                status,
                enrollments!inner (
                  student_id,
                  student_profiles!inner (
                    user_id,
                    student_number,
                    profiles!inner (
                      full_name,
                      email
                    )
                  )
                )
              `,
            )
            .eq("course_offering_id", offeringId)
            .in("status", ["enrolled", "completed"])
        : Promise.resolve({ data: [], error: null }),
    ])

    if (resultsRes.error) {
      return { ok: false, message: "Exam results could not be loaded." }
    }

    const maxScore = base.exam.maxScore ?? 100
    const results: ExamResult[] = []
    for (const row of resultsRes.data ?? []) {
      const profile = firstObj(
        (row as {
          student_profiles?:
            | {
                user_id?: string
                student_number?: string
                profiles?:
                  | { full_name?: string; email?: string | null }
                  | { full_name?: string; email?: string | null }[]
                  | null
              }
            | {
                user_id?: string
                student_number?: string
                profiles?:
                  | { full_name?: string; email?: string | null }
                  | { full_name?: string; email?: string | null }[]
                  | null
              }[]
            | null
        }).student_profiles,
      )
      const person = firstObj(profile?.profiles)
      const score = Number((row as { score?: number }).score)
      results.push({
        id: String((row as { id?: string }).id ?? ""),
        examId: String((row as { exam_id?: string }).exam_id ?? ""),
        studentUserId: String(profile?.user_id ?? (row as { student_id?: string }).student_id ?? ""),
        studentId: String(profile?.student_number ?? ""),
        studentName: person?.full_name ?? "",
        studentEmail: person?.email ?? "",
        scoreValue: Number.isFinite(score) ? score : 0,
        score: formatExamScore(score, maxScore),
        grade: String((row as { grade?: string | null }).grade ?? "—") || "—",
        remarks: String((row as { remarks?: string | null }).remarks ?? ""),
        status: mapResultStatus(String((row as { status?: string }).status ?? "draft")),
        maxScore,
        examTitle: base.exam.title,
        courseCode: base.exam.courseCode,
        courseName: base.exam.courseName,
        programName: base.exam.programName,
        examDate: base.exam.date,
      })
    }

    const eligibleStudents: EligibleExamStudent[] = []
    const seen = new Set<string>()
    for (const row of enrollmentsRes.data ?? []) {
      const enrollment = firstObj(
        (row as { enrollments?: unknown }).enrollments as
          | {
              student_id?: string
              student_profiles?:
                | {
                    user_id?: string
                    student_number?: string
                    profiles?:
                      | { full_name?: string; email?: string | null }
                      | { full_name?: string; email?: string | null }[]
                      | null
                  }
                | {
                    user_id?: string
                    student_number?: string
                    profiles?:
                      | { full_name?: string; email?: string | null }
                      | { full_name?: string; email?: string | null }[]
                      | null
                  }[]
                | null
            }
          | {
              student_id?: string
              student_profiles?:
                | {
                    user_id?: string
                    student_number?: string
                    profiles?:
                      | { full_name?: string; email?: string | null }
                      | { full_name?: string; email?: string | null }[]
                      | null
                  }
                | {
                    user_id?: string
                    student_number?: string
                    profiles?:
                      | { full_name?: string; email?: string | null }
                      | { full_name?: string; email?: string | null }[]
                      | null
                  }[]
                | null
            }[]
          | null,
      )
      const profile = firstObj(enrollment?.student_profiles)
      const person = firstObj(profile?.profiles)
      const userId = String(profile?.user_id ?? enrollment?.student_id ?? "")
      if (!userId || seen.has(userId)) continue
      seen.add(userId)
      eligibleStudents.push({
        userId,
        number: String(profile?.student_number ?? ""),
        name: person?.full_name ?? "",
        email: person?.email ?? "",
      })
    }
    eligibleStudents.sort((a, b) => a.number.localeCompare(b.number))

    return {
      ok: true,
      exam: base.exam,
      results,
      eligibleStudents,
    }
  } catch {
    return { ok: false, message: "Exam detail could not be loaded." }
  }
}

export async function loadExamFormOptions(): Promise<AdminExamFormOptionsResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.from("course_offerings").select(
      `
        id,
        status,
        courses!inner (
          id,
          code,
          title
        ),
        semesters!inner (
          id,
          name,
          academic_years!inner (
            id,
            name,
            programs!inner (
              id,
              code,
              name
            )
          )
        )
      `,
    )

    if (error) {
      return { ok: false, message: "Exam form options could not be loaded." }
    }

    const offerings: ExamFormOptions["offerings"] = []
    for (const row of data ?? []) {
      const course = firstObj(
        (row as { courses?: OfferingNest["courses"] }).courses,
      )
      const semester = firstObj(
        (row as { semesters?: OfferingNest["semesters"] }).semesters,
      )
      const year = firstObj(semester?.academic_years)
      const program = firstObj(year?.programs)
      if (!course || !semester || !year || !program) continue
      const status = String((row as { status?: string }).status ?? "")
      offerings.push({
        id: String((row as { id?: string }).id ?? ""),
        label: `${course.code} · ${course.title} · ${program.code} · ${year.name} · ${semester.name}`,
        courseCode: String(course.code ?? ""),
        courseName: String(course.title ?? ""),
        programId: String(program.id ?? ""),
        programCode: String(program.code ?? ""),
        programName: String(program.name ?? ""),
        academicYearId: String(year.id ?? ""),
        academicYearName: String(year.name ?? ""),
        semesterId: String(semester.id ?? ""),
        semesterName: String(semester.name ?? ""),
        status,
      })
    }
    offerings.sort((a, b) => a.label.localeCompare(b.label))

    return { ok: true, options: { offerings } }
  } catch {
    return { ok: false, message: "Exam form options could not be loaded." }
  }
}

/** Published exam results for the signed-in student (RLS-enforced). */
export async function listStudentPublishedExamResults(): Promise<
  | { ok: true; results: ExamResult[] }
  | { ok: false; message: string }
> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("exam_results")
      .select(
        `
          id,
          exam_id,
          student_id,
          score,
          grade,
          remarks,
          status,
          exams!inner (
            id,
            title,
            exam_date,
            max_score,
            status,
            course_offerings!inner (
              courses!inner (
                code,
                title
              ),
              semesters!inner (
                name,
                academic_years!inner (
                  name,
                  programs!inner (
                    code,
                    name
                  )
                )
              )
            )
          )
        `,
      )
      .eq("status", "published")
      .order("published_at", { ascending: false })

    if (error) {
      return {
        ok: false,
        message: "Published results could not be loaded.",
      }
    }

    const results: ExamResult[] = []
    for (const row of data ?? []) {
      const exam = firstObj(
        (row as { exams?: Record<string, unknown> | Record<string, unknown>[] })
          .exams,
      )
      if (!exam) continue
      const examStatus = String(exam.status ?? "")
      if (examStatus === "draft" || examStatus === "cancelled") continue
      const offering = firstObj(
        exam.course_offerings as OfferingNest | OfferingNest[] | null,
      )
      const course = firstObj(offering?.courses)
      const semester = firstObj(offering?.semesters)
      const year = firstObj(semester?.academic_years)
      const program = firstObj(year?.programs)
      const maxScore = Number(exam.max_score ?? 100)
      const score = Number((row as { score?: number }).score)
      const scoreValue = Number.isFinite(score) ? score : 0
      const percentage =
        Number.isFinite(maxScore) && maxScore > 0
          ? Math.round((scoreValue / maxScore) * 1000) / 10
          : null
      results.push({
        id: String((row as { id?: string }).id ?? ""),
        examId: String((row as { exam_id?: string }).exam_id ?? ""),
        studentId: String((row as { student_id?: string }).student_id ?? ""),
        scoreValue,
        score: formatExamScore(score, maxScore),
        grade: String((row as { grade?: string | null }).grade ?? "—") || "—",
        remarks: String((row as { remarks?: string | null }).remarks ?? ""),
        status: "Published",
        maxScore,
        percentage,
        examTitle: String(exam.title ?? ""),
        examDate: formatExamDate(
          exam.exam_date ? String(exam.exam_date) : undefined,
        ),
        courseCode: String(course?.code ?? ""),
        courseName: String(course?.title ?? ""),
        programName: String(program?.name ?? ""),
        semesterName: String(semester?.name ?? ""),
      })
    }

    return { ok: true, results }
  } catch {
    return { ok: false, message: "Published results could not be loaded." }
  }
}
