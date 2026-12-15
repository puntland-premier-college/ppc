import { describe, expect, it } from "vitest"

import { emptyAdmissionFormState } from "@/lib/admin/student-registration/types"
import {
  MAX_STUDENT_AGE,
  MIN_STUDENT_AGE,
  isoYearsBefore,
  validateStep,
} from "@/lib/admin/student-registration/validate"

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

  it("accepts uploaded documents for new and transfer admissions", () => {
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

    // Documents are optional, also for transfers.
    form.admissionType = "transfer"
    expect(validateStep("documents", form, undefined, docs)).toEqual([])
  })

  it("lets a student be registered without any documents", () => {
    const form = emptyAdmissionFormState()
    form.admissionType = "new"
    expect(validateStep("documents", form, undefined, [])).toEqual([])
    expect(validateStep("documents", form, undefined, undefined)).toEqual([])
    form.admissionType = "transfer"
    expect(validateStep("documents", form, undefined, [])).toEqual([])
  })
})

describe("date of birth age limits", () => {
  function personal(dateOfBirth: string) {
    const form = emptyAdmissionFormState()
    form.firstName = "Amina"
    form.lastName = "Hassan"
    form.gender = "female"
    form.nationality = "Somali"
    form.dateOfBirth = dateOfBirth
    return validateStep("personal", form).filter((i) => i.field === "dateOfBirth")
  }

  it("rejects today's date (the student would be 0 years old)", () => {
    const today = new Date().toISOString().slice(0, 10)
    expect(personal(today)[0]?.message).toMatch(new RegExp(`at least ${MIN_STUDENT_AGE}`))
  })

  it("accepts a student who turns the minimum age today", () => {
    expect(personal(isoYearsBefore(MIN_STUDENT_AGE))).toEqual([])
  })

  it("rejects a student one day short of the minimum age", () => {
    const limit = isoYearsBefore(MIN_STUDENT_AGE)
    const dayAfter = new Date(`${limit}T00:00:00Z`)
    dayAfter.setUTCDate(dayAfter.getUTCDate() + 1)
    expect(personal(dayAfter.toISOString().slice(0, 10))).toHaveLength(1)
  })

  it("rejects century typos beyond the maximum age", () => {
    expect(personal("1906-05-10")[0]?.message).toMatch(new RegExp(`more than ${MAX_STUDENT_AGE} years`))
  })
})

describe("isoYearsBefore", () => {
  it("subtracts whole years", () => {
    expect(isoYearsBefore(14, "2026-12-01")).toBe("2012-12-01")
  })

  it("maps 29 Feb to 28 Feb in a non-leap year", () => {
    expect(isoYearsBefore(1, "2028-02-29")).toBe("2027-02-28")
  })
})
