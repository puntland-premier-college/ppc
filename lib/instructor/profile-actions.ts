"use server"

/**
 * Instructor Server Actions for own-profile edits.
 * Session client + instructor role gate — never service_role.
 */

import {
  runUpdateInstructorOwnProfile,
  type InstructorProfileUpdateResult,
} from "@/lib/instructor/profile-mutations"

export type { InstructorProfileUpdateResult }

export async function updateInstructorOwnProfile(
  formData: FormData,
): Promise<InstructorProfileUpdateResult> {
  return runUpdateInstructorOwnProfile(formData)
}
