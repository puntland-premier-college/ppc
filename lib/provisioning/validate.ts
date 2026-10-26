import {
  PROVISIONABLE_ROLES,
  type ProfileStatus,
  type ProvisionInput,
  type ProvisionableRole,
} from "@/lib/provisioning/types"

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const STUDENT_NUMBER_RE = /^PPC-\d{4}-\d{3,}$/i
const INSTRUCTOR_NUMBER_RE = /^INS-\d{4}-\d{3,}$/i
const PROFILE_STATUSES: readonly ProfileStatus[] = ["active", "suspended", "inactive"]

export type ValidationIssue = {
  field: string
  message: string
}

export type ValidationOk = {
  ok: true
  value: NormalizedProvisionInput
}

export type ValidationErr = {
  ok: false
  issues: ValidationIssue[]
}

export type ValidationResult = ValidationOk | ValidationErr

export type NormalizedProvisionInput = {
  role: ProvisionableRole
  email: string
  fullName: string
  temporaryPassword: string
  phone: string | null
  dateOfBirth: string | null
  city: string | null
  country: string | null
  status: ProfileStatus
  studentNumber?: string
  admissionDate?: string | null
  instructorNumber?: string
  specialization?: string | null
  bio?: string | null
}

function trimOptional(value: string | undefined): string | null {
  if (value === undefined) return null
  const t = value.trim()
  return t.length === 0 ? null : t
}

function isProvisionableRole(value: unknown): value is ProvisionableRole {
  return (
    typeof value === "string" &&
    (PROVISIONABLE_ROLES as readonly string[]).includes(value)
  )
}

/**
 * Pure server-side validation. Rejects arbitrary roles and unsafe/empty fields.
 * Does not touch Auth or the database.
 */
export function validateProvisionInput(raw: unknown): ValidationResult {
  const issues: ValidationIssue[] = []

  if (raw === null || typeof raw !== "object") {
    return {
      ok: false,
      issues: [{ field: "input", message: "Provisioning input must be an object." }],
    }
  }

  const input = raw as Record<string, unknown>
  const roleRaw = input.role

  if (!isProvisionableRole(roleRaw)) {
    return {
      ok: false,
      issues: [
        {
          field: "role",
          message: "Only student or instructor accounts can be provisioned.",
        },
      ],
    }
  }

  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : ""
  const fullName =
    typeof input.fullName === "string" ? input.fullName.trim() : ""
  const temporaryPassword =
    typeof input.temporaryPassword === "string" ? input.temporaryPassword : ""

  if (!email || !EMAIL_RE.test(email)) {
    issues.push({ field: "email", message: "A valid email is required." })
  }
  if (fullName.length < 2) {
    issues.push({ field: "fullName", message: "Full name is required." })
  }
  if (temporaryPassword.length < 8) {
    issues.push({
      field: "temporaryPassword",
      message: "Temporary password must be at least 8 characters.",
    })
  }

  let status: ProfileStatus = "active"
  if (input.status !== undefined) {
    if (PROFILE_STATUSES.includes(input.status as ProfileStatus)) {
      status = input.status as ProfileStatus
    } else {
      issues.push({
        field: "status",
        message: "Status must be active, suspended, or inactive.",
      })
    }
  }

  const phone = trimOptional(
    typeof input.phone === "string" ? input.phone : undefined,
  )
  const dateOfBirth = trimOptional(
    typeof input.dateOfBirth === "string" ? input.dateOfBirth : undefined,
  )
  const city = trimOptional(
    typeof input.city === "string" ? input.city : undefined,
  )
  const country = trimOptional(
    typeof input.country === "string" ? input.country : undefined,
  )

  if (roleRaw === "student") {
    // Optional: when omitted, provisionAccount allocates via DB RPC.
    let studentNumber: string | undefined
    if (typeof input.studentNumber === "string" && input.studentNumber.trim()) {
      studentNumber = input.studentNumber.trim().toUpperCase()
      if (!STUDENT_NUMBER_RE.test(studentNumber)) {
        issues.push({
          field: "studentNumber",
          message: "Student number must match PPC-YYYY-nnn (e.g. PPC-2026-001).",
        })
      }
    }
    const admissionDate = trimOptional(
      typeof input.admissionDate === "string" ? input.admissionDate : undefined,
    )

    if (issues.length > 0) {
      return { ok: false, issues }
    }

    return {
      ok: true,
      value: {
        role: "student",
        email,
        fullName,
        temporaryPassword,
        phone,
        dateOfBirth,
        city,
        country,
        status,
        ...(studentNumber ? { studentNumber } : {}),
        admissionDate,
      },
    }
  }

  // Optional: when omitted, provisionAccount allocates via DB RPC.
  let instructorNumber: string | undefined
  if (typeof input.instructorNumber === "string" && input.instructorNumber.trim()) {
    instructorNumber = input.instructorNumber.trim().toUpperCase()
    if (!INSTRUCTOR_NUMBER_RE.test(instructorNumber)) {
      issues.push({
        field: "instructorNumber",
        message: "Instructor number must match INS-YYYY-nnn (e.g. INS-2026-001).",
      })
    }
  }

  const specialization = trimOptional(
    typeof input.specialization === "string" ? input.specialization : undefined,
  )
  const bio = trimOptional(
    typeof input.bio === "string" ? input.bio : undefined,
  )

  if (issues.length > 0) {
    return { ok: false, issues }
  }

  return {
    ok: true,
    value: {
      role: "instructor",
      email,
      fullName,
      temporaryPassword,
      phone,
      dateOfBirth,
      city,
      country,
      status,
      ...(instructorNumber ? { instructorNumber } : {}),
      specialization,
      bio,
    },
  }
}

/** Narrow helper for typed call sites that already have ProvisionInput. */
export function validateTypedProvisionInput(
  input: ProvisionInput,
): ValidationResult {
  return validateProvisionInput(input)
}
