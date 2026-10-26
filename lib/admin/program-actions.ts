"use server"

/**
 * Admin Server Actions for program create/update.
 * Session client + authorizeAdminCaller only — never service_role.
 */

import {
  runCreateProgram,
  runUpdateProgram,
  type ProgramMutationResult,
} from "@/lib/admin/program-mutations"

export type { ProgramMutationResult }

export async function createProgram(
  formData: FormData,
): Promise<ProgramMutationResult> {
  return runCreateProgram(formData)
}

export async function updateProgram(
  formData: FormData,
): Promise<ProgramMutationResult> {
  return runUpdateProgram(formData)
}
