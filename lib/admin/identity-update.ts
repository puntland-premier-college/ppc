/**
 * Server-only admin identity updates (session client + RLS).
 * Atomic writes go through SECURITY INVOKER RPCs (single transaction).
 * Never import from Client Components. Never use a privileged admin client here.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import {
  mapAccountStatus,
  parseCityCountry,
} from "@/lib/provisioning/admin-actions"
import { createClient } from "@/lib/supabase/server"

export type IdentityUpdateCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "db_error"

export type IdentityUpdateResult =
  | { ok: true; message: string; id: string }
  | { ok: false; code: IdentityUpdateCode; message: string }

export type IdentityUpdateDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

const STUDENT_NUMBER_RE = /^PPC-\d{4}-\d{3,}$/i
const INSTRUCTOR_NUMBER_RE = /^INS-\d{4}-\d{3,}$/i
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Columns written by admin_update_student_identity / profiles portion. */
export const PROFILE_UPDATE_ALLOWLIST = [
  "full_name",
  "phone",
  "city",
  "country",
  "date_of_birth",
  "status",
] as const

export const STUDENT_EXTENSION_UPDATE_ALLOWLIST = ["status"] as const

export const INSTRUCTOR_EXTENSION_UPDATE_ALLOWLIST = [
  "specialization",
  "bio",
  "status",
] as const

export const STUDENT_IDENTITY_RPC = "admin_update_student_identity"
export const INSTRUCTOR_IDENTITY_RPC = "admin_update_instructor_identity"

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function trimOrNull(value: string): string | null {
  const t = value.trim()
  return t.length === 0 ? null : t
}

function validateDate(raw: string): string | null | undefined {
  const t = raw.trim()
  if (!t) return null
  if (!DATE_RE.test(t)) return undefined
  const d = new Date(`${t}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return undefined
  if (d.toISOString().slice(0, 10) !== t) return undefined
  return t
}

async function resolveClient(
  deps: IdentityUpdateDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

/**
 * Update a student identity row keyed by official student_number.
 * Atomic via admin_update_student_identity (SECURITY INVOKER RPC).
 */
export async function runUpdateStudentIdentity(
  formData: FormData,
  deps: IdentityUpdateDeps = {},
): Promise<IdentityUpdateResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "students", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const studentNumber = str(formData, "studentNumber").trim().toUpperCase()
  const firstName = str(formData, "firstName").trim()
  const lastName = str(formData, "lastName").trim()
  const fullName = [firstName, lastName].filter(Boolean).join(" ").trim()
  const phone = trimOrNull(str(formData, "phone"))
  const { city, country } = parseCityCountry(str(formData, "cityCountry"))
  const dateOfBirth = validateDate(str(formData, "dateOfBirth"))
  const status = mapAccountStatus(str(formData, "accountStatus"))

  if (!studentNumber || !STUDENT_NUMBER_RE.test(studentNumber)) {
    return {
      ok: false,
      code: "validation",
      message: "A valid student ID is required.",
    }
  }
  if (fullName.length < 2) {
    return {
      ok: false,
      code: "validation",
      message: "First and last name are required.",
    }
  }
  if (dateOfBirth === undefined) {
    return {
      ok: false,
      code: "validation",
      message: "Date of birth must be a valid YYYY-MM-DD value.",
    }
  }
  if (!status) {
    return {
      ok: false,
      code: "validation",
      message: "Account status must be Active, Pending, or Suspended.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data, error } = await supabase.rpc(STUDENT_IDENTITY_RPC, {
      p_student_number: studentNumber,
      p_full_name: fullName,
      p_phone: phone,
      p_city: city ?? null,
      p_country: country ?? "Somalia",
      p_date_of_birth: dateOfBirth,
      p_status: status,
    })

    if (error) {
      return {
        ok: false,
        code: "db_error",
        message: "Student profile could not be updated.",
      }
    }
    if (data === null || data === undefined || data === "") {
      return {
        ok: false,
        code: "not_found",
        message: "Student record was not found.",
      }
    }

    return {
      ok: true,
      id: String(data),
      message: "Student updated successfully.",
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "Student profile could not be updated.",
    }
  }
}

/**
 * Update an instructor identity row keyed by official instructor_number.
 * Atomic via admin_update_instructor_identity (SECURITY INVOKER RPC).
 */
export async function runUpdateInstructorIdentity(
  formData: FormData,
  deps: IdentityUpdateDeps = {},
): Promise<IdentityUpdateResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "instructors", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const instructorNumber = str(formData, "instructorNumber").trim().toUpperCase()
  const firstName = str(formData, "firstName").trim()
  const lastName = str(formData, "lastName").trim()
  const fullName = [firstName, lastName].filter(Boolean).join(" ").trim()
  const phone = trimOrNull(str(formData, "phone"))
  const { city, country } = parseCityCountry(str(formData, "cityCountry"))
  const dateOfBirth = validateDate(str(formData, "dateOfBirth"))
  const status = mapAccountStatus(str(formData, "accountStatus"))
  const specialization = trimOrNull(str(formData, "specialization"))
  const bio = trimOrNull(str(formData, "bio"))

  if (!instructorNumber || !INSTRUCTOR_NUMBER_RE.test(instructorNumber)) {
    return {
      ok: false,
      code: "validation",
      message: "A valid instructor ID is required.",
    }
  }
  if (fullName.length < 2) {
    return {
      ok: false,
      code: "validation",
      message: "First and last name are required.",
    }
  }
  if (dateOfBirth === undefined) {
    return {
      ok: false,
      code: "validation",
      message: "Date of birth must be a valid YYYY-MM-DD value.",
    }
  }
  if (!status) {
    return {
      ok: false,
      code: "validation",
      message: "Account status must be Active, Pending, or Suspended.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data, error } = await supabase.rpc(INSTRUCTOR_IDENTITY_RPC, {
      p_instructor_number: instructorNumber,
      p_full_name: fullName,
      p_phone: phone,
      p_city: city ?? null,
      p_country: country ?? "Somalia",
      p_date_of_birth: dateOfBirth,
      p_status: status,
      p_specialization: specialization,
      p_bio: bio,
    })

    if (error) {
      return {
        ok: false,
        code: "db_error",
        message: "Instructor profile could not be updated.",
      }
    }
    if (data === null || data === undefined || data === "") {
      return {
        ok: false,
        code: "not_found",
        message: "Instructor record was not found.",
      }
    }

    return {
      ok: true,
      id: String(data),
      message: "Instructor updated successfully.",
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "Instructor profile could not be updated.",
    }
  }
}
