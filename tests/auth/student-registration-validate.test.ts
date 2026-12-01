import { describe, expect, it } from "vitest"

import { emptyAdmissionFormState } from "@/lib/admin/student-registration/types"
import { validateStep } from "@/lib/admin/student-registration/validate"

describe("student registration validateStep", () => {
  it("requires personal fields and rejects future DOB", () => {
    const form = emptyAdmissionFormState()
    form.firstName = "Amina"
    form.lastName = "Hassan"
    form.gender = "female"
    form.nationality = "Somali"
    form.dateOfBirth = "2099-01-01"

    const issues = validateStep("personal", form)
    expect(issues.some((i) => i.field === "dateOfBirth")).toBe(true)
  })

  it("requires guardian unless self-responsible", () => {
    const form = emptyAdmissionFormState()
    form.selfResponsible = false
    expect(
      validateStep("guardian", form).some((i) => i.field === "guardianFullName"),
    ).toBe(true)

    form.selfResponsible = true
    expect(validateStep("guardian", form)).toEqual([])
  })

  it("requires transfer documents only for transfer admissions", () => {
    const form = emptyAdmissionFormState()
    form.admissionType = "new"
    const docs = [
      {
        id: "1",
        documentType: "photo" as const,
        fileName: "a.jpg",
        storagePath: "admin/x/photo/a.jpg",
        mimeType: "image/jpeg",
        byteSize: 10,
      },
      {
        id: "2",
        documentType: "certificate" as const,
        fileName: "b.pdf",
        storagePath: "admin/x/certificate/b.pdf",
        mimeType: "application/pdf",
        byteSize: 10,
      },
      {
        id: "3",
        documentType: "transcript" as const,
        fileName: "c.pdf",
        storagePath: "admin/x/transcript/c.pdf",
        mimeType: "application/pdf",
        byteSize: 10,
      },
    ]

    expect(validateStep("documents", form, undefined, docs)).toEqual([])

    form.admissionType = "transfer"
    expect(
      validateStep("documents", form, undefined, docs).some(
        (i) => i.field === "transfer_documents",
      ),
    ).toBe(true)
  })
})
