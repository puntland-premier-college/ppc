"use server"

/**
 * Admin Server Actions for academic years and semesters.
 * Session client + authorizeAdminCaller only — never service_role.
 */

import {
  runCreateAcademicYear,
  runCreateSemester,
  runUpdateAcademicYear,
  runUpdateSemester,
  type AcademicMutationResult,
} from "@/lib/admin/academic-mutations"

export type { AcademicMutationResult }

export async function createAcademicYear(
  formData: FormData,
): Promise<AcademicMutationResult> {
  return runCreateAcademicYear(formData)
}

export async function updateAcademicYear(
  formData: FormData,
): Promise<AcademicMutationResult> {
  return runUpdateAcademicYear(formData)
}

export async function createSemester(
  formData: FormData,
): Promise<AcademicMutationResult> {
  return runCreateSemester(formData)
}

export async function updateSemester(
  formData: FormData,
): Promise<AcademicMutationResult> {
  return runUpdateSemester(formData)
}
