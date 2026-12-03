/**
 * Server-only Assignment V1 Storage helpers (ppc-storage / assignments/*).
 * Never import from Client Components. Uses the session Supabase client + RLS.
 * Service-role is not used for normal upload/download/delete.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  EDITABLE_SUBMISSION_STATUSES,
  PPC_STORAGE_BUCKET,
  SIGNED_URL_EXPIRES_SECONDS,
} from "@/lib/assignments/storage-config"
import {
  assertCanonicalStoragePath,
  buildAssignmentAttachmentPath,
  buildFeedbackFilePath,
  buildSubmissionFilePath,
  parseAssignmentStoragePath,
} from "@/lib/assignments/storage-paths"
import { validateAssignmentUploadFile } from "@/lib/assignments/storage-validation"
import { createClient } from "@/lib/supabase/server"

export type AssignmentStorageErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "validation"
  | "storage_error"
  | "db_error"

export type AssignmentStorageResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: AssignmentStorageErrorCode; message: string }

export type AssignmentStorageDeps = {
  createSessionClient?: () => Promise<SupabaseClient>
  /** Override clock for tests (unix seconds). */
  nowSeconds?: () => number
}

function assertServerOnly(): void {
  if (typeof window !== "undefined") {
    throw new Error("Assignment storage helpers are server-only and cannot run in the browser.")
  }
}

async function resolveClient(
  deps?: AssignmentStorageDeps,
): Promise<SupabaseClient> {
  assertServerOnly()
  if (deps?.createSessionClient) return deps.createSessionClient()
  return createClient()
}

async function requireUserId(
  supabase: SupabaseClient,
): Promise<AssignmentStorageResult<string>> {
  const { data, error } = await supabase.auth.getClaims()
  const sub = data?.claims?.sub
  if (error || typeof sub !== "string" || !sub) {
    return {
      ok: false,
      code: "unauthenticated",
      message: "You must be signed in to manage assignment files.",
    }
  }
  return { ok: true, data: sub }
}

function fail<T>(
  code: AssignmentStorageErrorCode,
  message: string,
): AssignmentStorageResult<T> {
  return { ok: false, code, message }
}

async function removeObjectBestEffort(
  supabase: SupabaseClient,
  storagePath: string,
): Promise<void> {
  try {
    await supabase.storage.from(PPC_STORAGE_BUCKET).remove([storagePath])
  } catch {
    // Best-effort cleanup; caller already failed on metadata.
  }
}

export type UploadedAttachment = {
  id: string
  assignmentId: string
  storagePath: string
  fileName: string
  fileType: string
  fileSize: number
}

export type UploadedSubmissionFile = {
  id: string
  submissionId: string
  storagePath: string
  fileName: string
  fileType: string
  fileSize: number
}

export type SignedDownload = {
  signedUrl: string
  expiresIn: number
  storagePath: string
}

/**
 * Upload an instructor assignment attachment, then insert metadata.
 * Path and uploaded_by are derived server-side from the session.
 */
export async function uploadAssignmentAttachment(
  input: {
    assignmentId: string
    file: File | Blob
    filename: string
    /** Rejected if provided by a client; reserved for tests only when omitted. */
  },
  deps?: AssignmentStorageDeps,
): Promise<AssignmentStorageResult<UploadedAttachment>> {
  const supabase = await resolveClient(deps)
  const user = await requireUserId(supabase)
  if (!user.ok) return user

  const { data: assignment, error: assignmentError } = await supabase
    .from("assignments")
    .select("id, course_offering_id, status")
    .eq("id", input.assignmentId)
    .maybeSingle()

  if (assignmentError) {
    return fail("db_error", "Assignment could not be loaded.")
  }
  if (!assignment) {
    return fail("not_found", "Assignment not found.")
  }

  const { data: canManage, error: manageError } = await supabase.rpc(
    "instructor_can_manage_offering",
    { p_offering_id: assignment.course_offering_id },
  )
  if (manageError) {
    return fail("db_error", "Authorization check failed.")
  }
  const { data: isAdmin } = await supabase.rpc("is_admin")
  if (!canManage && !isAdmin) {
    return fail(
      "forbidden",
      "You are not authorized to upload attachments for this assignment.",
    )
  }

  const buffer = new Uint8Array(await input.file.arrayBuffer())
  const validated = await validateAssignmentUploadFile({
    filename: input.filename,
    mimeType: input.file.type || "",
    size: buffer.byteLength,
    bytes: buffer,
  })
  if (!validated.ok) {
    return fail("validation", validated.message)
  }

  const storagePath = buildAssignmentAttachmentPath({
    assignmentId: input.assignmentId,
    originalFilename: validated.safeOriginalName,
  })
  assertCanonicalStoragePath(storagePath)

  const { error: uploadError } = await supabase.storage
    .from(PPC_STORAGE_BUCKET)
    .upload(storagePath, buffer, {
      contentType: validated.normalizedMime,
      upsert: false,
    })

  if (uploadError) {
    return fail("storage_error", "File upload failed. Please try again.")
  }

  const { data: row, error: insertError } = await supabase
    .from("assignment_attachments")
    .insert({
      assignment_id: input.assignmentId,
      file_name: validated.safeOriginalName,
      storage_path: storagePath,
      file_type: validated.normalizedMime,
      file_size: validated.size,
      uploaded_by: user.data,
    })
    .select("id, assignment_id, storage_path, file_name, file_type, file_size")
    .maybeSingle()

  if (insertError || !row) {
    await removeObjectBestEffort(supabase, storagePath)
    return fail(
      "db_error",
      "Attachment metadata could not be saved. The uploaded file was removed.",
    )
  }

  return {
    ok: true,
    data: {
      id: row.id as string,
      assignmentId: row.assignment_id as string,
      storagePath: row.storage_path as string,
      fileName: row.file_name as string,
      fileType: row.file_type as string,
      fileSize: Number(row.file_size),
    },
  }
}

/**
 * Upload a student submission file for the caller's own submission.
 */
export async function uploadSubmissionFile(
  input: {
    submissionId: string
    file: File | Blob
    filename: string
  },
  deps?: AssignmentStorageDeps,
): Promise<AssignmentStorageResult<UploadedSubmissionFile>> {
  const supabase = await resolveClient(deps)
  const user = await requireUserId(supabase)
  if (!user.ok) return user

  const { data: submission, error: submissionError } = await supabase
    .from("submissions")
    .select("id, student_id, status, assignment_id")
    .eq("id", input.submissionId)
    .maybeSingle()

  if (submissionError) {
    return fail("db_error", "Submission could not be loaded.")
  }
  if (!submission) {
    return fail("not_found", "Submission not found.")
  }
  if (submission.student_id !== user.data) {
    return fail("forbidden", "You can only upload files for your own submissions.")
  }
  if (
    !(EDITABLE_SUBMISSION_STATUSES as readonly string[]).includes(
      submission.status as string,
    )
  ) {
    return fail(
      "forbidden",
      "This submission can no longer accept file changes.",
    )
  }

  const buffer = new Uint8Array(await input.file.arrayBuffer())
  const validated = await validateAssignmentUploadFile({
    filename: input.filename,
    mimeType: input.file.type || "",
    size: buffer.byteLength,
    bytes: buffer,
  })
  if (!validated.ok) {
    return fail("validation", validated.message)
  }

  const storagePath = buildSubmissionFilePath({
    submissionId: input.submissionId,
    studentId: user.data,
    originalFilename: validated.safeOriginalName,
  })
  assertCanonicalStoragePath(storagePath)

  const { error: uploadError } = await supabase.storage
    .from(PPC_STORAGE_BUCKET)
    .upload(storagePath, buffer, {
      contentType: validated.normalizedMime,
      upsert: false,
    })

  if (uploadError) {
    return fail("storage_error", "File upload failed. Please try again.")
  }

  const { data: row, error: insertError } = await supabase
    .from("submission_files")
    .insert({
      submission_id: input.submissionId,
      file_name: validated.safeOriginalName,
      storage_path: storagePath,
      file_type: validated.normalizedMime,
      file_size: validated.size,
    })
    .select("id, submission_id, storage_path, file_name, file_type, file_size")
    .maybeSingle()

  if (insertError || !row) {
    await removeObjectBestEffort(supabase, storagePath)
    return fail(
      "db_error",
      "Submission file metadata could not be saved. The uploaded file was removed.",
    )
  }

  return {
    ok: true,
    data: {
      id: row.id as string,
      submissionId: row.submission_id as string,
      storagePath: row.storage_path as string,
      fileName: row.file_name as string,
      fileType: row.file_type as string,
      fileSize: Number(row.file_size),
    },
  }
}

/**
 * Create a short-lived signed URL after verifying metadata + authorization.
 * Clients must pass a metadata id — arbitrary paths are rejected.
 */
export async function createAssignmentFileSignedUrl(
  input:
    | { kind: "attachment"; attachmentId: string }
    | { kind: "submission_file"; submissionFileId: string }
    | { kind: "feedback_file"; feedbackFileId: string },
  deps?: AssignmentStorageDeps,
): Promise<AssignmentStorageResult<SignedDownload>> {
  const supabase = await resolveClient(deps)
  const user = await requireUserId(supabase)
  if (!user.ok) return user

  if (input.kind === "feedback_file") {
    const { data: row, error } = await supabase
      .from("submission_feedback_files")
      .select("id, submission_id, storage_path")
      .eq("id", input.feedbackFileId)
      .maybeSingle()
    if (error) return fail("db_error", "Feedback file could not be loaded.")
    if (!row) return fail("not_found", "Feedback file not found.")
    const parsed = parseAssignmentStoragePath(row.storage_path as string)
    if (!parsed || parsed.kind !== "feedback" || parsed.submissionId !== row.submission_id) {
      return fail("validation", "Stored feedback file path is invalid.")
    }
    return signPath(supabase, row.storage_path as string)
  }

  if (input.kind === "attachment") {
    const { data: row, error } = await supabase
      .from("assignment_attachments")
      .select("id, assignment_id, storage_path")
      .eq("id", input.attachmentId)
      .maybeSingle()

    if (error) return fail("db_error", "Attachment could not be loaded.")
    if (!row) return fail("not_found", "Attachment not found.")

    const parsed = parseAssignmentStoragePath(row.storage_path as string)
    if (!parsed || parsed.kind !== "attachment") {
      return fail("validation", "Stored attachment path is invalid.")
    }
    if (parsed.assignmentId !== row.assignment_id) {
      return fail("validation", "Attachment path does not match its assignment.")
    }

    return signPath(supabase, row.storage_path as string)
  }

  const { data: row, error } = await supabase
    .from("submission_files")
    .select("id, submission_id, storage_path")
    .eq("id", input.submissionFileId)
    .maybeSingle()

  if (error) return fail("db_error", "Submission file could not be loaded.")
  if (!row) return fail("not_found", "Submission file not found.")

  const parsed = parseAssignmentStoragePath(row.storage_path as string)
  if (!parsed || parsed.kind !== "submission") {
    return fail("validation", "Stored submission file path is invalid.")
  }
  if (parsed.submissionId !== row.submission_id) {
    return fail("validation", "Submission file path does not match its submission.")
  }

  const { data: submission, error: submissionError } = await supabase
    .from("submissions")
    .select("id, student_id")
    .eq("id", row.submission_id)
    .maybeSingle()

  if (submissionError) {
    return fail("db_error", "Submission could not be loaded.")
  }
  if (!submission) {
    return fail("not_found", "Submission not found.")
  }
  if (parsed.studentId !== submission.student_id) {
    return fail(
      "validation",
      "Submission file path student does not match the submission owner.",
    )
  }

  return signPath(supabase, row.storage_path as string)
}

async function signPath(
  supabase: SupabaseClient,
  storagePath: string,
): Promise<AssignmentStorageResult<SignedDownload>> {
  assertCanonicalStoragePath(storagePath)
  const { data, error } = await supabase.storage
    .from(PPC_STORAGE_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRES_SECONDS)

  if (error || !data?.signedUrl) {
    return fail("forbidden", "You are not authorized to download this file.")
  }

  return {
    ok: true,
    data: {
      signedUrl: data.signedUrl,
      expiresIn: SIGNED_URL_EXPIRES_SECONDS,
      storagePath,
    },
  }
}

/**
 * Delete an assignment attachment object + metadata (instructor/admin via RLS).
 * Metadata is removed only after successful storage delete.
 */
export async function deleteAssignmentAttachment(
  attachmentId: string,
  deps?: AssignmentStorageDeps,
): Promise<AssignmentStorageResult<{ id: string }>> {
  const supabase = await resolveClient(deps)
  const user = await requireUserId(supabase)
  if (!user.ok) return user

  const { data: row, error } = await supabase
    .from("assignment_attachments")
    .select("id, storage_path")
    .eq("id", attachmentId)
    .maybeSingle()

  if (error) return fail("db_error", "Attachment could not be loaded.")
  if (!row) return fail("not_found", "Attachment not found.")

  const storagePath = row.storage_path as string
  assertCanonicalStoragePath(storagePath)

  const { error: removeError } = await supabase.storage
    .from(PPC_STORAGE_BUCKET)
    .remove([storagePath])

  if (removeError) {
    return fail(
      "storage_error",
      "File could not be deleted from storage. Metadata was left unchanged.",
    )
  }

  const { error: deleteError } = await supabase
    .from("assignment_attachments")
    .delete()
    .eq("id", attachmentId)

  if (deleteError) {
    return fail(
      "db_error",
      "File was removed from storage but metadata could not be deleted. Contact an administrator.",
    )
  }

  return { ok: true, data: { id: attachmentId } }
}

/**
 * Delete a student submission file object + metadata while editable.
 */
export async function deleteSubmissionFile(
  submissionFileId: string,
  deps?: AssignmentStorageDeps,
): Promise<AssignmentStorageResult<{ id: string }>> {
  const supabase = await resolveClient(deps)
  const user = await requireUserId(supabase)
  if (!user.ok) return user

  const { data: row, error } = await supabase
    .from("submission_files")
    .select("id, storage_path, submission_id")
    .eq("id", submissionFileId)
    .maybeSingle()

  if (error) return fail("db_error", "Submission file could not be loaded.")
  if (!row) return fail("not_found", "Submission file not found.")

  const storagePath = row.storage_path as string
  assertCanonicalStoragePath(storagePath)

  const { error: removeError } = await supabase.storage
    .from(PPC_STORAGE_BUCKET)
    .remove([storagePath])

  if (removeError) {
    return fail(
      "storage_error",
      "File could not be deleted from storage. Metadata was left unchanged.",
    )
  }

  const { error: deleteError } = await supabase
    .from("submission_files")
    .delete()
    .eq("id", submissionFileId)

  if (deleteError) {
    return fail(
      "db_error",
      "File was removed from storage but metadata could not be deleted. Contact an administrator.",
    )
  }

  return { ok: true, data: { id: submissionFileId } }
}

export type UploadedFeedbackFile = {
  id: string
  submissionId: string
  fileName: string
  fileType: string
  fileSize: number
}

/**
 * Instructor uploads a file back to the student on a submission (RLS: can manage offering).
 */
export async function uploadFeedbackFile(
  input: { submissionId: string; file: File | Blob; filename: string },
  deps?: AssignmentStorageDeps,
): Promise<AssignmentStorageResult<UploadedFeedbackFile>> {
  const supabase = await resolveClient(deps)
  const user = await requireUserId(supabase)
  if (!user.ok) return user

  const { data: submission, error: submissionError } = await supabase
    .from("submissions")
    .select("id, assignment_id, assignments ( course_offering_id )")
    .eq("id", input.submissionId)
    .maybeSingle()
  if (submissionError) return fail("db_error", "Submission could not be loaded.")
  if (!submission) return fail("not_found", "Submission not found.")

  const assignment = Array.isArray(submission.assignments)
    ? submission.assignments[0]
    : submission.assignments
  const { data: canManage } = await supabase.rpc("instructor_can_manage_offering", {
    p_offering_id: (assignment as { course_offering_id?: string } | null)?.course_offering_id,
  })
  if (!canManage) {
    return fail("forbidden", "You are not authorized to send files on this submission.")
  }

  const buffer = new Uint8Array(await input.file.arrayBuffer())
  const validated = await validateAssignmentUploadFile({
    filename: input.filename,
    mimeType: input.file.type || "",
    size: buffer.byteLength,
    bytes: buffer,
  })
  if (!validated.ok) return fail("validation", validated.message)

  const storagePath = buildFeedbackFilePath({
    submissionId: input.submissionId,
    originalFilename: validated.safeOriginalName,
  })
  assertCanonicalStoragePath(storagePath)

  const { error: uploadError } = await supabase.storage
    .from(PPC_STORAGE_BUCKET)
    .upload(storagePath, buffer, { contentType: validated.normalizedMime, upsert: false })
  if (uploadError) return fail("storage_error", "File upload failed. Please try again.")

  const { data: row, error: insertError } = await supabase
    .from("submission_feedback_files")
    .insert({
      submission_id: input.submissionId,
      file_name: validated.safeOriginalName,
      storage_path: storagePath,
      file_type: validated.normalizedMime,
      file_size: validated.size,
    })
    .select("id, submission_id, file_name, file_type, file_size")
    .maybeSingle()
  if (insertError || !row) {
    await removeObjectBestEffort(supabase, storagePath)
    return fail("db_error", "Feedback file could not be saved. The upload was removed.")
  }

  return {
    ok: true,
    data: {
      id: row.id as string,
      submissionId: row.submission_id as string,
      fileName: row.file_name as string,
      fileType: row.file_type as string,
      fileSize: Number(row.file_size),
    },
  }
}

/** Instructor removes a feedback file (object first, then metadata). */
export async function deleteFeedbackFile(
  feedbackFileId: string,
  deps?: AssignmentStorageDeps,
): Promise<AssignmentStorageResult<{ id: string }>> {
  const supabase = await resolveClient(deps)
  const user = await requireUserId(supabase)
  if (!user.ok) return user

  const { data: row, error } = await supabase
    .from("submission_feedback_files")
    .select("id, storage_path")
    .eq("id", feedbackFileId)
    .maybeSingle()
  if (error) return fail("db_error", "Feedback file could not be loaded.")
  if (!row) return fail("not_found", "Feedback file not found.")

  const storagePath = row.storage_path as string
  assertCanonicalStoragePath(storagePath)
  const { error: removeError } = await supabase.storage.from(PPC_STORAGE_BUCKET).remove([storagePath])
  if (removeError) return fail("storage_error", "File could not be deleted from storage.")

  const { error: deleteError } = await supabase
    .from("submission_feedback_files")
    .delete()
    .eq("id", feedbackFileId)
  if (deleteError) return fail("db_error", "File was removed but its record could not be deleted.")
  return { ok: true, data: { id: feedbackFileId } }
}

export {
  PPC_STORAGE_BUCKET,
  SIGNED_URL_EXPIRES_SECONDS,
  buildAssignmentAttachmentPath,
  buildSubmissionFilePath,
  parseAssignmentStoragePath,
  assertCanonicalStoragePath,
}
