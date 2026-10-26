"use server"

/**
 * Admin Server Actions for exams and exam results.
 * Session client + authorizeAdminCaller only — never service_role.
 */

import {
  runCreateExam,
  runUpdateExam,
  runUpsertExamResult,
  type ExamMutationResult,
} from "@/lib/admin/exam-mutations"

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

export async function upsertExamResult(
  formData: FormData,
): Promise<ExamMutationResult> {
  return runUpsertExamResult(formData)
}
