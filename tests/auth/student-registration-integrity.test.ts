import { describe, expect, it } from "vitest"

import {
  canDeleteAdmissionDocument,
  enrollmentMatchesAdmission,
  isTransferConsistent,
  nonAdminProfileChangeAllowed,
} from "@/lib/admin/student-registration/integrity"
import { formStateToDbPayload } from "@/lib/admin/student-registration/validate"
import { emptyAdmissionFormState } from "@/lib/admin/student-registration/types"

describe("admission transfer consistency", () => {
  it("keeps is_transfer aligned with admission_type in payloads", () => {
    const form = emptyAdmissionFormState()
    form.admissionType = "transfer"
    const transferPayload = formStateToDbPayload(form)
    expect(transferPayload.is_transfer).toBe(true)
    expect(transferPayload.admission_type).toBe("transfer")
    expect(
      isTransferConsistent(
        transferPayload.admission_type,
        transferPayload.is_transfer,
      ),
    ).toBe(true)

    form.admissionType = "new"
    const newPayload = formStateToDbPayload(form)
    expect(newPayload.is_transfer).toBe(false)
    expect(
      isTransferConsistent(newPayload.admission_type, newPayload.is_transfer),
    ).toBe(true)
  })

  it("rejects contradictory transfer flags", () => {
    expect(isTransferConsistent("new", true)).toBe(false)
    expect(isTransferConsistent("transfer", false)).toBe(false)
    expect(isTransferConsistent(null, true)).toBe(false)
  })
})

describe("admission document deletion protection", () => {
  it("allows deletes on drafts", () => {
    expect(
      canDeleteAdmissionDocument({
        admissionStatus: "draft",
        documentType: "photo",
        admissionType: "new",
      }).ok,
    ).toBe(true)
  })

  it("blocks required docs after registration", () => {
    expect(
      canDeleteAdmissionDocument({
        admissionStatus: "registered",
        documentType: "photo",
        admissionType: "new",
      }).ok,
    ).toBe(false)
    expect(
      canDeleteAdmissionDocument({
        admissionStatus: "registered",
        documentType: "transfer_documents",
        admissionType: "transfer",
      }).ok,
    ).toBe(false)
  })

  it("allows non-required docs on registered admissions", () => {
    expect(
      canDeleteAdmissionDocument({
        admissionStatus: "registered",
        documentType: "other",
        admissionType: "new",
      }).ok,
    ).toBe(true)
    expect(
      canDeleteAdmissionDocument({
        admissionStatus: "registered",
        documentType: "national_id",
        admissionType: "new",
      }).ok,
    ).toBe(true)
  })
})

describe("enrollment ownership / placement", () => {
  const enrollment = {
    id: "enr-1",
    studentId: "stu-1",
    programId: "prog-1",
    academicYearId: "year-1",
    semesterId: "sem-1",
  }

  it("accepts matching placement", () => {
    expect(
      enrollmentMatchesAdmission(
        {
          studentUserId: "stu-1",
          enrollmentId: "enr-1",
          programId: "prog-1",
          academicYearId: "year-1",
          semesterId: "sem-1",
          status: "registered",
        },
        enrollment,
      ).ok,
    ).toBe(true)
  })

  it("rejects student or program mismatches", () => {
    expect(
      enrollmentMatchesAdmission(
        {
          studentUserId: "stu-other",
          enrollmentId: "enr-1",
          programId: "prog-1",
          academicYearId: "year-1",
          semesterId: "sem-1",
          status: "draft",
        },
        enrollment,
      ).ok,
    ).toBe(false)

    expect(
      enrollmentMatchesAdmission(
        {
          studentUserId: "stu-1",
          enrollmentId: "enr-1",
          programId: "prog-other",
          academicYearId: "year-1",
          semesterId: "sem-1",
          status: "draft",
        },
        enrollment,
      ).ok,
    ).toBe(false)
  })
})

describe("profile immutability rules", () => {
  it("blocks non-admin changes to id, status, and must_change_password", () => {
    expect(
      nonAdminProfileChangeAllowed({
        idChanged: false,
        statusChanged: false,
        mustChangePasswordChanged: false,
      }),
    ).toBe(true)

    expect(
      nonAdminProfileChangeAllowed({
        idChanged: true,
        statusChanged: false,
        mustChangePasswordChanged: false,
      }),
    ).toBe(false)

    expect(
      nonAdminProfileChangeAllowed({
        idChanged: false,
        statusChanged: true,
        mustChangePasswordChanged: false,
      }),
    ).toBe(false)

    expect(
      nonAdminProfileChangeAllowed({
        idChanged: false,
        statusChanged: false,
        mustChangePasswordChanged: true,
      }),
    ).toBe(false)
  })
})
