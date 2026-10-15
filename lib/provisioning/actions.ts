"use server"

/**
 * Admin Server Actions for student/instructor account provisioning.
 * Authz and privileged writes live in the provisioning service; this file
 * only accepts FormData from the admin UI and returns safe results.
 */

import type { ProvisionActionResult } from "@/lib/provisioning/action-result"
import {
  runCreateInstructorAccount,
  runCreateStudentAccount,
} from "@/lib/provisioning/admin-actions"

export type { ProvisionActionResult }

/** Create a student Auth user + profile + role + student_profiles row. */
export async function createStudentAccount(
  formData: FormData,
): Promise<ProvisionActionResult> {
  return runCreateStudentAccount(formData)
}

/** Create an instructor Auth user + profile + role + instructor_profiles row. */
export async function createInstructorAccount(
  formData: FormData,
): Promise<ProvisionActionResult> {
  return runCreateInstructorAccount(formData)
}
