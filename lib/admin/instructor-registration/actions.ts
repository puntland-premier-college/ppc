"use server"

import {
  createInstructorDraft,
  deleteInstructorDraft,
  deleteStaleInstructorDrafts,
  removeInstructorDocument,
  saveInstructorDraftStep,
  uploadInstructorDocument,
  type InstructorDraftResult,
} from "@/lib/admin/instructor-registration/drafts"
import { runRegisterInstructor, type RegisterInstructorResult } from "@/lib/admin/instructor-registration/register"
import type { InstructorFormState, InstructorStep } from "@/lib/admin/instructor-registration/types"

export async function startInstructorRegistration(): Promise<InstructorDraftResult> {
  return createInstructorDraft()
}

export async function saveInstructorRegistrationStep(input: {
  admissionId: string
  step: InstructorStep
  form: InstructorFormState
}): Promise<InstructorDraftResult> {
  return saveInstructorDraftStep(input)
}

export async function uploadInstructorRegistrationDocument(formData: FormData): Promise<InstructorDraftResult> {
  return uploadInstructorDocument(formData)
}

export async function removeInstructorRegistrationDocument(input: {
  admissionId: string
  documentId: string
}): Promise<InstructorDraftResult> {
  return removeInstructorDocument(input)
}

export async function registerInstructor(input: {
  admissionId: string
  form: InstructorFormState
}): Promise<RegisterInstructorResult> {
  return runRegisterInstructor(input)
}

export async function deleteInstructorRegistrationDraft(admissionId: string) {
  return deleteInstructorDraft(admissionId)
}

export async function deleteStaleInstructorRegistrationDrafts() {
  return deleteStaleInstructorDrafts()
}
