"use server"

import {
  runCreateGlobalAcademicYear,
  runUpdateGlobalAcademicYear,
  type GlobalYearMutationResult,
} from "@/lib/admin/global-academic-year-mutations"

export type { GlobalYearMutationResult }

export async function createGlobalAcademicYear(
  formData: FormData,
): Promise<GlobalYearMutationResult> {
  return runCreateGlobalAcademicYear(formData)
}

export async function updateGlobalAcademicYear(
  formData: FormData,
): Promise<GlobalYearMutationResult> {
  return runUpdateGlobalAcademicYear(formData)
}
