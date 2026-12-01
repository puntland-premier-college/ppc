"use server"

import {
  runCreateDepartment,
  runUpdateDepartment,
  type DepartmentMutationResult,
} from "@/lib/admin/department-mutations"

export type { DepartmentMutationResult }

export async function createDepartment(
  formData: FormData,
): Promise<DepartmentMutationResult> {
  return runCreateDepartment(formData)
}

export async function updateDepartment(
  formData: FormData,
): Promise<DepartmentMutationResult> {
  return runUpdateDepartment(formData)
}
