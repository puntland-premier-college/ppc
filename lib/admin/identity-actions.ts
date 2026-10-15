"use server"

/**
 * Admin Server Actions for student/instructor identity edits.
 * Session client + authorizeAdminCaller only — never service_role.
 */

import {
  runUpdateInstructorIdentity,
  runUpdateStudentIdentity,
  type IdentityUpdateResult,
} from "@/lib/admin/identity-update"

export type { IdentityUpdateResult }

/** Update an existing student identity record (admin session). */
export async function updateStudentIdentity(
  formData: FormData,
): Promise<IdentityUpdateResult> {
  return runUpdateStudentIdentity(formData)
}

/** Update an existing instructor identity record (admin session). */
export async function updateInstructorIdentity(
  formData: FormData,
): Promise<IdentityUpdateResult> {
  return runUpdateInstructorIdentity(formData)
}
