"use server"

/**
 * Assignment V1 Server Actions — session client + RLS/RPC/storage helpers.
 * Never use service_role.
 */

import {
  runCreateAssignment,
  runCreateSignedDownload,
  runCreateStudentSubmission,
  runDeleteAssignmentAttachment,
  runDeleteFeedbackFile,
  runGradeSubmission,
  runReturnSubmission,
  runSetAssignmentStatus,
  runUploadFeedbackFiles,
  runUpdateAssignment,
  runUploadAssignmentAttachment,
  type AssignmentMutationResult,
} from "@/lib/assignments/mutations"

export type { AssignmentMutationResult }

export async function createAssignment(
  formData: FormData,
): Promise<AssignmentMutationResult> {
  return runCreateAssignment(formData)
}

export async function updateAssignment(
  formData: FormData,
): Promise<AssignmentMutationResult> {
  return runUpdateAssignment(formData)
}

export async function uploadAssignmentAttachmentAction(
  formData: FormData,
): Promise<AssignmentMutationResult> {
  return runUploadAssignmentAttachment(formData)
}

export async function deleteAssignmentAttachmentAction(
  formData: FormData,
): Promise<AssignmentMutationResult> {
  return runDeleteAssignmentAttachment(formData)
}

export async function gradeSubmissionAction(
  formData: FormData,
): Promise<AssignmentMutationResult> {
  return runGradeSubmission(formData)
}

export async function createStudentSubmissionAction(
  formData: FormData,
): Promise<AssignmentMutationResult> {
  return runCreateStudentSubmission(formData)
}

export async function createSignedDownloadAction(
  formData: FormData,
): Promise<
  | { ok: true; signedUrl: string; expiresIn: number }
  | AssignmentMutationResult
> {
  return runCreateSignedDownload(formData)
}

export async function returnSubmissionAction(
  formData: FormData,
): Promise<AssignmentMutationResult> {
  return runReturnSubmission(formData)
}

export async function uploadFeedbackFilesAction(
  formData: FormData,
): Promise<AssignmentMutationResult> {
  return runUploadFeedbackFiles(formData)
}

export async function deleteFeedbackFileAction(
  formData: FormData,
): Promise<AssignmentMutationResult> {
  return runDeleteFeedbackFile(formData)
}

export async function setAssignmentStatusAction(
  formData: FormData,
): Promise<AssignmentMutationResult> {
  return runSetAssignmentStatus(formData)
}
