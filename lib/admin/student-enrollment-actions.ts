"use server"

import type { EnrollmentMutationResult } from "@/lib/admin/enrollment-mutations"
import { changeEnrollmentStatus, moveToSemester } from "@/lib/admin/student-enrollment"

export async function changeStudentEnrollmentStatus(
  enrollmentId: string,
  status: string,
): Promise<EnrollmentMutationResult> {
  return changeEnrollmentStatus(enrollmentId, status)
}

export async function moveStudentToSemester(
  enrollmentId: string,
  semesterId: string,
): Promise<EnrollmentMutationResult> {
  return moveToSemester({ enrollmentId, semesterId })
}
