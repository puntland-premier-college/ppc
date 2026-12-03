/**
 * Server-only admin exam / exam_result create/update (session client + RLS).
 * Never import from Client Components. Never use a privileged admin client here.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  toDbExamStatus,
  toDbExamType,
  toDbResultStatus,
} from "@/lib/admin/exam-shared"
import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type ExamMutationCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "duplicate"
  | "db_error"
  | "privilege"

export type ExamMutationResult =
  | { ok: true; message: string; id: string }
  | { ok: false; code: ExamMutationCode; message: string }

export type ExamMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function trimOrNull(value: string): string | null {
  const t = value.trim()
  return t.length === 0 ? null : t
}

async function resolveClient(
  deps: ExamMutationDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function mapWriteError(error: {
  code?: string
  message?: string
}): ExamMutationResult {
  const pg = error.code ?? ""
  const msg = (error.message ?? "").toLowerCase()
  if (pg === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
    return {
      ok: false,
      code: "duplicate",
      message: "A result already exists for this student and exam.",
    }
  }
  if (
    msg.includes("not enrolled in course offering") ||
    msg.includes("exceeds exam max_score")
  ) {
    return {
      ok: false,
      code: "validation",
      message: error.message || "The exam result could not be saved.",
    }
  }
  if (pg === "23503" || msg.includes("foreign key") || msg.includes("violates")) {
    return {
      ok: false,
      code: "validation",
      message: "Selected course offering or student is invalid for this exam.",
    }
  }
  if (
    pg === "42501" ||
    msg.includes("permission denied") ||
    msg.includes("privilege")
  ) {
    return {
      ok: false,
      code: "privilege",
      message:
        "Exam writes are not granted for this environment yet. Apply the exams admin write grants migration, then retry.",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: "The exam could not be saved. Please try again.",
  }
}

function validateDate(raw: string): string | null | undefined {
  const t = raw.trim()
  if (!t) return null
  if (!DATE_RE.test(t)) return undefined
  const d = new Date(`${t}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return undefined
  if (d.toISOString().slice(0, 10) !== t) return undefined
  return t
}

function validateTime(raw: string): string | null | undefined {
  const t = raw.trim()
  if (!t) return null
  if (!TIME_RE.test(t)) return undefined
  const [h, m] = t.split(":").map((part) => Number(part))
  if (h < 0 || h > 23 || m < 0 || m > 59) return undefined
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`
}

type ExamFields = {
  courseOfferingId: string
  title: string
  examType: "quiz" | "midterm" | "final" | "assessment"
  examDate: string | null
  startTime: string | null
  durationMinutes: number | null
  maxScore: number
  instructions: string | null
  status: "draft" | "scheduled" | "open" | "closed" | "published" | "cancelled"
}

async function resolveExamFields(
  supabase: SupabaseClient,
  formData: FormData,
  requireOffering: boolean,
): Promise<
  | { ok: true; fields: ExamFields }
  | { ok: false; result: ExamMutationResult }
> {
  const courseOfferingId = str(formData, "courseOfferingId").trim()
  const title = str(formData, "title").trim()
  const examType = toDbExamType(str(formData, "examType"))
  const status = toDbExamStatus(str(formData, "status"))
  const examDate = validateDate(str(formData, "examDate"))
  const startTime = validateTime(str(formData, "startTime"))
  const durationRaw = str(formData, "durationMinutes").trim()
  const maxScoreRaw = str(formData, "maxScore").trim()
  const instructions = trimOrNull(str(formData, "instructions"))

  if (requireOffering && !courseOfferingId) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Select a course offering for this exam.",
      },
    }
  }
  if (!title || title.length < 2) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Exam title is required.",
      },
    }
  }
  if (!examType) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Exam type must be Quiz, Midterm, Final, or Assessment.",
      },
    }
  }
  if (!status) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message:
          "Status must be Draft, Scheduled, Open, Closed, Published, or Cancelled.",
      },
    }
  }
  if (examDate === undefined) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Exam date must be a valid YYYY-MM-DD value.",
      },
    }
  }
  if (startTime === undefined) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Start time must be a valid HH:MM value.",
      },
    }
  }

  let durationMinutes: number | null = null
  if (durationRaw) {
    const n = Number(durationRaw)
    if (!Number.isInteger(n) || n <= 0) {
      return {
        ok: false,
        result: {
          ok: false,
          code: "validation",
          message: "Duration must be a positive whole number of minutes.",
        },
      }
    }
    durationMinutes = n
  }

  const maxScore = maxScoreRaw ? Number(maxScoreRaw) : 100
  if (!Number.isFinite(maxScore) || maxScore <= 0) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Maximum score must be greater than zero.",
      },
    }
  }

  if (courseOfferingId) {
    const { data: offering, error } = await supabase
      .from("course_offerings")
      .select("id")
      .eq("id", courseOfferingId)
      .maybeSingle()
    if (error) return { ok: false, result: mapWriteError(error) }
    if (!offering) {
      return {
        ok: false,
        result: {
          ok: false,
          code: "validation",
          message: "Selected course offering is invalid.",
        },
      }
    }
  }

  return {
    ok: true,
    fields: {
      courseOfferingId,
      title,
      examType,
      examDate,
      startTime,
      durationMinutes,
      maxScore,
      instructions,
      status,
    },
  }
}

export async function runCreateExam(
  formData: FormData,
  deps: ExamMutationDeps = {},
): Promise<ExamMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "exams", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  try {
    const supabase = await resolveClient(deps)
    const resolved = await resolveExamFields(supabase, formData, true)
    if (!resolved.ok) return resolved.result
    const { fields } = resolved

    const { data, error } = await supabase
      .from("exams")
      .insert({
        course_offering_id: fields.courseOfferingId,
        title: fields.title,
        exam_type: fields.examType,
        exam_date: fields.examDate,
        start_time: fields.startTime,
        duration_minutes: fields.durationMinutes,
        max_score: fields.maxScore,
        instructions: fields.instructions,
        status: fields.status,
      })
      .select("id")
      .maybeSingle()

    if (error) return mapWriteError(error)
    if (!data?.id) {
      return {
        ok: false,
        code: "db_error",
        message: "The exam could not be saved.",
      }
    }

    return {
      ok: true,
      id: data.id as string,
      message: "Exam created successfully.",
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The exam could not be saved.",
    }
  }
}

export async function runUpdateExam(
  formData: FormData,
  deps: ExamMutationDeps = {},
): Promise<ExamMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "exams", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const id = str(formData, "id").trim()
  if (!id) {
    return {
      ok: false,
      code: "validation",
      message: "Exam id is required.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data: existing, error: lookupError } = await supabase
      .from("exams")
      .select("id, course_offering_id")
      .eq("id", id)
      .maybeSingle()

    if (lookupError) return mapWriteError(lookupError)
    if (!existing) {
      return { ok: false, code: "not_found", message: "Exam not found." }
    }

    if (!formData.get("courseOfferingId")) {
      formData.set("courseOfferingId", String(existing.course_offering_id))
    }

    const resolved = await resolveExamFields(supabase, formData, false)
    if (!resolved.ok) return resolved.result
    const { fields } = resolved

    const { error, count } = await supabase
      .from("exams")
      .update(
        {
          title: fields.title,
          exam_type: fields.examType,
          exam_date: fields.examDate,
          start_time: fields.startTime,
          duration_minutes: fields.durationMinutes,
          max_score: fields.maxScore,
          instructions: fields.instructions,
          status: fields.status,
        },
        { count: "exact" },
      )
      .eq("id", id)

    if (error) return mapWriteError(error)
    if (count === 0) {
      return { ok: false, code: "not_found", message: "Exam not found." }
    }

    return {
      ok: true,
      id,
      message: "Exam updated successfully.",
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The exam could not be saved.",
    }
  }
}

export async function runUpsertExamResult(
  formData: FormData,
  deps: ExamMutationDeps = {},
): Promise<ExamMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "exams", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const examId = str(formData, "examId").trim()
  const studentUserId = str(formData, "studentUserId").trim()
  const resultId = str(formData, "id").trim()
  const status = toDbResultStatus(str(formData, "status"))
  const grade = trimOrNull(str(formData, "grade"))
  const remarks = trimOrNull(str(formData, "remarks"))
  const scoreRaw = str(formData, "score").trim()

  if (!examId) {
    return {
      ok: false,
      code: "validation",
      message: "Exam id is required.",
    }
  }
  if (!studentUserId && !resultId) {
    return {
      ok: false,
      code: "validation",
      message: "Select an eligible student.",
    }
  }
  if (!status) {
    return {
      ok: false,
      code: "validation",
      message: "Result status must be Draft, Published, or Withheld.",
    }
  }

  const score = Number(scoreRaw)
  if (!scoreRaw || !Number.isFinite(score) || score < 0) {
    return {
      ok: false,
      code: "validation",
      message: "Score must be a number greater than or equal to zero.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data: exam, error: examError } = await supabase
      .from("exams")
      .select("id, max_score, status")
      .eq("id", examId)
      .maybeSingle()

    if (examError) return mapWriteError(examError)
    if (!exam) {
      return { ok: false, code: "not_found", message: "Exam not found." }
    }

    const maxScore = Number(exam.max_score)
    if (score > maxScore) {
      return {
        ok: false,
        code: "validation",
        message: `Score cannot exceed the exam maximum of ${maxScore}.`,
      }
    }

    const publishedAt =
      status === "published" ? new Date().toISOString() : null

    if (resultId) {
      const { error, count } = await supabase
        .from("exam_results")
        .update(
          {
            score,
            grade,
            remarks,
            status,
            published_at: publishedAt,
          },
          { count: "exact" },
        )
        .eq("id", resultId)
        .eq("exam_id", examId)

      if (error) return mapWriteError(error)
      if (count === 0) {
        return { ok: false, code: "not_found", message: "Result not found." }
      }

      return {
        ok: true,
        id: resultId,
        message:
          status === "published"
            ? "Result published successfully."
            : "Result updated successfully.",
      }
    }

    const { data, error } = await supabase
      .from("exam_results")
      .insert({
        exam_id: examId,
        student_id: studentUserId,
        score,
        grade,
        remarks,
        status,
        published_at: publishedAt,
      })
      .select("id")
      .maybeSingle()

    if (error) return mapWriteError(error)
    if (!data?.id) {
      return {
        ok: false,
        code: "db_error",
        message: "The result could not be saved.",
      }
    }

    return {
      ok: true,
      id: data.id as string,
      message:
        status === "published"
          ? "Result published successfully."
          : "Result saved successfully.",
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The result could not be saved.",
    }
  }
}
