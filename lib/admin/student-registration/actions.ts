"use server"

import {
  createAdmissionDraft,
  loadAdmissionDraft,
  removeAdmissionDocument,
  saveAdmissionDraftStep,
  uploadAdmissionDocument,
  type DraftMutationResult,
} from "@/lib/admin/student-registration/draft-mutations"
import {
  deleteAdmissionDraft,
  deleteStaleAdmissionDrafts,
  type DeleteDraftResult,
  type DeleteStaleResult,
} from "@/lib/admin/student-registration/drafts"
import {
  runRegisterStudentAdmission,
  type RegisterStudentResult,
} from "@/lib/admin/student-registration/register"
import type {
  AdmissionFormState,
  AdmissionStep,
} from "@/lib/admin/student-registration/types"

export async function deleteStudentRegistrationDraft(
  admissionId: string,
): Promise<DeleteDraftResult> {
  return deleteAdmissionDraft(admissionId)
}

export async function deleteStaleStudentRegistrationDrafts(): Promise<DeleteStaleResult> {
  return deleteStaleAdmissionDrafts()
}

export async function startStudentRegistration(): Promise<DraftMutationResult> {
  return createAdmissionDraft()
}

export async function getStudentRegistrationDraft(
  admissionId: string,
): Promise<DraftMutationResult> {
  return loadAdmissionDraft(admissionId)
}

export async function saveStudentRegistrationStep(input: {
  admissionId: string
  step: AdmissionStep
  form: AdmissionFormState
}): Promise<DraftMutationResult> {
  return saveAdmissionDraftStep(input)
}

export async function uploadStudentRegistrationDocument(
  formData: FormData,
): Promise<DraftMutationResult> {
  const admissionId = String(formData.get("admissionId") ?? "").trim()
  const documentType = String(formData.get("documentType") ?? "").trim()
  const file = formData.get("file")

  if (!admissionId) {
    return { ok: false, code: "validation", message: "Admission id is required." }
  }
  if (!(file instanceof File)) {
    return { ok: false, code: "validation", message: "Choose a file to upload." }
  }

  return uploadAdmissionDocument({ admissionId, documentType, file })
}

export async function removeStudentRegistrationDocument(input: {
  admissionId: string
  documentId: string
}): Promise<DraftMutationResult> {
  return removeAdmissionDocument(input)
}

export async function registerStudentAdmission(input: {
  admissionId: string
  form: AdmissionFormState
}): Promise<RegisterStudentResult> {
  const result = await runRegisterStudentAdmission(input)
  // Never echo temporary password
  if (input.form.temporaryPassword) {
    const serialized = JSON.stringify(result)
    if (serialized.includes(input.form.temporaryPassword)) {
      return {
        ok: false,
        code: "misconfigured",
        message: "Registration aborted to avoid leaking credentials.",
      }
    }
  }
  return result
}

/** Admin orphan Storage reconcile — never auto-deletes registered admission files. */
export async function reconcileStudentAdmissionOrphans(input: {
  admissionId: string
  deleteAllowed?: boolean
}) {
  const { reconcileAdmissionOrphanStorage } = await import(
    "@/lib/admin/student-registration/orphan-storage"
  )
  return reconcileAdmissionOrphanStorage(input)
}
