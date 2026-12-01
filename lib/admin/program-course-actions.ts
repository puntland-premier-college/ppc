"use server"

import {
  runAddProgramCourse,
  runRemoveProgramCourse,
  type ProgramCourseMutationResult,
} from "@/lib/admin/program-course-mutations"

export type { ProgramCourseMutationResult }

export async function addProgramCourse(
  formData: FormData,
): Promise<ProgramCourseMutationResult> {
  return runAddProgramCourse(formData)
}

export async function removeProgramCourse(
  formData: FormData,
): Promise<ProgramCourseMutationResult> {
  return runRemoveProgramCourse(formData)
}
