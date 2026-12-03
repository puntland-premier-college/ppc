"use server"

import { revalidatePath } from "next/cache"

import { runUpdateStudentDetails, type StudentEditResult } from "@/lib/admin/student-edit"

export async function updateStudentDetailsAction(formData: FormData): Promise<StudentEditResult> {
  const result = await runUpdateStudentDetails(formData)
  if (result.ok) {
    const number = String(formData.get("studentNumber") ?? "").trim().toUpperCase()
    revalidatePath(`/admin/students/${number}`)
    revalidatePath("/admin/students")
  }
  return result
}
