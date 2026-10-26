"use server"

/**
 * Student Server Actions for lesson_progress.
 * Session client + authorizeStudentCaller — never service_role.
 */

import {
  runMarkLessonComplete,
  runRecordLessonAccess,
  type ProgressMutationResult,
} from "@/lib/student/progress-mutations"

export type { ProgressMutationResult }

export async function recordLessonAccess(
  formData: FormData,
): Promise<ProgressMutationResult> {
  return runRecordLessonAccess(formData)
}

export async function markLessonComplete(
  formData: FormData,
): Promise<ProgressMutationResult> {
  return runMarkLessonComplete(formData)
}
