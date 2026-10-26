"use server"

/**
 * Admin Server Actions for course create/update/assign.
 * Session client + authorizeAdminCaller only — never service_role.
 */

import {
  runAssignCourseInstructor,
  runCreateCourse,
  runUpdateCourse,
  type CourseMutationResult,
} from "@/lib/admin/course-mutations"

export type { CourseMutationResult }

export async function createCourse(
  formData: FormData,
): Promise<CourseMutationResult> {
  return runCreateCourse(formData)
}

export async function updateCourse(
  formData: FormData,
): Promise<CourseMutationResult> {
  return runUpdateCourse(formData)
}

export async function assignCourseInstructor(
  formData: FormData,
): Promise<CourseMutationResult> {
  return runAssignCourseInstructor(formData)
}
