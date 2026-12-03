"use server"

import { revalidatePath } from "next/cache"

import { runUpdateInstructorDetails, type InstructorEditResult } from "@/lib/admin/instructor-edit"

export async function updateInstructorDetailsAction(formData: FormData): Promise<InstructorEditResult> {
  const result = await runUpdateInstructorDetails(formData)
  if (result.ok) {
    const number = String(formData.get("instructorNumber") ?? "").trim().toUpperCase()
    revalidatePath(`/admin/instructors/${number}`)
    revalidatePath("/admin/instructors")
  }
  return result
}
