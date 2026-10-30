/**
 * Server-only Exams V1 CBT reads (session client + RLS).
 * Never import from Client Components.
 * Never select exam_answer_keys in student-facing queries.
 */

import { cache } from "react"

import {
  formatAttemptStatus,
  formatDurationMinutes,
  formatExamDate,
  formatExamStartTime,
  formatExamStatus,
} from "@/lib/exams/format"
import { createClient } from "@/lib/supabase/server"
import type {
  ExamAttemptDbStatus,
  ExamDbStatus,
  ExamDbType,
  ExamOptionView,
  ExamQuestionType,
  InstructorAnswerReview,
  InstructorAttemptDetail,
  InstructorAttemptListItem,
  InstructorExamDetail,
  InstructorExamListItem,
  InstructorExamStats,
  InstructorOfferingOption,
  InstructorQuestionView,
  StudentExamListItem,
  StudentExamTakeView,
  StudentQuestionView,
} from "@/types/exam-cbt"

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function courseFromOffering(offering: Record<string, unknown> | null): {
  code: string
  name: string
} {
  const course = asRecord(firstObj(offering?.courses))
  return {
    code: course?.code ? String(course.code) : "—",
    name: course?.title ? String(course.title) : "Course",
  }
}

function mapOption(row: Record<string, unknown>): ExamOptionView {
  return {
    id: String(row.id),
    label: String(row.label ?? ""),
    sortOrder: Number(row.sort_order ?? 0),
  }
}

function mapAttemptListItem(
  row: Record<string, unknown>,
  studentName: string,
  studentNumber: string | null,
): InstructorAttemptListItem {
  const status = String(row.status) as ExamAttemptDbStatus
  return {
    id: String(row.id),
    studentId: String(row.student_id),
    studentName,
    studentNumber,
    status,
    statusLabel: formatAttemptStatus(status),
    startedAt: String(row.started_at ?? ""),
    expiresAt: String(row.expires_at ?? ""),
    submittedAt: row.submitted_at ? String(row.submitted_at) : null,
    autoScore: row.auto_score != null ? Number(row.auto_score) : null,
    manualScore: row.manual_score != null ? Number(row.manual_score) : null,
    finalScore: row.final_score != null ? Number(row.final_score) : null,
  }
}

export const listInstructorOfferingOptions = cache(
  async (): Promise<InstructorOfferingOption[]> => {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from("course_offerings")
        .select("id, status, courses ( code, title )")
        .in("status", ["planned", "active"])
        .order("created_at", { ascending: false })
      if (error || !data) return []
      return data
        .map((row) => {
          const course = courseFromOffering(row as Record<string, unknown>)
          return {
            id: String(row.id),
            courseCode: course.code,
            courseName: course.name,
            label: `${course.code} — ${course.name}`,
          }
        })
        .filter((o) => o.courseCode !== "—")
    } catch {
      return []
    }
  },
)

export const listInstructorExams = cache(
  async (): Promise<
    | { ok: true; items: InstructorExamListItem[] }
    | { ok: false; message: string }
  > => {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from("exams")
        .select(
          `
          id, title, course_offering_id, exam_type, status,
          exam_date, start_time, duration_minutes, max_score,
          course_offerings ( id, courses ( code, title ) )
        `,
        )
        .order("exam_date", { ascending: true, nullsFirst: false })

      if (error) {
        return {
          ok: false,
          message:
            "Exams could not be loaded. Confirm you are signed in as an instructor.",
        }
      }

      const rows = (data ?? []) as Record<string, unknown>[]
      const examIds = rows.map((r) => String(r.id))

      const questionCounts = new Map<string, number>()
      const attemptCounts = new Map<string, number>()
      const pendingGrade = new Map<string, number>()

      if (examIds.length > 0) {
        const [{ data: questions }, { data: attempts }] = await Promise.all([
          supabase.from("exam_questions").select("id, exam_id").in("exam_id", examIds),
          supabase
            .from("exam_attempts")
            .select("id, exam_id, status")
            .in("exam_id", examIds),
        ])

        for (const q of questions ?? []) {
          const eid = String(q.exam_id)
          questionCounts.set(eid, (questionCounts.get(eid) ?? 0) + 1)
        }
        for (const a of attempts ?? []) {
          const eid = String(a.exam_id)
          attemptCounts.set(eid, (attemptCounts.get(eid) ?? 0) + 1)
          if (a.status === "submitted" || a.status === "expired") {
            pendingGrade.set(eid, (pendingGrade.get(eid) ?? 0) + 1)
          }
        }
      }

      const items: InstructorExamListItem[] = rows.map((row) => {
        const offering = asRecord(firstObj(row.course_offerings))
        const course = courseFromOffering(offering)
        const id = String(row.id)
        const status = String(row.status) as ExamDbStatus
        const examDate = row.exam_date ? String(row.exam_date) : null
        const startTime = row.start_time ? String(row.start_time) : null
        const duration =
          row.duration_minutes != null ? Number(row.duration_minutes) : null
        return {
          id,
          title: String(row.title ?? ""),
          courseCode: course.code,
          courseName: course.name,
          courseOfferingId: String(row.course_offering_id),
          examType: String(row.exam_type) as ExamDbType,
          status,
          statusLabel: formatExamStatus(status),
          examDate,
          examDateLabel: formatExamDate(examDate),
          startTime,
          startTimeLabel: formatExamStartTime(startTime),
          durationMinutes: duration,
          durationLabel: formatDurationMinutes(duration),
          maxScore: Number(row.max_score ?? 100),
          questionCount: questionCounts.get(id) ?? 0,
          attemptCount: attemptCounts.get(id) ?? 0,
          pendingGradeCount: pendingGrade.get(id) ?? 0,
        }
      })

      return { ok: true, items }
    } catch {
      return { ok: false, message: "Exams could not be loaded." }
    }
  },
)

async function loadInstructorExamStats(
  examId: string,
  courseOfferingId: string,
): Promise<InstructorExamStats> {
  const empty: InstructorExamStats = {
    enrolledCount: 0,
    startedCount: 0,
    submittedCount: 0,
    gradedCount: 0,
    averageScore: null,
    highestScore: null,
    lowestScore: null,
  }
  try {
    const supabase = await createClient()
    const [{ count: enrolledCount }, { data: attempts }] = await Promise.all([
      supabase
        .from("course_enrollments")
        .select("id", { count: "exact", head: true })
        .eq("course_offering_id", courseOfferingId)
        .in("status", ["enrolled", "completed"]),
      supabase
        .from("exam_attempts")
        .select("id, status, final_score")
        .eq("exam_id", examId),
    ])

    const rows = attempts ?? []
    const startedCount = rows.length
    const submittedCount = rows.filter((a) =>
      ["submitted", "expired", "graded"].includes(String(a.status)),
    ).length
    const gradedCount = rows.filter((a) => String(a.status) === "graded").length
    const scores = rows
      .map((a) => (a.final_score != null ? Number(a.final_score) : null))
      .filter((n): n is number => n != null && Number.isFinite(n))

    let averageScore: number | null = null
    let highestScore: number | null = null
    let lowestScore: number | null = null
    if (scores.length > 0) {
      averageScore =
        Math.round(
          (scores.reduce((sum, n) => sum + n, 0) / scores.length) * 10,
        ) / 10
      highestScore = Math.max(...scores)
      lowestScore = Math.min(...scores)
    }

    return {
      enrolledCount: enrolledCount ?? 0,
      startedCount,
      submittedCount,
      gradedCount,
      averageScore,
      highestScore,
      lowestScore,
    }
  } catch {
    return empty
  }
}

async function loadInstructorQuestions(
  examId: string,
): Promise<InstructorQuestionView[]> {
  const supabase = await createClient()
  const { data: questions } = await supabase
    .from("exam_questions")
    .select(
      `
      id, question_type, prompt, points, sort_order,
      exam_options ( id, label, sort_order ),
      exam_answer_keys ( correct_option_id, expected_answer )
    `,
    )
    .eq("exam_id", examId)
    .order("sort_order", { ascending: true })

  return (questions ?? []).map((q) => {
    const row = q as Record<string, unknown>
    const optionsRaw = Array.isArray(row.exam_options) ? row.exam_options : []
    const key = asRecord(firstObj(row.exam_answer_keys))
    return {
      id: String(row.id),
      questionType: String(row.question_type) as ExamQuestionType,
      prompt: String(row.prompt ?? ""),
      points: Number(row.points ?? 0),
      sortOrder: Number(row.sort_order ?? 0),
      options: optionsRaw
        .map((o) => mapOption(o as Record<string, unknown>))
        .sort((a, b) => a.sortOrder - b.sortOrder),
      correctOptionId: key?.correct_option_id
        ? String(key.correct_option_id)
        : null,
      expectedAnswer: key?.expected_answer ? String(key.expected_answer) : null,
    }
  })
}

export const getInstructorExamDetail = cache(
  async (
    examId: string,
  ): Promise<
    | { ok: true; exam: InstructorExamDetail }
    | { ok: false; notFound: true }
    | { ok: false; message: string }
  > => {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from("exams")
        .select(
          `
          id, title, instructions, course_offering_id, exam_type, status,
          exam_date, start_time, duration_minutes, max_score,
          course_offerings ( id, courses ( code, title ) )
        `,
        )
        .eq("id", examId)
        .maybeSingle()

      if (error) {
        return { ok: false, message: "Exam could not be loaded." }
      }
      if (!data) return { ok: false, notFound: true }

      const row = data as Record<string, unknown>
      const offering = asRecord(firstObj(row.course_offerings))
      const course = courseFromOffering(offering)
      const status = String(row.status) as ExamDbStatus
      const examDate = row.exam_date ? String(row.exam_date) : null
      const startTime = row.start_time ? String(row.start_time) : null
      const duration =
        row.duration_minutes != null ? Number(row.duration_minutes) : null

      const offeringId = String(row.course_offering_id)
      const [{ data: hasAttempts }, questions, stats] = await Promise.all([
        supabase.rpc("exam_has_attempts", { p_exam_id: examId }),
        loadInstructorQuestions(examId),
        loadInstructorExamStats(examId, offeringId),
      ])

      return {
        ok: true,
        exam: {
          id: String(row.id),
          title: String(row.title ?? ""),
          instructions: row.instructions ? String(row.instructions) : null,
          courseCode: course.code,
          courseName: course.name,
          courseOfferingId: offeringId,
          examType: String(row.exam_type) as ExamDbType,
          status,
          statusLabel: formatExamStatus(status),
          examDate,
          examDateIso: examDate,
          startTime,
          durationMinutes: duration,
          maxScore: Number(row.max_score ?? 100),
          structureLocked: Boolean(hasAttempts),
          questions,
          attemptCount: stats.startedCount,
          stats,
        },
      }
    } catch {
      return { ok: false, message: "Exam could not be loaded." }
    }
  },
)

export const listInstructorExamAttempts = cache(
  async (
    examId: string,
  ): Promise<
    | {
        ok: true
        examTitle: string
        maxScore: number
        courseOfferingId: string
        stats: InstructorExamStats
        items: InstructorAttemptListItem[]
      }
    | { ok: false; notFound: true }
    | { ok: false; message: string }
  > => {
    try {
      const supabase = await createClient()
      const { data: exam, error: examError } = await supabase
        .from("exams")
        .select("id, title, max_score, course_offering_id")
        .eq("id", examId)
        .maybeSingle()

      if (examError) {
        return { ok: false, message: "Exam attempts could not be loaded." }
      }
      if (!exam) return { ok: false, notFound: true }

      const offeringId = String(exam.course_offering_id)
      const [{ data: attempts, error }, stats] = await Promise.all([
        supabase
          .from("exam_attempts")
          .select(
            `
          id, student_id, status, started_at, expires_at, submitted_at,
          auto_score, manual_score, final_score,
          student_profiles (
            student_number,
            profiles ( full_name )
          )
        `,
          )
          .eq("exam_id", examId)
          .order("submitted_at", { ascending: false, nullsFirst: false }),
        loadInstructorExamStats(examId, offeringId),
      ])

      if (error) {
        return { ok: false, message: "Exam attempts could not be loaded." }
      }

      const items = (attempts ?? []).map((row) => {
        const r = row as Record<string, unknown>
        const sp = asRecord(firstObj(r.student_profiles))
        const profile = asRecord(firstObj(sp?.profiles))
        return mapAttemptListItem(
          r,
          profile?.full_name ? String(profile.full_name) : "Student",
          sp?.student_number ? String(sp.student_number) : null,
        )
      })

      return {
        ok: true,
        examTitle: String(exam.title),
        maxScore: Number(exam.max_score ?? 100),
        courseOfferingId: offeringId,
        stats,
        items,
      }
    } catch {
      return { ok: false, message: "Exam attempts could not be loaded." }
    }
  },
)

export const getInstructorAttemptDetail = cache(
  async (
    examId: string,
    attemptId: string,
  ): Promise<
    | { ok: true; detail: InstructorAttemptDetail }
    | { ok: false; notFound: true }
    | { ok: false; message: string }
  > => {
    try {
      const supabase = await createClient()
      const { data: attempt, error } = await supabase
        .from("exam_attempts")
        .select(
          `
          id, exam_id, student_id, status, started_at, expires_at, submitted_at,
          auto_score, manual_score, final_score,
          student_profiles (
            student_number,
            profiles ( full_name )
          ),
          exams ( id, title, max_score )
        `,
        )
        .eq("id", attemptId)
        .eq("exam_id", examId)
        .maybeSingle()

      if (error) {
        return { ok: false, message: "Attempt could not be loaded." }
      }
      if (!attempt) return { ok: false, notFound: true }

      const row = attempt as Record<string, unknown>
      const exam = asRecord(firstObj(row.exams))
      const sp = asRecord(firstObj(row.student_profiles))
      const profile = asRecord(firstObj(sp?.profiles))

      const questions = await loadInstructorQuestions(examId)
      const { data: answers } = await supabase
        .from("exam_answers")
        .select(
          `
          id, question_id, selected_option_id, text_response,
          awarded_points, grading_status, feedback
        `,
        )
        .eq("attempt_id", attemptId)

      const answerByQuestion = new Map<string, Record<string, unknown>>()
      for (const a of answers ?? []) {
        answerByQuestion.set(String(a.question_id), a as Record<string, unknown>)
      }

      const reviews: InstructorAnswerReview[] = questions.map((q) => {
        const ans = answerByQuestion.get(q.id)
        const selectedId = ans?.selected_option_id
          ? String(ans.selected_option_id)
          : null
        const selectedLabel =
          q.options.find((o) => o.id === selectedId)?.label ?? null
        return {
          id: ans ? String(ans.id) : "",
          questionId: q.id,
          questionType: q.questionType,
          prompt: q.prompt,
          points: q.points,
          selectedOptionId: selectedId,
          selectedOptionLabel: selectedLabel,
          textResponse: ans?.text_response ? String(ans.text_response) : null,
          awardedPoints:
            ans?.awarded_points != null ? Number(ans.awarded_points) : null,
          gradingStatus: (ans
            ? String(ans.grading_status)
            : "ungraded") as InstructorAnswerReview["gradingStatus"],
          feedback: ans?.feedback ? String(ans.feedback) : null,
          options: q.options,
          correctOptionId: q.correctOptionId,
          expectedAnswer: q.expectedAnswer,
        }
      })

      return {
        ok: true,
        detail: {
          attempt: mapAttemptListItem(
            row,
            profile?.full_name ? String(profile.full_name) : "Student",
            sp?.student_number ? String(sp.student_number) : null,
          ),
          examId,
          examTitle: exam?.title ? String(exam.title) : "Exam",
          maxScore: Number(exam?.max_score ?? 100),
          answers: reviews,
        },
      }
    } catch {
      return { ok: false, message: "Attempt could not be loaded." }
    }
  },
)

export const listStudentExams = cache(
  async (): Promise<
    | { ok: true; items: StudentExamListItem[] }
    | { ok: false; message: string }
  > => {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from("exams")
        .select(
          `
          id, title, course_offering_id, exam_type, status,
          exam_date, start_time, duration_minutes, max_score,
          course_offerings ( id, courses ( code, title ) )
        `,
        )
        .in("status", ["scheduled", "open", "closed", "published"])
        .order("exam_date", { ascending: true, nullsFirst: false })

      if (error) {
        return {
          ok: false,
          message:
            "Exams could not be loaded. Confirm you are signed in as a student.",
        }
      }

      const rows = (data ?? []) as Record<string, unknown>[]
      const examIds = rows.map((r) => String(r.id))

      const attemptByExam = new Map<string, Record<string, unknown>>()
      if (examIds.length > 0) {
        const { data: attempts } = await supabase
          .from("exam_attempts")
          .select(
            "id, exam_id, status, started_at, expires_at, submitted_at, final_score",
          )
          .in("exam_id", examIds)
        for (const a of attempts ?? []) {
          attemptByExam.set(String(a.exam_id), a as Record<string, unknown>)
        }
      }

      const items: StudentExamListItem[] = rows.map((row) => {
        const offering = asRecord(firstObj(row.course_offerings))
        const course = courseFromOffering(offering)
        const id = String(row.id)
        const status = String(row.status) as ExamDbStatus
        const examDate = row.exam_date ? String(row.exam_date) : null
        const startTime = row.start_time ? String(row.start_time) : null
        const duration =
          row.duration_minutes != null ? Number(row.duration_minutes) : null
        const attempt = attemptByExam.get(id)
        const attemptStatus = attempt
          ? (String(attempt.status) as ExamAttemptDbStatus)
          : null
        const canResume = attemptStatus === "in_progress"
        const canStart = status === "open" && !attempt
        return {
          id,
          title: String(row.title ?? ""),
          courseCode: course.code,
          courseName: course.name,
          examType: String(row.exam_type) as ExamDbType,
          status,
          statusLabel: formatExamStatus(status),
          examDate,
          examDateLabel: formatExamDate(examDate),
          startTime,
          startTimeLabel: formatExamStartTime(startTime),
          durationMinutes: duration,
          durationLabel: formatDurationMinutes(duration),
          maxScore: Number(row.max_score ?? 100),
          attemptStatus,
          attemptStatusLabel: attemptStatus
            ? formatAttemptStatus(attemptStatus)
            : null,
          canStart,
          canResume,
        }
      })

      return { ok: true, items }
    } catch {
      return { ok: false, message: "Exams could not be loaded." }
    }
  },
)

/** Student exam detail / take view. Never joins exam_answer_keys. */
export const getStudentExamTakeView = cache(
  async (
    examId: string,
  ): Promise<
    | { ok: true; view: StudentExamTakeView }
    | { ok: false; notFound: true }
    | { ok: false; message: string }
  > => {
    try {
      const supabase = await createClient()
      const { data: exam, error } = await supabase
        .from("exams")
        .select(
          `
          id, title, instructions, course_offering_id, exam_type, status,
          exam_date, start_time, duration_minutes, max_score,
          course_offerings ( id, courses ( code, title ) )
        `,
        )
        .eq("id", examId)
        .maybeSingle()

      if (error) {
        return { ok: false, message: "Exam could not be loaded." }
      }
      if (!exam) return { ok: false, notFound: true }

      const row = exam as Record<string, unknown>
      const offering = asRecord(firstObj(row.course_offerings))
      const course = courseFromOffering(offering)
      const examStatus = String(row.status) as ExamDbStatus
      const examDate = row.exam_date ? String(row.exam_date) : null
      const startTime = row.start_time ? String(row.start_time) : null
      const duration =
        row.duration_minutes != null ? Number(row.duration_minutes) : null

      // Questions + options only — no answer keys
      const { data: questions } = await supabase
        .from("exam_questions")
        .select(
          `
          id, question_type, prompt, points, sort_order,
          exam_options ( id, label, sort_order )
        `,
        )
        .eq("exam_id", examId)
        .order("sort_order", { ascending: true })

      const { data: attemptRow } = await supabase
        .from("exam_attempts")
        .select(
          `
          id, exam_id, status, started_at, expires_at, submitted_at,
          auto_score, manual_score, final_score
        `,
        )
        .eq("exam_id", examId)
        .maybeSingle()

      const answerByQuestion = new Map<string, Record<string, unknown>>()
      if (attemptRow) {
        const { data: answers } = await supabase
          .from("exam_answers")
          .select("question_id, selected_option_id, text_response")
          .eq("attempt_id", String(attemptRow.id))
        for (const a of answers ?? []) {
          answerByQuestion.set(
            String(a.question_id),
            a as Record<string, unknown>,
          )
        }
      }

      const studentQuestions: StudentQuestionView[] = (questions ?? []).map(
        (q) => {
          const qr = q as Record<string, unknown>
          const optionsRaw = Array.isArray(qr.exam_options)
            ? qr.exam_options
            : []
          const saved = answerByQuestion.get(String(qr.id))
          return {
            id: String(qr.id),
            questionType: String(qr.question_type) as ExamQuestionType,
            prompt: String(qr.prompt ?? ""),
            points: Number(qr.points ?? 0),
            sortOrder: Number(qr.sort_order ?? 0),
            options: optionsRaw
              .map((o) => mapOption(o as Record<string, unknown>))
              .sort((a, b) => a.sortOrder - b.sortOrder),
            selectedOptionId: saved?.selected_option_id
              ? String(saved.selected_option_id)
              : null,
            textResponse: saved?.text_response
              ? String(saved.text_response)
              : null,
          }
        },
      )

      let resultVisible = false
      let resultScore: number | null = null
      let resultRemarks: string | null = null
      const { data: result } = await supabase
        .from("exam_results")
        .select("score, status, remarks")
        .eq("exam_id", examId)
        .maybeSingle()
      if (result && String(result.status) === "published") {
        resultVisible = true
        resultScore = Number(result.score)
        resultRemarks = result.remarks ? String(result.remarks) : null
      }

      const attempt = attemptRow
        ? {
            id: String(attemptRow.id),
            examId: String(attemptRow.exam_id),
            status: String(attemptRow.status) as ExamAttemptDbStatus,
            startedAt: String(attemptRow.started_at),
            expiresAt: String(attemptRow.expires_at),
            submittedAt: attemptRow.submitted_at
              ? String(attemptRow.submitted_at)
              : null,
            autoScore:
              attemptRow.auto_score != null
                ? Number(attemptRow.auto_score)
                : null,
            manualScore:
              attemptRow.manual_score != null
                ? Number(attemptRow.manual_score)
                : null,
            finalScore:
              attemptRow.final_score != null
                ? Number(attemptRow.final_score)
                : null,
          }
        : null

      const canResume = attempt?.status === "in_progress"
      const canStart = examStatus === "open" && !attempt

      return {
        ok: true,
        view: {
          exam: {
            id: String(row.id),
            title: String(row.title ?? ""),
            instructions: row.instructions ? String(row.instructions) : null,
            courseCode: course.code,
            courseName: course.name,
            status: examStatus,
            statusLabel: formatExamStatus(examStatus),
            durationMinutes: duration,
            maxScore: Number(row.max_score ?? 100),
            examDateLabel: formatExamDate(examDate),
            startTimeLabel: formatExamStartTime(startTime),
          },
          questionCount: studentQuestions.length,
          attempt,
          questions: studentQuestions,
          resultVisible,
          resultScore,
          resultRemarks,
          canStart,
          canResume,
        },
      }
    } catch {
      return { ok: false, message: "Exam could not be loaded." }
    }
  },
)
