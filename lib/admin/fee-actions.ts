"use server"

/**
 * Admin Server Actions for fee_structures.
 * Session client + authorizeAdminCaller only — never service_role.
 */

import {
  runCreateFeeStructure,
  runSetFeeStructureStatus,
  runUpdateFeeStructure,
  type FeeMutationResult,
} from "@/lib/admin/fee-mutations"

export type { FeeMutationResult }

export async function createFeeStructure(
  formData: FormData,
): Promise<FeeMutationResult> {
  return runCreateFeeStructure(formData)
}

export async function updateFeeStructure(
  formData: FormData,
): Promise<FeeMutationResult> {
  return runUpdateFeeStructure(formData)
}

export async function setFeeStructureStatus(
  formData: FormData,
): Promise<FeeMutationResult> {
  return runSetFeeStructureStatus(formData)
}
