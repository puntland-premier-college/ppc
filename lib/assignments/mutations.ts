/**
 * Server-only Assignment V1 mutations (session client + RLS + RPCs + storage helpers).
 * Never import from Client Components. Never use service_role.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  deleteAssignmentAttachment,
  deleteFeedbackFile,
  uploadAssignmentAttachment,
  uploadFeedbackFile,
  uploadSubmissionFile,
  createAssignmentFileSignedUrl,
} from "@/lib/assignments/storage"
import {
  authorizeInstructorCaller,
  authorizeStudentCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"
import { eatDateTimeLocalToUtcIso } from "@/lib/timezone/somalia"

/** Marker written to submissions.file_url when binary files are uploaded next. */
export const PENDING_FILE_URL_MARKER = "pending-upload"

export type AssignmentMutationResult =
  | { ok: true; message: string; id?: string }
  | {
      ok: false
      code: "forbidden" | "validation" | "not_found" | "db_error" | "storage_error"
      message: string
    }

export type AssignmentMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

async function resolveClient(
  deps?: AssignmentMutationDeps,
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

/** datetime-local values are interpreted as Africa/Mogadishu wall-clock. */
function optionalIso(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  return eatDateTimeLocalToUtcIso(trimmed)
}

function mapStorageCode(
  code: string,
): "forbidden" | "validation" | "not_found" | "db_error" | "storage_error" {
  if (code === "storage_error") return "storage_error"
  if (code === "validation") return "validation"
  if (code === "not_found") return "not_found"
  if (code === "db_error") return "db_error"
  return "forbidden"
}

export async function runCreateAssignment(
  formData: FormData,
  deps?: AssignmentMutationDeps,
): Promise<AssignmentMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const title = str(formData, "title").trim()
  const courseOfferingId = str(formData, "courseOfferingId").trim()
  const description = str(formData, "description").trim()
  const submissionType = str(formData, "submissionType").trim() || "text"
  const status = str(formData, "status").trim() || "draft"
  const maxScore = optionalNumber(str(formData, "maxScore")) ?? 100
  const maxAttempts = optionalNumber(str(formData, "maxAttempts"))
  const dueDate = optionalIso(str(formData, "dueDate"))
  const availableFrom = optionalIso(str(formData, "availableFrom"))
  const allowLate = str(formData, "allowLateSubmissions") === "true"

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
  if (!["file", "text", "file_and_text"].includes(submissionType)) {
    return { ok: false, code: "validation", message: "Invalid submission type." }
  }
  if (!["draft", "published", "closed", "archived"].includes(status)) {
    return { ok: false, code: "validation", message: "Invalid status." }
  }
  if (maxScore <= 0) {
    return { ok: false, code: "validation", message: "Maximum score must be positive." }
  }

  const supabase = await resolveClient(deps)
  const { data: canManage } = await supabase.rpc("instructor_can_manage_offering", {
    p_offering_id: courseOfferingId,
  })
  const { data: isAdmin } = await supabase.rpc("is_admin")
  if (!canManage && !isAdmin) {
    return {
      ok: false,
      code: "forbidden",
      message: "You are not authorized to create assignments for this offering.",
    }
  }

  const { data, error } = await supabase
    .from("assignments")
    .insert({
      title,
      description: description || null,
      course_offering_id: courseOfferingId,
      submission_type: submissionType,
      status,
      max_score: maxScore,
      max_attempts: maxAttempts,
      due_date: dueDate,
      available_from: availableFrom,
      allow_late_submissions: allowLate,
      created_by: auth.actor.userId,
    })
    .select("id")
    .maybeSingle()

  if (error || !data) {
    return {
      ok: false,
      code: "db_error",
      message: "Assignment could not be created.",
    }
  }

  return {
    ok: true,
    message: "Assignment created.",
    id: String(data.id),
  }
}

export async function runUpdateAssignment(
  formData: FormData,
  deps?: AssignmentMutationDeps,
): Promise<AssignmentMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const assignmentId = str(formData, "assignmentId").trim()
  if (!assignmentId) {
    return { ok: false, code: "validation", message: "Assignment id is required." }
  }

  const title = str(formData, "title").trim()
  const description = str(formData, "description").trim()
  const submissionType = str(formData, "submissionType").trim() || "text"
  const status = str(formData, "status").trim() || "draft"
  const maxScore = optionalNumber(str(formData, "maxScore")) ?? 100
  const maxAttempts = optionalNumber(str(formData, "maxAttempts"))
  const dueDate = optionalIso(str(formData, "dueDate"))
  const availableFrom = optionalIso(str(formData, "availableFrom"))
  const allowLate = str(formData, "allowLateSubmissions") === "true"

  if (!title) {
    return { ok: false, code: "validation", message: "Title is required." }
  }

  const supabase = await resolveClient(deps)
  const { data: existing, error: lookupError } = await supabase
    .from("assignments")
    .select("id, course_offering_id")
    .eq("id", assignmentId)
    .maybeSingle()
  if (lookupError) {
    return { ok: false, code: "db_error", message: "Assignment could not be loaded." }
  }
  if (!existing) {
    return { ok: false, code: "not_found", message: "Assignment not found." }
  }

  const { error } = await supabase
    .from("assignments")
    .update({
      title,
      description: description || null,
      submission_type: submissionType,
      status,
      max_score: maxScore,
      max_attempts: maxAttempts,
      due_date: dueDate,
      available_from: availableFrom,
      allow_late_submissions: allowLate,
    })
    .eq("id", assignmentId)

  if (error) {
    return { ok: false, code: "db_error", message: "Assignment could not be updated." }
  }
  return { ok: true, message: "Assignment saved.", id: assignmentId }
}

export async function runUploadAssignmentAttachment(
  formData: FormData,
  deps?: AssignmentMutationDeps,
): Promise<AssignmentMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const assignmentId = str(formData, "assignmentId").trim()
  const file = formData.get("file")
  if (!assignmentId) {
    return { ok: false, code: "validation", message: "Assignment id is required." }
  }
  if (!(file instanceof File) || file.size <= 0) {
    return { ok: false, code: "validation", message: "Choose a file to upload." }
  }

  const result = await uploadAssignmentAttachment(
    {
      assignmentId,
      file,
      filename: file.name,
    },
    { createSessionClient: deps?.createSessionClient },
  )
  if (!result.ok) {
    return {
      ok: false,
      code: mapStorageCode(result.code),
      message: result.message,
    }
  }
  return {
    ok: true,
    message: "Attachment uploaded.",
    id: result.data.id,
  }
}

export async function runDeleteAssignmentAttachment(
  formData: FormData,
  deps?: AssignmentMutationDeps,
): Promise<AssignmentMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const attachmentId = str(formData, "attachmentId").trim()
  if (!attachmentId) {
    return { ok: false, code: "validation", message: "Attachment id is required." }
  }
  const result = await deleteAssignmentAttachment(attachmentId, {
    createSessionClient: deps?.createSessionClient,
  })
  if (!result.ok) {
    return {
      ok: false,
      code: mapStorageCode(result.code),
      message: result.message,
    }
  }
  return { ok: true, message: "Attachment removed.", id: attachmentId }
}

export async function runGradeSubmission(
  formData: FormData,
  deps?: AssignmentMutationDeps,
): Promise<AssignmentMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const submissionId = str(formData, "submissionId").trim()
  const score = optionalNumber(str(formData, "score"))
  const feedback = str(formData, "feedback").trim()
  if (!submissionId) {
    return { ok: false, code: "validation", message: "Submission id is required." }
  }
  if (score == null || score < 0) {
    return { ok: false, code: "validation", message: "Enter a valid score." }
  }

  const supabase = await resolveClient(deps)
  const { data, error } = await supabase.rpc("grade_assignment_submission", {
    p_submission_id: submissionId,
    p_score: score,
    p_feedback: feedback || null,
  })
  if (error) {
    const msg = (error.message ?? "").toLowerCase()
    if (msg.includes("latest attempt")) {
      return {
        ok: false,
        code: "validation",
        message: "Only the latest attempt can be graded.",
      }
    }
    if (msg.includes("not authorized") || msg.includes("authorized")) {
      return {
        ok: false,
        code: "forbidden",
        message: "You are not authorized to grade this submission.",
      }
    }
    if (msg.includes("max_score") || msg.includes("between 0")) {
      return { ok: false, code: "validation", message: error.message }
    }
    return { ok: false, code: "db_error", message: "Grade could not be saved." }
  }
  return {
    ok: true,
    message: "Grade saved.",
    id: data?.id ? String(data.id) : submissionId,
  }
}

export async function runCreateStudentSubmission(
  formData: FormData,
  deps?: AssignmentMutationDeps,
): Promise<AssignmentMutationResult> {
  const auth = await authorizeStudentCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const assignmentId = str(formData, "assignmentId").trim()
  const textContent = str(formData, "textContent").trim()
  const files = formData
    .getAll("files")
    .filter((f): f is File => f instanceof File && f.size > 0)

  if (!assignmentId) {
    return { ok: false, code: "validation", message: "Assignment id is required." }
  }

  const supabase = await resolveClient(deps)
  const { data: assignment, error: assignmentError } = await supabase
    .from("assignments")
    .select("id, submission_type, status")
    .eq("id", assignmentId)
    .maybeSingle()
  if (assignmentError) {
    return { ok: false, code: "db_error", message: "Assignment could not be loaded." }
  }
  if (!assignment || assignment.status !== "published") {
    return { ok: false, code: "not_found", message: "Assignment not found." }
  }

  const submissionType = String(assignment.submission_type)
  const needsText = submissionType === "text" || submissionType === "file_and_text"
  const needsFile = submissionType === "file" || submissionType === "file_and_text"

  if (needsText && !textContent) {
    return { ok: false, code: "validation", message: "Written response is required." }
  }
  if (needsFile && files.length === 0) {
    return { ok: false, code: "validation", message: "Upload at least one file." }
  }

  const rpcArgs: {
    p_assignment_id: string
    p_text_content: string | null
    p_file_url: string | null
  } = {
    p_assignment_id: assignmentId,
    p_text_content: textContent || null,
    p_file_url: needsFile ? PENDING_FILE_URL_MARKER : null,
  }

  const { data: created, error: createError } = await supabase.rpc(
    "create_assignment_submission",
    rpcArgs,
  )
  if (createError || !created) {
    const msg = (createError?.message ?? "").toLowerCase()
    if (msg.includes("maximum attempts")) {
      return { ok: false, code: "validation", message: "Maximum attempts reached." }
    }
    if (msg.includes("not available")) {
      return {
        ok: false,
        code: "validation",
        message: "This assignment is not available yet.",
      }
    }
    if (msg.includes("late") || msg.includes("due date")) {
      return {
        ok: false,
        code: "validation",
        message: "Late submissions are not allowed for this assignment.",
      }
    }
    if (msg.includes("not open") || msg.includes("draft")) {
      return {
        ok: false,
        code: "validation",
        message: "This assignment is not open for submissions.",
      }
    }
    return {
      ok: false,
      code: "db_error",
      message: "Submission could not be created.",
    }
  }

  const submissionId = String(created.id)
  const uploadedPaths: string[] = []

  for (const file of files) {
    const uploaded = await uploadSubmissionFile(
      {
        submissionId,
        file,
        filename: file.name,
      },
      { createSessionClient: deps?.createSessionClient },
    )
    if (!uploaded.ok) {
      return {
        ok: false,
        code: mapStorageCode(uploaded.code),
        message: uploaded.message,
      }
    }
    uploadedPaths.push(uploaded.data.storagePath)
  }

  if (uploadedPaths.length > 0) {
    await supabase
      .from("submissions")
      .update({ file_url: uploadedPaths[0] })
      .eq("id", submissionId)
  }

  return {
    ok: true,
    message: "Submission received.",
    id: submissionId,
  }
}

export async function runCreateSignedDownload(
  formData: FormData,
  deps?: AssignmentMutationDeps,
): Promise<
  | { ok: true; signedUrl: string; expiresIn: number }
  | AssignmentMutationResult
> {
  const kind = str(formData, "kind").trim()
  const id = str(formData, "id").trim()
  if (!id || (kind !== "attachment" && kind !== "submission_file" && kind !== "feedback_file")) {
    return { ok: false, code: "validation", message: "Invalid download request." }
  }

  // Either role may download when RLS + helpers allow.
  const instructor = await authorizeInstructorCaller(deps?.loadSession)
  const student = await authorizeStudentCaller(deps?.loadSession)
  if (!instructor.ok && !student.ok) {
    return { ok: false, code: "forbidden", message: "Authentication required." }
  }

  const result = await createAssignmentFileSignedUrl(
    kind === "attachment"
      ? { kind: "attachment", attachmentId: id }
      : kind === "feedback_file"
        ? { kind: "feedback_file", feedbackFileId: id }
        : { kind: "submission_file", submissionFileId: id },
    { createSessionClient: deps?.createSessionClient },
  )
  if (!result.ok) {
    return {
      ok: false,
      code: mapStorageCode(result.code),
      message: result.message,
    }
  }
  return {
    ok: true,
    signedUrl: result.data.signedUrl,
    expiresIn: result.data.expiresIn,
  }
}

/** Instructor sends the latest attempt back to the student for changes. */
export async function runReturnSubmission(
  formData: FormData,
  deps?: AssignmentMutationDeps,
): Promise<AssignmentMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const submissionId = str(formData, "submissionId").trim()
  const feedback = str(formData, "feedback").trim()
  if (!submissionId) {
    return { ok: false, code: "validation", message: "Submission id is required." }
  }
  if (!feedback) {
    return {
      ok: false,
      code: "validation",
      message: "Write feedback so the student knows what to change.",
    }
  }

  const supabase = await resolveClient(deps)
  const { error } = await supabase.rpc("return_assignment_submission", {
    p_submission_id: submissionId,
    p_feedback: feedback,
  })
  if (error) {
    const msg = (error.message ?? "").toLowerCase()
    if (msg.includes("latest attempt")) {
      return { ok: false, code: "validation", message: "Only the latest attempt can be returned." }
    }
    if (msg.includes("authorized")) {
      return { ok: false, code: "forbidden", message: "You are not authorized to return this work." }
    }
    return { ok: false, code: "db_error", message: "The work could not be returned." }
  }
  return { ok: true, message: "Returned to the student for changes.", id: submissionId }
}

/** Instructor attaches one or more files to a submission for the student. */
export async function runUploadFeedbackFiles(
  formData: FormData,
  deps?: AssignmentMutationDeps,
): Promise<AssignmentMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }

  const submissionId = str(formData, "submissionId").trim()
  const files = formData
    .getAll("files")
    .filter((f): f is File => f instanceof File && f.size > 0)
  if (!submissionId) {
    return { ok: false, code: "validation", message: "Submission id is required." }
  }
  if (files.length === 0) {
    return { ok: false, code: "validation", message: "Choose a file to send." }
  }

  for (const file of files) {
    const result = await uploadFeedbackFile(
      { submissionId, file, filename: file.name },
      { createSessionClient: deps?.createSessionClient },
    )
    if (!result.ok) {
      return { ok: false, code: mapStorageCode(result.code), message: result.message }
    }
  }
  return {
    ok: true,
    message: files.length === 1 ? "File sent to the student." : `${files.length} files sent to the student.`,
    id: submissionId,
  }
}

export async function runDeleteFeedbackFile(
  formData: FormData,
  deps?: AssignmentMutationDeps,
): Promise<AssignmentMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }
  const id = str(formData, "feedbackFileId").trim()
  if (!id) return { ok: false, code: "validation", message: "File id is required." }
  const result = await deleteFeedbackFile(id, { createSessionClient: deps?.createSessionClient })
  if (!result.ok) {
    return { ok: false, code: mapStorageCode(result.code), message: result.message }
  }
  return { ok: true, message: "File removed.", id }
}

const QUICK_STATUSES = ["draft", "published", "closed"] as const

/** Instructor publishes, closes or reopens an assignment in one click. */
export async function runSetAssignmentStatus(
  formData: FormData,
  deps?: AssignmentMutationDeps,
): Promise<AssignmentMutationResult> {
  const auth = await authorizeInstructorCaller(deps?.loadSession)
  if (!auth.ok) return { ok: false, code: "forbidden", message: auth.message }
  const assignmentId = str(formData, "assignmentId").trim()
  const status = str(formData, "status").trim()
  if (!assignmentId || !(QUICK_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, code: "validation", message: "Invalid status change." }
  }
  const supabase = await resolveClient(deps)
  const { data, error } = await supabase
    .from("assignments")
    .update({ status })
    .eq("id", assignmentId)
    .select("id")
    .maybeSingle()
  if (error) return { ok: false, code: "db_error", message: "Status could not be changed." }
  if (!data) return { ok: false, code: "not_found", message: "Assignment not found." }
  const message =
    status === "published"
      ? "Published. Students can now see and submit it."
      : status === "closed"
        ? "Closed. Students can no longer submit."
        : "Moved back to draft. Students can no longer see it."
  return { ok: true, message, id: assignmentId }
}
