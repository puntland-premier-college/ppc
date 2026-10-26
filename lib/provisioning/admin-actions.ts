/**
 * Testable orchestration for admin account-provisioning Server Actions.
 * Privileged writes stay behind an explicit server opt-in flag and validated
 * credentials for the selected PPC_SUPABASE_ENV target (local or cloud).
 */

import { readSupabaseTargetMode } from "@/lib/auth/supabase-target"
import type {
  ProvisionActionFailure,
  ProvisionActionResult,
  ProvisionActionSuccess,
} from "@/lib/provisioning/action-result"
import {
  provisionInstructor,
  provisionStudent,
  type ProvisioningDeps,
} from "@/lib/provisioning/service"
import type { ProfileStatus, ProvisionResult } from "@/lib/provisioning/types"
import { readPrivilegedSupabaseEnv } from "@/lib/supabase/admin"

export type {
  ProvisionActionFailure,
  ProvisionActionResult,
  ProvisionActionSuccess,
}

/** Fail-closed opt-in. Real Auth/DB provisioning writes require this exact value. */
export const PROVISIONING_WRITES_ENV = "PPC_ALLOW_ACCOUNT_PROVISIONING"
export const PROVISIONING_WRITES_VALUE = "server"

export type AdminProvisionActionDeps = Partial<ProvisioningDeps> & {
  /**
   * Override write gate (unit tests only).
   * When omitted, env opt-in + target mode + privileged credential checks apply.
   */
  writesEnabled?: boolean
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>
}

export function areProvisioningWritesEnabled(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): boolean {
  return env[PROVISIONING_WRITES_ENV]?.trim() === PROVISIONING_WRITES_VALUE
}

/**
 * Fail-closed gate for Server Actions: explicit opt-in and validated
 * service-role credentials for the selected PPC_SUPABASE_ENV target
 * (local Docker or Cloud). Opt-in alone is never enough without credentials.
 */
export function getProvisioningWriteGate(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): { ok: true } | { ok: false; message: string } {
  if (!areProvisioningWritesEnabled(env)) {
    return {
      ok: false,
      message:
        "Account provisioning writes are not enabled on this server. Set PPC_ALLOW_ACCOUNT_PROVISIONING=server when intentionally creating accounts (PPC_SUPABASE_ENV=local or cloud). Prefer a shell-session override; remove the flag when finished.",
    }
  }

  const mode = readSupabaseTargetMode(env)
  if (!mode.ok) {
    return { ok: false, message: mode.message }
  }

  const privileged = readPrivilegedSupabaseEnv(env)
  if (!privileged.ok) {
    return { ok: false, message: privileged.message }
  }

  return { ok: true }
}

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

/** Map UI account-status labels to profile status. Pending → inactive (no pending in schema). */
export function mapAccountStatus(raw: string): ProfileStatus | undefined {
  const normalized = raw.trim().toLowerCase()
  if (!normalized) return undefined
  if (normalized === "active") return "active"
  if (normalized === "suspended") return "suspended"
  if (normalized === "inactive" || normalized === "pending" || normalized === "completed") {
    return "inactive"
  }
  return undefined
}

/** Split "City, Country" into parts; default country Somalia when omitted. */
export function parseCityCountry(raw: string): { city?: string; country?: string } {
  const trimmed = raw.trim()
  if (!trimmed) return {}
  const comma = trimmed.indexOf(",")
  if (comma === -1) return { city: trimmed }
  const city = trimmed.slice(0, comma).trim()
  const country = trimmed.slice(comma + 1).trim()
  return {
    ...(city ? { city } : {}),
    ...(country ? { country } : {}),
  }
}

export function toSafeActionResult(
  result: ProvisionResult,
  role: "student" | "instructor",
): ProvisionActionResult {
  if (result.ok) {
    if (role === "student") {
      const idSuffix = result.studentNumber
        ? ` Student ID ${result.studentNumber}.`
        : ""
      return {
        ok: true,
        role: result.role,
        email: result.email,
        userId: result.userId,
        message: `Student account created for ${result.email}.${idSuffix}`,
        ...(result.studentNumber
          ? { studentNumber: result.studentNumber }
          : {}),
      }
    }
    const idSuffix = result.instructorNumber
      ? ` Instructor ID ${result.instructorNumber}.`
      : ""
    return {
      ok: true,
      role: result.role,
      email: result.email,
      userId: result.userId,
      message: `Instructor account created for ${result.email}.${idSuffix}`,
      ...(result.instructorNumber
        ? { instructorNumber: result.instructorNumber }
        : {}),
    }
  }

  return {
    ok: false,
    code: result.code,
    message: result.message,
    ...(result.compensated !== undefined
      ? { compensated: result.compensated }
      : {}),
  }
}

function writesDisabledResult(message?: string): ProvisionActionFailure {
  return {
    ok: false,
    code: "misconfigured",
    message:
      message ??
      "Account provisioning writes are not enabled on this server. Set PPC_ALLOW_ACCOUNT_PROVISIONING=server when intentionally creating accounts (PPC_SUPABASE_ENV=local or cloud). Prefer a shell-session override; remove the flag when finished.",
  }
}

/**
 * Strip secrets from FormData keys we never echo back.
 * Used in tests to assert password is not present on results.
 */
export function assertActionResultHasNoSecrets(
  result: ProvisionActionResult,
  formPassword?: string,
): void {
  const serialized = JSON.stringify(result)
  if (formPassword && formPassword.length > 0) {
    if (serialized.includes(formPassword)) {
      throw new Error("Provision action result must not include the temporary password.")
    }
  }
  if (/SUPABASE_SERVICE_ROLE_KEY|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\./.test(serialized)) {
    throw new Error("Provision action result must not include service-role material.")
  }
}

function resolveWritesGate(
  deps: AdminProvisionActionDeps,
  env: NodeJS.ProcessEnv | Record<string, string | undefined>,
): ProvisionActionFailure | null {
  if (deps.writesEnabled === false) {
    return writesDisabledResult()
  }
  if (deps.writesEnabled === true) {
    // Unit-test override: skip env/local credential checks.
    return null
  }
  const gate = getProvisioningWriteGate(env)
  if (!gate.ok) {
    return writesDisabledResult(gate.message)
  }
  return null
}

export async function runCreateStudentAccount(
  formData: FormData,
  deps: AdminProvisionActionDeps = {},
): Promise<ProvisionActionResult> {
  const env = deps.env ?? process.env
  const gateFailure = resolveWritesGate(deps, env)
  if (gateFailure) return gateFailure

  const firstName = str(formData, "firstName").trim()
  const lastName = str(formData, "lastName").trim()
  const fullName = [firstName, lastName].filter(Boolean).join(" ").trim()
  const { city, country } = parseCityCountry(str(formData, "cityCountry"))
  const status = mapAccountStatus(str(formData, "accountStatus"))

  // Student ID is allocated server-side — ignore any client-supplied value.
  const result = await provisionStudent(
    {
      email: str(formData, "email"),
      fullName,
      temporaryPassword: str(formData, "temporaryPassword"),
      phone: str(formData, "phone") || undefined,
      dateOfBirth: str(formData, "dateOfBirth") || undefined,
      city,
      country,
      admissionDate: str(formData, "admissionDate") || undefined,
      status,
    },
    {
      loadSession: deps.loadSession,
      createAdminClient: deps.createAdminClient,
    },
  )

  const safe = toSafeActionResult(result, "student")
  assertActionResultHasNoSecrets(safe, str(formData, "temporaryPassword"))
  return safe
}

export async function runCreateInstructorAccount(
  formData: FormData,
  deps: AdminProvisionActionDeps = {},
): Promise<ProvisionActionResult> {
  const env = deps.env ?? process.env
  const gateFailure = resolveWritesGate(deps, env)
  if (gateFailure) return gateFailure

  const firstName = str(formData, "firstName").trim()
  const lastName = str(formData, "lastName").trim()
  const fullName = [firstName, lastName].filter(Boolean).join(" ").trim()
  const { city, country } = parseCityCountry(str(formData, "cityCountry"))
  const status = mapAccountStatus(str(formData, "accountStatus"))

  // Instructor ID is allocated server-side — ignore any client-supplied value.
  const result = await provisionInstructor(
    {
      email: str(formData, "email"),
      fullName,
      temporaryPassword: str(formData, "temporaryPassword"),
      phone: str(formData, "phone") || undefined,
      dateOfBirth: str(formData, "dateOfBirth") || undefined,
      city,
      country,
      specialization: str(formData, "specialization") || undefined,
      bio: str(formData, "bio") || undefined,
      status,
    },
    {
      loadSession: deps.loadSession,
      createAdminClient: deps.createAdminClient,
    },
  )

  const safe = toSafeActionResult(result, "instructor")
  assertActionResultHasNoSecrets(safe, str(formData, "temporaryPassword"))
  return safe
}
