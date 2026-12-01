/**
 * Pure integrity helpers for admission registration (unit-testable).
 * Mirrors DB rules for transfer consistency and enrollment ownership.
 */

export type EnrollmentPlacement = {
  id: string
  studentId: string
  programId: string
  academicYearId: string | null
  semesterId: string | null
}

export type AdmissionPlacement = {
  studentUserId: string | null
  enrollmentId: string | null
  programId: string | null
  academicYearId: string | null
  semesterId: string | null
  status: string
}

export function isTransferConsistent(
  admissionType: string | null | undefined,
  isTransfer: boolean,
): boolean {
  if (admissionType == null || admissionType === "") {
    return isTransfer === false
  }
  if (admissionType === "new") return isTransfer === false
  if (admissionType === "transfer") return isTransfer === true
  return false
}

export function enrollmentMatchesAdmission(
  admission: AdmissionPlacement,
  enrollment: EnrollmentPlacement,
): { ok: true } | { ok: false; message: string } {
  if (admission.enrollmentId && admission.enrollmentId !== enrollment.id) {
    return { ok: false, message: "Enrollment id does not match admission." }
  }
  if (
    admission.studentUserId &&
    admission.studentUserId !== enrollment.studentId
  ) {
    return {
      ok: false,
      message: "Enrollment student_id must match admission student_user_id.",
    }
  }
  if (admission.programId && admission.programId !== enrollment.programId) {
    return {
      ok: false,
      message: "Enrollment program_id must match admission program_id.",
    }
  }
  if (
    admission.academicYearId &&
    admission.academicYearId !== (enrollment.academicYearId ?? "")
  ) {
    return {
      ok: false,
      message:
        "Enrollment academic_year_id must match admission academic_year_id.",
    }
  }
  if (
    admission.semesterId &&
    admission.semesterId !== (enrollment.semesterId ?? "")
  ) {
    return {
      ok: false,
      message: "Enrollment semester_id must match admission semester_id.",
    }
  }
  if (admission.status === "registered") {
    if (
      admission.programId !== enrollment.programId ||
      admission.academicYearId !== (enrollment.academicYearId ?? null) ||
      admission.semesterId !== (enrollment.semesterId ?? null) ||
      admission.studentUserId !== enrollment.studentId
    ) {
      return {
        ok: false,
        message:
          "Registered admission placement must exactly match the linked enrollment.",
      }
    }
  }
  return { ok: true }
}

/** Required document types that must not be deleted after registration. */
export function isRequiredRegisteredDocument(
  documentType: string,
  admissionType: string | null | undefined,
): boolean {
  if (
    documentType === "photo" ||
    documentType === "certificate" ||
    documentType === "transcript"
  ) {
    return true
  }
  if (documentType === "transfer_documents" && admissionType === "transfer") {
    return true
  }
  return false
}

export function canDeleteAdmissionDocument(input: {
  admissionStatus: string
  documentType: string
  admissionType: string | null | undefined
}): { ok: true } | { ok: false; message: string } {
  if (input.admissionStatus !== "registered") {
    return { ok: true }
  }
  if (isRequiredRegisteredDocument(input.documentType, input.admissionType)) {
    return {
      ok: false,
      message:
        "Required admission documents cannot be deleted after registration.",
    }
  }
  return { ok: true }
}

export type ProfileImmutabilityChange = {
  idChanged: boolean
  statusChanged: boolean
  mustChangePasswordChanged: boolean
}

export function nonAdminProfileChangeAllowed(
  change: ProfileImmutabilityChange,
): boolean {
  return (
    !change.idChanged &&
    !change.statusChanged &&
    !change.mustChangePasswordChanged
  )
}

/** Fields that must not change once an admission is registered. */
export type RegisteredAdmissionFieldChange = {
  statusChanged: boolean
  admissionTypeChanged: boolean
  isTransferChanged: boolean
  studentUserIdChanged: boolean
  enrollmentIdChanged: boolean
  facultyIdChanged: boolean
  departmentIdChanged: boolean
  programIdChanged: boolean
  academicYearIdChanged: boolean
  semesterIdChanged: boolean
  studyLevelChanged: boolean
  admissionDateChanged: boolean
}

export function canUpdateRegisteredAdmissionFields(
  wasRegistered: boolean,
  change: RegisteredAdmissionFieldChange,
): { ok: true } | { ok: false; message: string } {
  if (!wasRegistered) return { ok: true }
  const blocked =
    change.statusChanged ||
    change.admissionTypeChanged ||
    change.isTransferChanged ||
    change.studentUserIdChanged ||
    change.enrollmentIdChanged ||
    change.facultyIdChanged ||
    change.departmentIdChanged ||
    change.programIdChanged ||
    change.academicYearIdChanged ||
    change.semesterIdChanged ||
    change.studyLevelChanged ||
    change.admissionDateChanged
  if (blocked) {
    return {
      ok: false,
      message:
        "Registered admissions cannot change type, transfer flag, student link, enrollment, or academic placement.",
    }
  }
  return { ok: true }
}

export type EnrollmentPlacementChange = {
  studentIdChanged: boolean
  programIdChanged: boolean
  academicYearIdChanged: boolean
  semesterIdChanged: boolean
}

/**
 * Placement changes are blocked when a registered admission links the enrollment.
 * Status / dates remain editable for academic administration.
 */
export function canChangeEnrollmentPlacement(input: {
  hasRegisteredAdmission: boolean
  change: EnrollmentPlacementChange
}): { ok: true } | { ok: false; message: string } {
  const placementChanged =
    input.change.studentIdChanged ||
    input.change.programIdChanged ||
    input.change.academicYearIdChanged ||
    input.change.semesterIdChanged
  if (input.hasRegisteredAdmission && placementChanged) {
    return {
      ok: false,
      message:
        "Cannot change student/program/year/semester on an enrollment linked to a registered admission.",
    }
  }
  return { ok: true }
}

export type DocumentAccessRole = "admin" | "student" | "other"

export function canAccessRegisteredAdmissionDocument(input: {
  role: DocumentAccessRole
  admissionStatus: string
  admissionStudentUserId: string | null
  viewerUserId: string
}): boolean {
  if (input.role === "admin") return true
  if (input.role !== "student") return false
  return (
    input.admissionStatus === "registered" &&
    input.admissionStudentUserId === input.viewerUserId
  )
}

/** Orphan storage objects: present in Storage but not in metadata. */
export type OrphanStorageCandidate = {
  storagePath: string
  admissionId: string | null
  admissionStatus: string | null
}

/**
 * Reconciliation rule: never auto-delete orphans for registered admissions.
 * Draft/submitted/under_review orphans may be removed by an authorized admin job.
 */
export function canReconcileOrphanStorageObject(
  candidate: OrphanStorageCandidate,
): { ok: true; action: "delete" | "report_only" } | { ok: false; message: string } {
  if (!candidate.admissionId) {
    return { ok: true, action: "report_only" }
  }
  if (candidate.admissionStatus === "registered") {
    return { ok: true, action: "report_only" }
  }
  if (
    candidate.admissionStatus === "draft" ||
    candidate.admissionStatus === "submitted" ||
    candidate.admissionStatus === "under_review"
  ) {
    return { ok: true, action: "delete" }
  }
  return { ok: true, action: "report_only" }
}
