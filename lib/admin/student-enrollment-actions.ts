"use server"

import type { EnrollmentMutationResult } from "@/lib/admin/enrollment-mutations"
import {
  changeEnrollmentStatus,
  enrollInProgram,
  moveToSemester,
  promoteStudents,
  type PromotionResult,
} from "@/lib/admin/student-enrollment"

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

export async function enrollStudentInProgram(
  studentUserId: string,
  programId: string,
  semesterId: string,
): Promise<EnrollmentMutationResult> {
  return enrollInProgram({ studentUserId, programId, semesterId })
}

export async function promoteStudentsToSemester(input: {
  programId: string
  fromSemesterId: string
  toSemesterId: string
  enrollmentIds: string[]
}): Promise<PromotionResult> {
  return promoteStudents(input)
}
