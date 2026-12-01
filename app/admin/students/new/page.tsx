import { notFound } from "next/navigation"

import { RegistrationWizard } from "@/components/admin/students/registration/registration-wizard"
import { getStudentRegistrationDraft } from "@/lib/admin/student-registration/actions"
import { loadRegistrationFormOptions } from "@/lib/admin/student-registration/options"
import {
  ADMISSION_STEPS,
  emptyAdmissionFormState,
  type AdmissionDocumentMeta,
  type AdmissionFormState,
  type AdmissionStep,
} from "@/lib/admin/student-registration/types"

export const metadata = {
  title: "Register New Student",
}

export const dynamic = "force-dynamic"

function parseStep(raw: string | undefined): AdmissionStep {
  if (raw && (ADMISSION_STEPS as readonly string[]).includes(raw)) {
    return raw as AdmissionStep
  }
  return "personal"
}

export default async function AdminRegisterStudentPage({
  searchParams,
}: {
  searchParams: Promise<{ draft?: string; step?: string }>
}) {
  const params = await searchParams
  const optionsResult = await loadRegistrationFormOptions()
  const step = parseStep(params.step)
  const draftId = params.draft?.trim() || ""

  let initialForm: AdmissionFormState = emptyAdmissionFormState()
  let initialDocuments: AdmissionDocumentMeta[] | undefined
  let admissionId: string | undefined
  let draftError: string | null = null

  if (draftId) {
    const draft = await getStudentRegistrationDraft(draftId)
    if (!draft.ok) {
      if (draft.code === "not_found") notFound()
      draftError = draft.message
    } else {
      admissionId = draft.admissionId
      initialForm = draft.form
      initialDocuments = draft.documents
    }
  }

  return (
    <RegistrationWizard
      options={optionsResult.ok ? optionsResult.options : null}
      optionsError={
        draftError || (optionsResult.ok ? null : optionsResult.message)
      }
      initialAdmissionId={admissionId}
      initialForm={initialForm}
      initialDocuments={initialDocuments}
      initialStep={step}
    />
  )
}
