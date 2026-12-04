/**
 * Server-only Exams V1 CBT mutations (session client + RLS + DEFINER RPCs).
 * Never import from Client Components. Never use service_role.
 * Students never receive answer keys. Attempt/answer writes are RPC-only.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { parseTimeInput } from "@/lib/exams/format"
import { toFormData } from "@/lib/exams/question-draft"
import { MAX_IMPORT_QUESTIONS, parseQuestionImport } from "@/lib/exams/question-import"
import {
  authorizeInstructorCaller,
  authorizeStudentCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type ExamMutationResult =
  | { ok: true; message: string; id?: string; data?: Record<string, unknown> }
  | {
      ok: false
      code: "forbidden" | "validation" | "not_found" | "db_error" | "structure_locked"
      message: string
    }

export type ExamMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

async function resolveClient(
  deps?: ExamMutationDeps,
): Promise<SupabaseClient> {
  if (deps?.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function optionalNumber(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  return Number.isFinite(n) ? n : null
}

function mapDbError(message: string | undefined): ExamMutationResult {
  const msg = (message ?? "").toLowerCase()
  if (msg.includes("structure cannot change") || msg.includes("cannot change after")) {
    return {
      ok: false,
      code: "structure_locked",
      message:
        "This exam's structure is locked because a student attempt already exists.",
    }
  }
  if (
    msg.includes("require") ||
    msg.includes("exams_scheduled_open") ||
    msg.includes("check constraint")
  ) {
    return {
      ok: false,
      code: "validation",
      message:
        message ||
        "Scheduled and open exams require both exam date and start time (EAT).",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: message || "The exam operation failed. Please try again.",
  }
}

async function assertCanManageOffering(
  supabase: SupabaseClient,
  courseOfferingId: string,
): Promise<ExamMutationResult | null> {
  const { data: canManage } = await supabase.rpc(
    "instructor_can_manage_offering",
    { p_offering_id: courseOfferingId },
  )
  const { data: isAdmin } = await supabase.rpc("is_admin")
  if (!canManage && !isAdmin) {
    return {
      ok: false,
      code: "forbidden",
      message: "You are not authorized to manage exams for this offering.",
    }
  }
  return null
}

export async function runCreateExam(
  formData: FormData,
  deps?: ExamMutationDeps,
): Promise<ExamMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const title = str(formData, "title").trim()
  const courseOfferingId = str(formData, "courseOfferingId").trim()
  const instructions = str(formData, "instructions").trim()
  const examType = str(formData, "examType").trim() || "assessment"
  const status = str(formData, "status").trim() || "draft"
  const maxScore = optionalNumber(str(formData, "maxScore")) ?? 100
  const durationMinutes = optionalNumber(str(formData, "durationMinutes"))
  const examDateRaw = str(formData, "examDate").trim()
  const startTimeRaw = str(formData, "startTime").trim()

  if (!title) {
    return { ok: false, code: "validation", message: "Title is required." }
  }
  if (!courseOfferingId) {
    return {
      ok: false,
      code: "validation",
      message: "Select a course offering.",
    }
  }
  if (!["quiz", "midterm", "final", "assessment"].includes(examType)) {
    return { ok: false, code: "validation", message: "Invalid exam type." }
  }
  if (
    !["draft", "scheduled", "open", "closed", "published", "cancelled"].includes(
      status,
    )
  ) {
    return { ok: false, code: "validation", message: "Invalid status." }
  }
  if (maxScore <= 0) {
    return {
      ok: false,
      code: "validation",
      message: "Maximum score must be positive.",
    }
  }
  if (durationMinutes != null && durationMinutes <= 0) {
    return {
      ok: false,
      code: "validation",
      message: "Duration must be a positive number of minutes.",
    }
  }

  const examDate = examDateRaw || null
  const startTime = startTimeRaw ? parseTimeInput(startTimeRaw) : null
  if (startTimeRaw && !startTime) {
    return {
      ok: false,
      code: "validation",
      message: "Start time must be HH:MM (Africa/Mogadishu / EAT).",
    }
  }
  if (
    (status === "scheduled" || status === "open") &&
    (!examDate || !startTime)
  ) {
    return {
      ok: false,
      code: "validation",
      message:
        "Scheduled and open exams require both exam date and start time (EAT).",
    }
  }

  const supabase = await resolveClient(deps)
  const denied = await assertCanManageOffering(supabase, courseOfferingId)
  if (denied) return denied

  const { data, error } = await supabase
    .from("exams")
    .insert({
      title,
      instructions: instructions || null,
      course_offering_id: courseOfferingId,
      exam_type: examType,
      status,
      max_score: maxScore,
      duration_minutes: durationMinutes,
      exam_date: examDate,
      start_time: startTime,
    })
    .select("id")
    .maybeSingle()

  if (error || !data) {
    return mapDbError(error?.message)
  }

  return { ok: true, message: "Exam created.", id: String(data.id) }
}

export async function runUpdateExam(
  formData: FormData,
  deps?: ExamMutationDeps,
): Promise<ExamMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const examId = str(formData, "examId").trim()
  const title = str(formData, "title").trim()
  const instructions = str(formData, "instructions").trim()
  const examType = str(formData, "examType").trim() || "assessment"
  const status = str(formData, "status").trim() || "draft"
  const maxScore = optionalNumber(str(formData, "maxScore")) ?? 100
  const durationMinutes = optionalNumber(str(formData, "durationMinutes"))
  const examDateRaw = str(formData, "examDate").trim()
  const startTimeRaw = str(formData, "startTime").trim()

  if (!examId) {
    return { ok: false, code: "validation", message: "Exam id is required." }
  }
  if (!title) {
    return { ok: false, code: "validation", message: "Title is required." }
  }
  if (!["quiz", "midterm", "final", "assessment"].includes(examType)) {
    return { ok: false, code: "validation", message: "Invalid exam type." }
  }
  if (
    !["draft", "scheduled", "open", "closed", "published", "cancelled"].includes(
      status,
    )
  ) {
    return { ok: false, code: "validation", message: "Invalid status." }
  }

  const examDate = examDateRaw || null
  const startTime = startTimeRaw ? parseTimeInput(startTimeRaw) : null
  if (startTimeRaw && !startTime) {
    return {
      ok: false,
      code: "validation",
      message: "Start time must be HH:MM (Africa/Mogadishu / EAT).",
    }
  }
  if (
    (status === "scheduled" || status === "open") &&
    (!examDate || !startTime)
  ) {
    return {
      ok: false,
      code: "validation",
      message:
        "Scheduled and open exams require both exam date and start time (EAT).",
    }
  }

  const supabase = await resolveClient(deps)
  const { data: existing, error: loadError } = await supabase
    .from("exams")
    .select("id, course_offering_id")
    .eq("id", examId)
    .maybeSingle()

  if (loadError) return mapDbError(loadError.message)
  if (!existing) {
    return { ok: false, code: "not_found", message: "Exam not found." }
  }

  const denied = await assertCanManageOffering(
    supabase,
    String(existing.course_offering_id),
  )
  if (denied) return denied

  const { error } = await supabase
    .from("exams")
    .update({
      title,
      instructions: instructions || null,
      exam_type: examType,
      status,
      max_score: maxScore,
      duration_minutes: durationMinutes,
      exam_date: examDate,
      start_time: startTime,
    })
    .eq("id", examId)

  if (error) return mapDbError(error.message)
  return { ok: true, message: "Exam updated.", id: examId }
}

/**
 * Import many questions from text (typed, pasted from Word, or read from a file).
 * The text is parsed again here; nothing is saved unless every question is valid.
 * Each question is then saved through runUpsertQuestion, so the same permission,
 * ownership and "locked after the first attempt" checks apply.
 */
export async function runImportQuestions(
  formData: FormData,
  deps?: ExamMutationDeps,
): Promise<ExamMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const examId = str(formData, "examId").trim()
  const text = str(formData, "text")
  const startOrder = Math.max(0, Math.floor(optionalNumber(str(formData, "startOrder")) ?? 0))
  if (!examId) return { ok: false, code: "validation", message: "Exam id is required." }
  if (text.length > 200_000) {
    return { ok: false, code: "validation", message: "The text is too long to import at once." }
  }

  const parsed = parseQuestionImport(text)
  if (!parsed.questions.length) {
    return { ok: false, code: "validation", message: "No questions were found in the text." }
  }
  if (parsed.questions.length > MAX_IMPORT_QUESTIONS || parsed.problems.length) {
    return { ok: false, code: "validation", message: parsed.problems[0] ?? "Too many questions." }
  }
  const invalid = parsed.questions.find((q) => q.problems.length)
  if (invalid) {
    return {
      ok: false,
      code: "validation",
      message: `Question ${invalid.number}: ${invalid.problems[0]}`,
    }
  }

  let saved = 0
  for (const q of parsed.questions) {
    const result = await runUpsertQuestion(toFormData(examId, q.draft, startOrder + saved), deps)
    if (!result.ok) {
      if (saved === 0) return result
      return {
        ok: false,
        code: result.code,
        message: `Imported ${saved} of ${parsed.questions.length} questions, then question ${q.number} failed: ${result.message}`,
      }
    }
    saved += 1
  }
  return {
    ok: true,
    message: `Imported ${saved} question${saved === 1 ? "" : "s"}.`,
    data: { imported: saved },
  }
}

export async function runUpsertQuestion(
  formData: FormData,
  deps?: ExamMutationDeps,
): Promise<ExamMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const examId = str(formData, "examId").trim()
  const questionId = str(formData, "questionId").trim()
  const questionType = str(formData, "questionType").trim()
  const prompt = str(formData, "prompt").trim()
  const points = optionalNumber(str(formData, "points")) ?? 1
  const sortOrder = optionalNumber(str(formData, "sortOrder")) ?? 0
  const correctOptionIndex = optionalNumber(str(formData, "correctOptionIndex"))
  const expectedAnswer = str(formData, "expectedAnswer").trim()
  const optionLabels = formData
    .getAll("optionLabel")
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim())
    .filter(Boolean)

  if (!examId) {
    return { ok: false, code: "validation", message: "Exam id is required." }
  }
  if (
    !["multiple_choice", "true_false", "short_answer", "essay"].includes(
      questionType,
    )
  ) {
    return { ok: false, code: "validation", message: "Invalid question type." }
  }
  if (!prompt) {
    return { ok: false, code: "validation", message: "Question prompt is required." }
  }
  if (points <= 0) {
    return { ok: false, code: "validation", message: "Points must be positive." }
  }

  let labels = optionLabels
  if (questionType === "true_false") {
    labels = ["True", "False"]
  }
  if (
    (questionType === "multiple_choice" || questionType === "true_false") &&
    labels.length < 2
  ) {
    return {
      ok: false,
      code: "validation",
      message: "Multiple-choice and True/False questions need at least two options.",
    }
  }
  if (
    (questionType === "multiple_choice" || questionType === "true_false") &&
    (correctOptionIndex == null ||
      correctOptionIndex < 0 ||
      correctOptionIndex >= labels.length)
  ) {
    return {
      ok: false,
      code: "validation",
      message: "Select the correct option.",
    }
  }

  const supabase = await resolveClient(deps)
  const { data: exam, error: examError } = await supabase
    .from("exams")
    .select("id, course_offering_id")
    .eq("id", examId)
    .maybeSingle()
  if (examError) return mapDbError(examError.message)
  if (!exam) return { ok: false, code: "not_found", message: "Exam not found." }

  const denied = await assertCanManageOffering(
    supabase,
    String(exam.course_offering_id),
  )
  if (denied) return denied

  const { data: locked } = await supabase.rpc("exam_has_attempts", {
    p_exam_id: examId,
  })
  if (locked) {
    return {
      ok: false,
      code: "structure_locked",
      message:
        "This exam's structure is locked because a student attempt already exists.",
    }
  }

  let qid = questionId

  if (qid) {
    const { error: updateError } = await supabase
      .from("exam_questions")
      .update({
        question_type: questionType,
        prompt,
        points,
        sort_order: sortOrder,
      })
      .eq("id", qid)
      .eq("exam_id", examId)
    if (updateError) return mapDbError(updateError.message)

    // Replace options for objective types
    const { data: oldOptions } = await supabase
      .from("exam_options")
      .select("id")
      .eq("question_id", qid)
    await supabase.from("exam_answer_keys").delete().eq("question_id", qid)
    if (oldOptions && oldOptions.length > 0) {
      await supabase
        .from("exam_options")
        .delete()
        .in(
          "id",
          oldOptions.map((o) => o.id),
        )
    }
  } else {
    const { data: inserted, error: insertError } = await supabase
      .from("exam_questions")
      .insert({
        exam_id: examId,
        question_type: questionType,
        prompt,
        points,
        sort_order: sortOrder,
      })
      .select("id")
      .maybeSingle()
    if (insertError || !inserted) return mapDbError(insertError?.message)
    qid = String(inserted.id)
  }

  let correctOptionId: string | null = null
  if (questionType === "multiple_choice" || questionType === "true_false") {
    const optionRows = labels.map((label, index) => ({
      question_id: qid,
      label,
      sort_order: index,
    }))
    const { data: createdOptions, error: optError } = await supabase
      .from("exam_options")
      .insert(optionRows)
      .select("id, sort_order")
    if (optError || !createdOptions) return mapDbError(optError?.message)
    const sorted = [...createdOptions].sort(
      (a, b) => Number(a.sort_order) - Number(b.sort_order),
    )
    correctOptionId = String(sorted[correctOptionIndex!].id)
  }

  const keyPayload = {
    question_id: qid,
    correct_option_id: correctOptionId,
    expected_answer:
      questionType === "short_answer" || questionType === "essay"
        ? expectedAnswer || null
        : null,
  }

  const { error: keyError } = await supabase
    .from("exam_answer_keys")
    .upsert(keyPayload, { onConflict: "question_id" })
  if (keyError) return mapDbError(keyError.message)

  return {
    ok: true,
    message: questionId ? "Question updated." : "Question added.",
    id: qid,
  }
}

export async function runDeleteQuestion(
  formData: FormData,
  deps?: ExamMutationDeps,
): Promise<ExamMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const examId = str(formData, "examId").trim()
  const questionId = str(formData, "questionId").trim()
  if (!examId || !questionId) {
    return { ok: false, code: "validation", message: "Exam and question ids are required." }
  }

  const supabase = await resolveClient(deps)
  const { data: exam } = await supabase
    .from("exams")
    .select("id, course_offering_id")
    .eq("id", examId)
    .maybeSingle()
  if (!exam) return { ok: false, code: "not_found", message: "Exam not found." }

  const denied = await assertCanManageOffering(
    supabase,
    String(exam.course_offering_id),
  )
  if (denied) return denied

  const { data: locked } = await supabase.rpc("exam_has_attempts", {
    p_exam_id: examId,
  })
  if (locked) {
    return {
      ok: false,
      code: "structure_locked",
      message:
        "This exam's structure is locked because a student attempt already exists.",
    }
  }

  await supabase.from("exam_answer_keys").delete().eq("question_id", questionId)
  const { data: opts } = await supabase
    .from("exam_options")
    .select("id")
    .eq("question_id", questionId)
  if (opts && opts.length > 0) {
    await supabase
      .from("exam_options")
      .delete()
      .in(
        "id",
        opts.map((o) => o.id),
      )
  }
  const { error } = await supabase
    .from("exam_questions")
    .delete()
    .eq("id", questionId)
    .eq("exam_id", examId)
  if (error) return mapDbError(error.message)
  return { ok: true, message: "Question deleted." }
}

export async function runReorderQuestions(
  formData: FormData,
  deps?: ExamMutationDeps,
): Promise<ExamMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const examId = str(formData, "examId").trim()
  const orderedIds = formData
    .getAll("questionId")
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)

  if (!examId || orderedIds.length === 0) {
    return { ok: false, code: "validation", message: "Question order is required." }
  }

  const supabase = await resolveClient(deps)
  const { data: exam } = await supabase
    .from("exams")
    .select("id, course_offering_id")
    .eq("id", examId)
    .maybeSingle()
  if (!exam) return { ok: false, code: "not_found", message: "Exam not found." }

  const denied = await assertCanManageOffering(
    supabase,
    String(exam.course_offering_id),
  )
  if (denied) return denied

  const { data: locked } = await supabase.rpc("exam_has_attempts", {
    p_exam_id: examId,
  })
  if (locked) {
    return {
      ok: false,
      code: "structure_locked",
      message:
        "This exam's structure is locked because a student attempt already exists.",
    }
  }

  for (let i = 0; i < orderedIds.length; i++) {
    const { error } = await supabase
      .from("exam_questions")
      .update({ sort_order: i })
      .eq("id", orderedIds[i])
      .eq("exam_id", examId)
    if (error) return mapDbError(error.message)
  }

  return { ok: true, message: "Question order saved." }
}

export async function runStartOrResumeAttempt(
  formData: FormData,
  deps?: ExamMutationDeps,
): Promise<ExamMutationResult> {
  const auth = await authorizeStudentCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const examId = str(formData, "examId").trim()
  if (!examId) {
    return { ok: false, code: "validation", message: "Exam id is required." }
  }

  const supabase = await resolveClient(deps)
  const { data, error } = await supabase.rpc("start_or_resume_exam_attempt", {
    p_exam_id: examId,
  })

  if (error || !data) {
    return {
      ok: false,
      code: "db_error",
      message: error?.message || "Could not start or resume the exam attempt.",
    }
  }

  const row = Array.isArray(data) ? data[0] : data
  return {
    ok: true,
    message: "Attempt ready.",
    id: String((row as { id: string }).id),
    data: row as Record<string, unknown>,
  }
}

export async function runSaveExamAnswer(
  formData: FormData,
  deps?: ExamMutationDeps,
): Promise<ExamMutationResult> {
  const auth = await authorizeStudentCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const attemptId = str(formData, "attemptId").trim()
  const questionId = str(formData, "questionId").trim()
  const selectedOptionId = str(formData, "selectedOptionId").trim() || null
  const textResponse = str(formData, "textResponse")

  if (!attemptId || !questionId) {
    return {
      ok: false,
      code: "validation",
      message: "Attempt and question ids are required.",
    }
  }

  const supabase = await resolveClient(deps)
  const { data, error } = await supabase.rpc("save_exam_answer", {
    p_attempt_id: attemptId,
    p_question_id: questionId,
    p_selected_option_id: selectedOptionId,
    p_text_response: textResponse || null,
  })

  if (error) {
    const msg = (error.message ?? "").toLowerCase()
    if (msg.includes("expired") || msg.includes("not writable")) {
      return {
        ok: false,
        code: "validation",
        message: error.message || "This attempt can no longer be edited.",
      }
    }
    return {
      ok: false,
      code: "db_error",
      message: error.message || "Answer could not be saved.",
    }
  }

  const row = Array.isArray(data) ? data[0] : data
  return {
    ok: true,
    message: "Answer saved.",
    id: row ? String((row as { id: string }).id) : undefined,
  }
}

export async function runSubmitExamAttempt(
  formData: FormData,
  deps?: ExamMutationDeps,
): Promise<ExamMutationResult> {
  const auth = await authorizeStudentCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const attemptId = str(formData, "attemptId").trim()
  if (!attemptId) {
    return { ok: false, code: "validation", message: "Attempt id is required." }
  }

  const supabase = await resolveClient(deps)
  const { data, error } = await supabase.rpc("submit_exam_attempt", {
    p_attempt_id: attemptId,
  })

  if (error || !data) {
    const msg = (error?.message ?? "").toLowerCase()
    if (
      msg.includes("cannot be submitted") ||
      msg.includes("already") ||
      msg.includes("concurrent")
    ) {
      return {
        ok: false,
        code: "validation",
        message:
          "This attempt was already submitted or can no longer be changed. Refresh to see the latest status.",
      }
    }
    return {
      ok: false,
      code: "db_error",
      message: error?.message || "Exam could not be submitted.",
    }
  }

  const row = Array.isArray(data) ? data[0] : data
  return {
    ok: true,
    message: "Exam submitted.",
    id: String((row as { id: string }).id),
    data: row as Record<string, unknown>,
  }
}

export async function runGradeExamAnswer(
  formData: FormData,
  deps?: ExamMutationDeps,
): Promise<ExamMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const answerId = str(formData, "answerId").trim()
  const awardedPoints = optionalNumber(str(formData, "awardedPoints"))
  const feedback = str(formData, "feedback").trim()

  if (!answerId) {
    return { ok: false, code: "validation", message: "Answer id is required." }
  }
  if (awardedPoints == null || awardedPoints < 0) {
    return {
      ok: false,
      code: "validation",
      message: "Awarded points must be zero or greater.",
    }
  }

  const supabase = await resolveClient(deps)
  const { data, error } = await supabase.rpc("grade_exam_answer", {
    p_answer_id: answerId,
    p_awarded_points: awardedPoints,
    p_feedback: feedback || null,
  })

  if (error) {
    return {
      ok: false,
      code: "db_error",
      message: error.message || "Grading failed.",
    }
  }

  const row = Array.isArray(data) ? data[0] : data
  return {
    ok: true,
    message: "Answer graded.",
    id: row ? String((row as { id: string }).id) : answerId,
  }
}

export async function runFinalizeExamAttempt(
  formData: FormData,
  deps?: ExamMutationDeps,
): Promise<ExamMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const attemptId = str(formData, "attemptId").trim()
  const publish = str(formData, "publish") === "true"

  if (!attemptId) {
    return { ok: false, code: "validation", message: "Attempt id is required." }
  }

  const supabase = await resolveClient(deps)
  const { data, error } = await supabase.rpc("finalize_exam_attempt", {
    p_attempt_id: attemptId,
    p_publish: publish,
  })

  if (error) {
    return {
      ok: false,
      code: "db_error",
      message: error.message || "Could not finalize grading.",
    }
  }

  const row = Array.isArray(data) ? data[0] : data
  return {
    ok: true,
    message: publish
      ? "Grading finalized and result published."
      : "Grading finalized.",
    id: row ? String((row as { id: string }).id) : attemptId,
    data: row as Record<string, unknown>,
  }
}
