"use server"

import { revalidatePath } from "next/cache"

import { runReviewApplication, type ReviewResult } from "@/lib/admin/online-applications"

export async function reviewApplicationAction(formData: FormData): Promise<ReviewResult> {
  const result = await runReviewApplication(formData)
  if (result.ok) {
    revalidatePath("/admin/students/applications")
    revalidatePath(`/admin/students/applications/${String(formData.get("id") ?? "")}`)
    revalidatePath("/admin")
  }
  return result
}
