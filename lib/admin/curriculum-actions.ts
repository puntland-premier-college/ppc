"use server"

import {
  runAddCurriculumCourse,
  runRemoveCurriculumCourse,
  runSetProgramSemesterCount,
  runUpdateCurriculumPlacement,
  type CurriculumMutationResult,
} from "@/lib/admin/curriculum-mutations"

export type { CurriculumMutationResult }

export async function addCurriculumCourse(formData: FormData): Promise<CurriculumMutationResult> {
  return runAddCurriculumCourse(formData)
}

export async function updateCurriculumPlacement(formData: FormData): Promise<CurriculumMutationResult> {
  return runUpdateCurriculumPlacement(formData)
}

export async function removeCurriculumCourse(formData: FormData): Promise<CurriculumMutationResult> {
  return runRemoveCurriculumCourse(formData)
}

export async function setProgramSemesterCount(formData: FormData): Promise<CurriculumMutationResult> {
  return runSetProgramSemesterCount(formData)
}
