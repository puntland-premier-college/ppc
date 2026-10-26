"use server"

/**
 * Admin Server Actions for enrollments.
 * Session client + authorizeAdminCaller only — never service_role.
 */

import {
  runCreateEnrollment,
  runSetEnrollmentStatus,
  runUpdateEnrollment,
  type EnrollmentMutationResult,
} from "@/lib/admin/enrollment-mutations"

export type { EnrollmentMutationResult }

export async function createEnrollment(
  formData: FormData,
): Promise<EnrollmentMutationResult> {
  return runCreateEnrollment(formData)
}

export async function updateEnrollment(
  formData: FormData,
): Promise<EnrollmentMutationResult> {
  return runUpdateEnrollment(formData)
}

export async function setEnrollmentStatus(
  formData: FormData,
): Promise<EnrollmentMutationResult> {
  return runSetEnrollmentStatus(formData)
}
