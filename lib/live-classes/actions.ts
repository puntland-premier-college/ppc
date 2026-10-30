"use server"

/**
 * Live Classes Server Actions — session client + RLS.
 * Never use service_role.
 */

import {
  runCancelLiveClass,
  runCreateLiveClass,
  runUpdateLiveClass,
  runUpsertAttendance,
  type LiveClassMutationResult,
} from "@/lib/live-classes/mutations"

export type { LiveClassMutationResult }

export async function createLiveClass(
  formData: FormData,
): Promise<LiveClassMutationResult> {
  return runCreateLiveClass(formData)
}

export async function updateLiveClass(
  formData: FormData,
): Promise<LiveClassMutationResult> {
  return runUpdateLiveClass(formData)
}

export async function cancelLiveClass(
  formData: FormData,
): Promise<LiveClassMutationResult> {
  return runCancelLiveClass(formData)
}

export async function upsertAttendance(
  formData: FormData,
): Promise<LiveClassMutationResult> {
  return runUpsertAttendance(formData)
}
