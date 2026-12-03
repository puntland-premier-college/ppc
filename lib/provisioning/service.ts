/**
 * Server-only account provisioning for students and instructors.
 *
 * Pipeline (service role after admin gate):
 *   Auth Admin createUser → profiles → user_roles → student_profiles | instructor_profiles
 *
 * Auth Admin API calls are NOT covered by Postgres transactions. On partial
 * failure this module attempts compensation (delete Auth user + reverse DB
 * rows). If compensation fails, it returns ok:false with stage "incomplete"
 * and the userId for operator recovery — never reports success.
 *
 * Never insert into auth.users via SQL. Never assign the admin role here.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import type {
  ProvisionFailure,
  ProvisionInput,
  ProvisionResult,
  ProvisionableRole,
} from "@/lib/provisioning/types"
import {
  validateProvisionInput,
  type NormalizedProvisionInput,
} from "@/lib/provisioning/validate"
import { createPrivilegedClient } from "@/lib/supabase/admin"

export type ProvisioningDeps = {
  loadSession: SessionLoader
  createAdminClient: () => SupabaseClient
}

type AuthCreateResult =
  | { ok: true; userId: string }
  | { ok: false; duplicate: boolean; message: string }

type DbWriteResult = { ok: true } | { ok: false; duplicate: boolean; message: string }

function isUniqueViolation(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  if (error.code === "23505") return true
  return /duplicate key|unique constraint/i.test(error.message ?? "")
}

function failure(
  stage: ProvisionFailure["stage"],
  code: ProvisionFailure["code"],
  message: string,
  extra?: Pick<ProvisionFailure, "userId" | "compensated">,
): ProvisionFailure {
  return { ok: false, stage, code, message, ...extra }
}

async function createAuthUser(
  admin: SupabaseClient,
  input: NormalizedProvisionInput,
): Promise<AuthCreateResult> {
  const { data, error } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.temporaryPassword,
    email_confirm: true,
    user_metadata: {
      full_name: input.fullName,
    },
  })

  if (error || !data.user?.id) {
    const message = error?.message ?? "Auth user creation failed."
    const duplicate = /already (been )?registered|already exists|duplicate/i.test(
      message,
    )
    return { ok: false, duplicate, message: duplicate ? "Email already registered." : "Auth user creation failed." }
  }

  return { ok: true, userId: data.user.id }
}

async function insertProfile(
  admin: SupabaseClient,
  userId: string,
  input: NormalizedProvisionInput,
): Promise<DbWriteResult> {
  const { error } = await admin.from("profiles").insert({
    id: userId,
    full_name: input.fullName,
    email: input.email,
    phone: input.phone,
    date_of_birth: input.dateOfBirth,
    city: input.city,
    country: input.country ?? "Somalia",
    status: input.status,
  })

  if (error) {
    return {
      ok: false,
      duplicate: isUniqueViolation(error),
      message: isUniqueViolation(error)
        ? "Profile already exists for this user."
        : "Failed to create profile.",
    }
  }
  return { ok: true }
}

async function insertRole(
  admin: SupabaseClient,
  userId: string,
  role: ProvisionableRole,
): Promise<DbWriteResult> {
  const { error } = await admin.from("user_roles").insert({
    user_id: userId,
    role,
  })

  if (error) {
    return {
      ok: false,
      duplicate: isUniqueViolation(error),
      message: isUniqueViolation(error)
        ? "Role already assigned."
        : "Failed to assign role.",
    }
  }
  return { ok: true }
}

async function insertSpecializedProfile(
  admin: SupabaseClient,
  userId: string,
  input: NormalizedProvisionInput,
): Promise<DbWriteResult> {
  if (input.role === "student") {
    if (!input.studentNumber) {
      return {
        ok: false,
        duplicate: false,
        message: "Student number is required before creating student profile.",
      }
    }
    const { error } = await admin.from("student_profiles").insert({
      user_id: userId,
      student_number: input.studentNumber,
      admission_date: input.admissionDate ?? null,
      status: input.status,
    })
    if (error) {
      return {
        ok: false,
        duplicate: isUniqueViolation(error),
        message: isUniqueViolation(error)
          ? "Student number already in use."
          : "Failed to create student profile.",
      }
    }
    return { ok: true }
  }

  if (!input.instructorNumber) {
    return {
      ok: false,
      duplicate: false,
      message: "Instructor number is required before creating instructor profile.",
    }
  }
  const { error } = await admin.from("instructor_profiles").insert({
    user_id: userId,
    instructor_number: input.instructorNumber,
    specialization: input.specialization ?? null,
    bio: input.bio ?? null,
    status: input.status,
  })
  if (error) {
    return {
      ok: false,
      duplicate: isUniqueViolation(error),
      message: isUniqueViolation(error)
        ? "Instructor number already in use."
        : "Failed to create instructor profile.",
    }
  }
  return { ok: true }
}

async function numberAlreadyTaken(
  admin: SupabaseClient,
  input: NormalizedProvisionInput,
): Promise<boolean> {
  if (input.role === "student") {
    if (!input.studentNumber) return false
    const { data, error } = await admin
      .from("student_profiles")
      .select("user_id")
      .eq("student_number", input.studentNumber)
      .maybeSingle()
    if (error) return false
    return data !== null
  }

  if (!input.instructorNumber) return false
  const { data, error } = await admin
    .from("instructor_profiles")
    .select("user_id")
    .eq("instructor_number", input.instructorNumber)
    .maybeSingle()
  if (error) return false
  return data !== null
}

/**
 * Race-safe official student ID via DB counter (PPC-YYYY-nnn).
 * Requires migration `allocate_next_student_number` (service_role EXECUTE).
 */
export async function allocateStudentNumber(
  admin: SupabaseClient,
): Promise<{ ok: true; studentNumber: string } | { ok: false; message: string }> {
  const { data, error } = await admin.rpc("allocate_next_student_number")
  if (error || typeof data !== "string" || !data.trim()) {
    return {
      ok: false,
      message:
        "Failed to allocate student number. Ensure Local migrations include allocate_next_student_number.",
    }
  }
  return { ok: true, studentNumber: data.trim().toUpperCase() }
}

/**
 * Race-safe official instructor ID via DB counter (INS-YYYY-nnn).
 * Requires migration `allocate_next_instructor_number` (service_role EXECUTE).
 */
export async function allocateInstructorNumber(
  admin: SupabaseClient,
): Promise<
  { ok: true; instructorNumber: string } | { ok: false; message: string }
> {
  const { data, error } = await admin.rpc("allocate_next_instructor_number")
  if (error || typeof data !== "string" || !data.trim()) {
    return {
      ok: false,
      message:
        "Failed to allocate instructor number. Apply migration allocate_instructor_number on the active Supabase target.",
    }
  }
  return { ok: true, instructorNumber: data.trim().toUpperCase() }
}

/**
 * Compensation after Auth user exists. Best-effort reverse of DB writes then
 * Auth Admin deleteUser. Returns whether the Auth user was removed.
 *
 * Incomplete Auth+DB pairs without successful delete must be treated as
 * recoverable operator work — never as success.
 */
export async function compensatePartialProvision(
  admin: SupabaseClient,
  userId: string,
  role: ProvisionableRole,
): Promise<{ compensated: boolean }> {
  if (role === "student") {
    await admin.from("student_profiles").delete().eq("user_id", userId)
  } else {
    await admin.from("instructor_profiles").delete().eq("user_id", userId)
  }
  await admin.from("user_roles").delete().eq("user_id", userId).eq("role", role)
  await admin.from("profiles").delete().eq("id", userId)

  const { error } = await admin.auth.admin.deleteUser(userId)
  return { compensated: !error }
}

/**
 * Provision a student or instructor account.
 * Requires a verified admin session; uses the service-role client for writes.
 */
export async function provisionAccount(
  rawInput: unknown,
  deps?: Partial<ProvisioningDeps>,
): Promise<ProvisionResult> {
  const loadSession =
    deps?.loadSession ??
    (async () => {
      const { getPortalSession } = await import("@/lib/auth/access")
      return getPortalSession()
    })
  const createAdminClient = deps?.createAdminClient ?? createPrivilegedClient

  const requestedRole = (rawInput as { role?: unknown } | null)?.role
  const authz = await authorizeAdminCaller(loadSession, {
    section: requestedRole === "instructor" ? "instructors" : "students",
    level: "manage",
  })
  if (!authz.ok) {
    return failure("authorize", "forbidden", authz.message)
  }

  const validated = validateProvisionInput(rawInput)
  if (!validated.ok) {
    const roleIssue = validated.issues.find((i) => i.field === "role")
    if (roleIssue) {
      return failure("validate", "unsupported_role", roleIssue.message)
    }
    return failure(
      "validate",
      "invalid_input",
      validated.issues.map((i) => i.message).join(" "),
    )
  }

  let input = validated.value

  let admin: SupabaseClient
  try {
    admin = createAdminClient()
  } catch (error) {
    return failure(
      "authorize",
      "misconfigured",
      error instanceof Error
        ? error.message
        : "Privileged Supabase client is not configured.",
    )
  }

  if (input.role === "student" && !input.studentNumber) {
    const allocated = await allocateStudentNumber(admin)
    if (!allocated.ok) {
      return failure("validate", "misconfigured", allocated.message)
    }
    input = { ...input, studentNumber: allocated.studentNumber }
  }

  if (input.role === "instructor" && !input.instructorNumber) {
    const allocated = await allocateInstructorNumber(admin)
    if (!allocated.ok) {
      return failure("validate", "misconfigured", allocated.message)
    }
    input = { ...input, instructorNumber: allocated.instructorNumber }
  }

  if (await numberAlreadyTaken(admin, input)) {
    return failure(
      "validate",
      "duplicate_number",
      input.role === "student"
        ? "Student number already in use."
        : "Instructor number already in use.",
    )
  }

  const authCreated = await createAuthUser(admin, input)
  if (!authCreated.ok) {
    return failure(
      "auth_user",
      authCreated.duplicate ? "duplicate_email" : "auth_create_failed",
      authCreated.message,
    )
  }

  const userId = authCreated.userId

  const profileWrite = await insertProfile(admin, userId, input)
  if (!profileWrite.ok) {
    const { compensated } = await compensatePartialProvision(
      admin,
      userId,
      input.role,
    )
    return failure(
      compensated ? "profile" : "compensate",
      compensated ? "profile_failed" : "incomplete",
      compensated
        ? profileWrite.message
        : "Provisioning incomplete: Auth user exists and compensation failed. Operator recovery required.",
      { userId, compensated },
    )
  }

  const roleWrite = await insertRole(admin, userId, input.role)
  if (!roleWrite.ok) {
    const { compensated } = await compensatePartialProvision(
      admin,
      userId,
      input.role,
    )
    return failure(
      compensated ? "role" : "compensate",
      compensated ? "role_failed" : "incomplete",
      compensated
        ? roleWrite.message
        : "Provisioning incomplete: Auth user exists and compensation failed. Operator recovery required.",
      { userId, compensated },
    )
  }

  const specialized = await insertSpecializedProfile(admin, userId, input)
  if (!specialized.ok) {
    const { compensated } = await compensatePartialProvision(
      admin,
      userId,
      input.role,
    )
    return failure(
      compensated ? "specialized_profile" : "compensate",
      specialized.duplicate
        ? "duplicate_number"
        : compensated
          ? "specialized_failed"
          : "incomplete",
      compensated
        ? specialized.message
        : "Provisioning incomplete: Auth user exists and compensation failed. Operator recovery required.",
      { userId, compensated },
    )
  }

  return {
    ok: true,
    userId,
    role: input.role,
    email: input.email,
    ...(input.role === "student" && input.studentNumber
      ? { studentNumber: input.studentNumber }
      : {}),
    ...(input.role === "instructor" && input.instructorNumber
      ? { instructorNumber: input.instructorNumber }
      : {}),
  }
}

export async function provisionStudent(
  input: Omit<Extract<ProvisionInput, { role: "student" }>, "role"> & {
    role?: "student"
  },
  deps?: Partial<ProvisioningDeps>,
): Promise<ProvisionResult> {
  return provisionAccount({ ...input, role: "student" }, deps)
}

export async function provisionInstructor(
  input: Omit<Extract<ProvisionInput, { role: "instructor" }>, "role"> & {
    role?: "instructor"
  },
  deps?: Partial<ProvisioningDeps>,
): Promise<ProvisionResult> {
  return provisionAccount({ ...input, role: "instructor" }, deps)
}
