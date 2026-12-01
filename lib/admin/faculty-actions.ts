"use server"

import {
  runCreateFaculty,
  runUpdateFaculty,
  type FacultyMutationResult,
} from "@/lib/admin/faculty-mutations"

export type { FacultyMutationResult }

export async function createFaculty(
  formData: FormData,
): Promise<FacultyMutationResult> {
  return runCreateFaculty(formData)
}

export async function updateFaculty(
  formData: FormData,
): Promise<FacultyMutationResult> {
  return runUpdateFaculty(formData)
}
