/** Roles the provisioning pipeline may assign. Admin is never self-assigned here. */
export const PROVISIONABLE_ROLES = ["student", "instructor"] as const

export type ProvisionableRole = (typeof PROVISIONABLE_ROLES)[number]

export type ProfileStatus = "active" | "suspended" | "inactive"

export type ProvisionStudentInput = {
  role: "student"
  email: string
  fullName: string
  /**
   * Optional official ID. When omitted, the server allocates via
   * `allocate_next_student_number()` (PPC-YYYY-nnn). Never trust browser generation.
   */
  studentNumber?: string
  temporaryPassword: string
  phone?: string
  dateOfBirth?: string
  city?: string
  country?: string
  admissionDate?: string
  status?: ProfileStatus
}

export type ProvisionInstructorInput = {
  role: "instructor"
  email: string
  fullName: string
  /**
   * Optional official ID. When omitted, the server allocates via
   * `allocate_next_instructor_number()` (INS-YYYY-nnn). Never trust browser generation.
   */
  instructorNumber?: string
  temporaryPassword: string
  phone?: string
  dateOfBirth?: string
  city?: string
  country?: string
  specialization?: string
  bio?: string
  status?: ProfileStatus
}

export type ProvisionInput = ProvisionStudentInput | ProvisionInstructorInput

export type ProvisionStage =
  | "authorize"
  | "validate"
  | "auth_user"
  | "profile"
  | "role"
  | "specialized_profile"
  | "compensate"

export type ProvisionSuccess = {
  ok: true
  userId: string
  role: ProvisionableRole
  email: string
  /** Present for student provisions (allocated or caller-supplied). */
  studentNumber?: string
  /** Present for instructor provisions. */
  instructorNumber?: string
}

export type ProvisionFailure = {
  ok: false
  stage: ProvisionStage
  code:
    | "forbidden"
    | "invalid_input"
    | "unsupported_role"
    | "duplicate_email"
    | "duplicate_number"
    | "auth_create_failed"
    | "profile_failed"
    | "role_failed"
    | "specialized_failed"
    | "incomplete"
    | "misconfigured"
  /** Safe operator message — never includes secrets or passwords. */
  message: string
  /** Auth user id if created before failure. */
  userId?: string
  /** True when Auth user delete compensation succeeded. */
  compensated?: boolean
}

export type ProvisionResult = ProvisionSuccess | ProvisionFailure
