import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { InstructorRegistrationWizard } from "@/components/admin/instructors/registration/instructor-registration-wizard"
import { loadInstructorDraft, loadInstructorFormOptions } from "@/lib/admin/instructor-registration/drafts"
import {
  INSTRUCTOR_STEPS,
  type InstructorDocumentMeta,
  type InstructorFormState,
  type InstructorStep,
} from "@/lib/admin/instructor-registration/types"

export const metadata: Metadata = { title: "Register New Instructor" }

export const dynamic = "force-dynamic"

type Props = { searchParams: Promise<{ draft?: string; step?: string }> }

function parseStep(raw: string | undefined): InstructorStep {
  return raw && (INSTRUCTOR_STEPS as readonly string[]).includes(raw) ? (raw as InstructorStep) : "personal"
}

export default async function Page({ searchParams }: Props) {
  const params = await searchParams
  const optionsResult = await loadInstructorFormOptions()
  const draftId = params.draft?.trim() || ""

  let initialForm: InstructorFormState | undefined
  let initialDocuments: InstructorDocumentMeta[] | undefined
  let admissionId: string | undefined
  let draftError: string | null = null

  if (draftId) {
    const draft = await loadInstructorDraft(draftId)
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
    <InstructorRegistrationWizard
      options={optionsResult.ok ? optionsResult.options : null}
      optionsError={draftError || (optionsResult.ok ? null : optionsResult.message)}
      initialAdmissionId={admissionId}
      initialForm={initialForm}
      initialDocuments={initialDocuments}
      initialStep={parseStep(params.step)}
    />
  )
}
