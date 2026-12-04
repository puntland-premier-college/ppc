"use server"

/**
 * Exams V1 CBT Server Actions — session client + RLS/RPC.
 * Never use service_role.
 */

import {
  runCreateExam,
  runDeleteQuestion,
  runFinalizeExamAttempt,
  runGradeExamAnswer,
  runImportQuestions,
  runReorderQuestions,
  runSaveExamAnswer,
  runStartOrResumeAttempt,
  runSubmitExamAttempt,
  runUpdateExam,
  runUpsertQuestion,
  type ExamMutationResult,
} from "@/lib/exams/mutations"

export type { ExamMutationResult }

export async function createExam(
  formData: FormData,
): Promise<ExamMutationResult> {
  return runCreateExam(formData)
}

export async function updateExam(
  formData: FormData,
): Promise<ExamMutationResult> {
  return runUpdateExam(formData)
}

export async function upsertExamQuestion(
  formData: FormData,
): Promise<ExamMutationResult> {
  return runUpsertQuestion(formData)
}

export async function importExamQuestions(
  formData: FormData,
): Promise<ExamMutationResult> {
  return runImportQuestions(formData)
}

export async function deleteExamQuestion(
  formData: FormData,
): Promise<ExamMutationResult> {
  return runDeleteQuestion(formData)
}

export async function reorderExamQuestions(
  formData: FormData,
): Promise<ExamMutationResult> {
  return runReorderQuestions(formData)
}

export async function startOrResumeExamAttempt(
  formData: FormData,
): Promise<ExamMutationResult> {
  return runStartOrResumeAttempt(formData)
}

export async function saveExamAnswer(
  formData: FormData,
): Promise<ExamMutationResult> {
  return runSaveExamAnswer(formData)
}

export async function submitExamAttempt(
  formData: FormData,
): Promise<ExamMutationResult> {
  return runSubmitExamAttempt(formData)
}

export async function gradeExamAnswer(
  formData: FormData,
): Promise<ExamMutationResult> {
  return runGradeExamAnswer(formData)
}

export async function finalizeExamAttempt(
  formData: FormData,
): Promise<ExamMutationResult> {
  return runFinalizeExamAttempt(formData)
}
