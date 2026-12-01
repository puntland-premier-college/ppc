import { describe, expect, it } from "vitest"

import {
  canAccessRegisteredAdmissionDocument,
  canChangeEnrollmentPlacement,
  canDeleteAdmissionDocument,
  canReconcileOrphanStorageObject,
  canUpdateRegisteredAdmissionFields,
  isTransferConsistent,
  nonAdminProfileChangeAllowed,
} from "@/lib/admin/student-registration/integrity"

describe("registered admission_type immutability", () => {
  it("blocks changing admission_type / is_transfer after registration", () => {
    const result = canUpdateRegisteredAdmissionFields(true, {
      statusChanged: false,
      admissionTypeChanged: true,
      isTransferChanged: true,
      studentUserIdChanged: false,
      enrollmentIdChanged: false,
      facultyIdChanged: false,
      departmentIdChanged: false,
      programIdChanged: false,
      academicYearIdChanged: false,
      semesterIdChanged: false,
      studyLevelChanged: false,
      admissionDateChanged: false,
    })
    expect(result.ok).toBe(false)
  })

  it("allows non-placement field stability on registered rows", () => {
    expect(
      canUpdateRegisteredAdmissionFields(true, {
        statusChanged: false,
        admissionTypeChanged: false,
        isTransferChanged: false,
        studentUserIdChanged: false,
        enrollmentIdChanged: false,
        facultyIdChanged: false,
        departmentIdChanged: false,
        programIdChanged: false,
        academicYearIdChanged: false,
        semesterIdChanged: false,
        studyLevelChanged: false,
        admissionDateChanged: false,
      }).ok,
    ).toBe(true)
  })

  it("still requires transfer consistency for transfer admissions", () => {
    expect(isTransferConsistent("transfer", true)).toBe(true)
    expect(isTransferConsistent("new", true)).toBe(false)
  })
})

describe("required transfer document deletion", () => {
  it("blocks removing required transfer documents after registration", () => {
    expect(
      canDeleteAdmissionDocument({
        admissionStatus: "registered",
        documentType: "transfer_documents",
        admissionType: "transfer",
      }).ok,
    ).toBe(false)
  })

  it("blocks removing photo/certificate/transcript after registration", () => {
    for (const documentType of ["photo", "certificate", "transcript"] as const) {
      expect(
        canDeleteAdmissionDocument({
          admissionStatus: "registered",
          documentType,
          admissionType: "new",
        }).ok,
      ).toBe(false)
    }
  })
})

describe("linked enrollment placement after registration", () => {
  it("blocks program/year/semester changes when registered admission exists", () => {
    expect(
      canChangeEnrollmentPlacement({
        hasRegisteredAdmission: true,
        change: {
          studentIdChanged: false,
          programIdChanged: true,
          academicYearIdChanged: false,
          semesterIdChanged: false,
        },
      }).ok,
    ).toBe(false)
  })

  it("allows status-only style updates when placement is unchanged", () => {
    expect(
      canChangeEnrollmentPlacement({
        hasRegisteredAdmission: true,
        change: {
          studentIdChanged: false,
          programIdChanged: false,
          academicYearIdChanged: false,
          semesterIdChanged: false,
        },
      }).ok,
    ).toBe(true)
  })

  it("allows placement changes when no registered admission links the enrollment", () => {
    expect(
      canChangeEnrollmentPlacement({
        hasRegisteredAdmission: false,
        change: {
          studentIdChanged: false,
          programIdChanged: true,
          academicYearIdChanged: true,
          semesterIdChanged: true,
        },
      }).ok,
    ).toBe(true)
  })
})

describe("registered document access", () => {
  it("allows admin access to registered documents", () => {
    expect(
      canAccessRegisteredAdmissionDocument({
        role: "admin",
        admissionStatus: "registered",
        admissionStudentUserId: "stu-1",
        viewerUserId: "admin-1",
      }),
    ).toBe(true)
  })

  it("allows the owning student to read registered documents only", () => {
    expect(
      canAccessRegisteredAdmissionDocument({
        role: "student",
        admissionStatus: "registered",
        admissionStudentUserId: "stu-1",
        viewerUserId: "stu-1",
      }),
    ).toBe(true)
    expect(
      canAccessRegisteredAdmissionDocument({
        role: "student",
        admissionStatus: "registered",
        admissionStudentUserId: "stu-1",
        viewerUserId: "stu-other",
      }),
    ).toBe(false)
    expect(
      canAccessRegisteredAdmissionDocument({
        role: "student",
        admissionStatus: "draft",
        admissionStudentUserId: "stu-1",
        viewerUserId: "stu-1",
      }),
    ).toBe(false)
  })
})

describe("orphan storage reconciliation policy", () => {
  it("never auto-deletes orphans for registered admissions", () => {
    const decision = canReconcileOrphanStorageObject({
      storagePath: "admin/adm-1/photo/x.jpg",
      admissionId: "adm-1",
      admissionStatus: "registered",
    })
    expect(decision.ok).toBe(true)
    if (decision.ok) expect(decision.action).toBe("report_only")
  })

  it("allows delete reconciliation for draft orphans", () => {
    const decision = canReconcileOrphanStorageObject({
      storagePath: "admin/adm-1/photo/x.jpg",
      admissionId: "adm-1",
      admissionStatus: "draft",
    })
    expect(decision.ok).toBe(true)
    if (decision.ok) expect(decision.action).toBe("delete")
  })
})

describe("admin profile update and password-change immutability", () => {
  it("blocks non-admin status / must_change_password changes", () => {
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

  it("allows non-admin updates that do not touch immutable fields", () => {
    expect(
      nonAdminProfileChangeAllowed({
        idChanged: false,
        statusChanged: false,
        mustChangePasswordChanged: false,
      }),
    ).toBe(true)
  })
})
