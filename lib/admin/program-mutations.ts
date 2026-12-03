/**
 * Server-only admin program create/update (session client + RLS).
 * Never import from Client Components. Never use a privileged admin client here.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  toDbProgramStatus,
  toDbProgramType,
} from "@/lib/admin/programs"
import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type ProgramMutationCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "duplicate"
  | "db_error"
  | "privilege"

export type ProgramMutationResult =
  | { ok: true; message: string; code: string }
  | { ok: false; code: ProgramMutationCode; message: string }

export type ProgramMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

/** Uppercase program codes: letters first, then letters/digits/hyphen, 2–16 chars. */
export const PROGRAM_CODE_RE = /^[A-Z][A-Z0-9-]{1,15}$/

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function trimOrNull(value: string): string | null {
  const t = value.trim()
  return t.length === 0 ? null : t
}

async function resolveClient(
  deps: ProgramMutationDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function mapWriteError(error: {
  code?: string
  message?: string
}): ProgramMutationResult {
  const pg = error.code ?? ""
  const msg = (error.message ?? "").toLowerCase()
  if (pg === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
    return {
      ok: false,
      code: "duplicate",
      message: "A program with this code already exists.",
    }
  }
  if (
    pg === "42501" ||
    msg.includes("permission denied") ||
    msg.includes("privilege")
  ) {
    return {
      ok: false,
      code: "privilege",
      message:
        "Program writes are not granted for this environment yet. Apply the programs admin write grants migration locally, then retry.",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: "The program could not be saved. Please try again.",
  }
}

type ValidatedProgramFields = {
  name: string
  programType: "bachelor" | "diploma" | "short_course"
  description: string | null
  duration: string | null
  status: "active" | "inactive" | "archived"
  /** Empty string means Unassigned (null). */
  departmentId: string | null
}

function validateSharedFields(
  formData: FormData,
):
  | { ok: true; fields: ValidatedProgramFields }
  | { ok: false; result: ProgramMutationResult } {
  const name = str(formData, "name").trim()
  const programType = toDbProgramType(str(formData, "programType"))
  const description = trimOrNull(str(formData, "description"))
  const duration = trimOrNull(str(formData, "duration"))
  const status = toDbProgramStatus(str(formData, "status"))
  const departmentRaw = str(formData, "departmentId").trim()
  const departmentId = departmentRaw.length === 0 ? null : departmentRaw

  if (name.length < 2) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Program name is required.",
      },
    }
  }
  if (!programType) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Program type must be Bachelor Degree, Diploma, or Short Course.",
      },
    }
  }
  if (!status) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Status must be Draft, Active, or Archived.",
      },
    }
  }

  return {
    ok: true,
    fields: { name, programType, description, duration, status, departmentId },
  }
}

async function assertActiveDepartment(
  supabase: SupabaseClient,
  departmentId: string | null,
): Promise<ProgramMutationResult | null> {
  if (!departmentId) return null
  const { data, error } = await supabase
    .from("departments")
    .select("id, status")
    .eq("id", departmentId)
    .maybeSingle()
  if (error) {
    const msg = (error.message ?? "").toLowerCase()
    if (
      msg.includes("could not find the table") ||
      msg.includes("schema cache") ||
      error.code === "42P01" ||
      error.code === "PGRST205"
    ) {
      return {
        ok: false,
        code: "validation",
        message:
          "Departments are not available yet. Leave department Unassigned until Phase 2 migrations are applied.",
      }
    }
    return mapWriteError(error)
  }
  if (!data) {
    return {
      ok: false,
      code: "validation",
      message: "Selected department was not found.",
    }
  }
  if (String(data.status) !== "active") {
    return {
      ok: false,
      code: "validation",
      message: "Assign programs only to an active department.",
    }
  }
  return null
}

/**
 * Create a program row. Code is unique (DB constraint).
 */
export async function runCreateProgram(
  formData: FormData,
  deps: ProgramMutationDeps = {},
): Promise<ProgramMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "academics", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const code = str(formData, "code").trim().toUpperCase()
  if (!code || !PROGRAM_CODE_RE.test(code)) {
    return {
      ok: false,
      code: "validation",
      message:
        "Program code must be 2–16 characters, start with a letter, and use only letters, numbers, or hyphens.",
    }
  }

  const validated = validateSharedFields(formData)
  if (!validated.ok) return validated.result

  const { name, programType, description, duration, status, departmentId } =
    validated.fields

  if (!departmentId) {
    return {
      ok: false,
      code: "validation",
      message: "Select an active department for this program.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const departmentError = await assertActiveDepartment(supabase, departmentId)
    if (departmentError) return departmentError

    const { data: existing, error: lookupError } = await supabase
      .from("programs")
      .select("code")
      .eq("code", code)
      .maybeSingle()

    if (lookupError) {
      return mapWriteError(lookupError)
    }
    if (existing) {
      return {
        ok: false,
        code: "duplicate",
        message: "A program with this code already exists.",
      }
    }

    const { error } = await supabase.from("programs").insert({
      code,
      name,
      program_type: programType,
      description,
      duration,
      status,
      department_id: departmentId,
    })

    if (error) {
      return mapWriteError(error)
    }

    return {
      ok: true,
      code,
      message: `Program ${code} created successfully.`,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The program could not be saved. Please try again.",
    }
  }
}

/**
 * Update an existing program by code. Code itself is immutable.
 */
export async function runUpdateProgram(
  formData: FormData,
  deps: ProgramMutationDeps = {},
): Promise<ProgramMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "academics", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const code = str(formData, "code").trim().toUpperCase()
  if (!code || !PROGRAM_CODE_RE.test(code)) {
    return {
      ok: false,
      code: "validation",
      message: "A valid program code is required.",
    }
  }

  const validated = validateSharedFields(formData)
  if (!validated.ok) return validated.result

  const { name, programType, description, duration, status, departmentId } =
    validated.fields

  try {
    const supabase = await resolveClient(deps)
    const departmentError = await assertActiveDepartment(supabase, departmentId)
    if (departmentError) return departmentError

    const { data: existing, error: lookupError } = await supabase
      .from("programs")
      .select("code")
      .eq("code", code)
      .maybeSingle()

    if (lookupError) {
      return mapWriteError(lookupError)
    }
    if (!existing) {
      return {
        ok: false,
        code: "not_found",
        message: "Program not found.",
      }
    }

    const payload: Record<string, unknown> = {
      name,
      program_type: programType,
      description,
      duration,
      status,
    }
    if (formData.has("departmentId")) {
      payload.department_id = departmentId
    }

    const { error, count } = await supabase
      .from("programs")
      .update(payload, { count: "exact" })
      .eq("code", code)

    if (error) {
      const msg = (error.message ?? "").toLowerCase()
      if (msg.includes("department_id")) {
        const { error: retryError, count: retryCount } = await supabase
          .from("programs")
          .update(
            {
              name,
              program_type: programType,
              description,
              duration,
              status,
            },
            { count: "exact" },
          )
          .eq("code", code)
        if (retryError) return mapWriteError(retryError)
        if (retryCount === 0) {
          return { ok: false, code: "not_found", message: "Program not found." }
        }
        return {
          ok: true,
          code,
          message: `Program ${code} updated successfully.`,
        }
      }
      return mapWriteError(error)
    }
    if (count === 0) {
      return {
        ok: false,
        code: "not_found",
        message: "Program not found.",
      }
    }

    return {
      ok: true,
      code,
      message: `Program ${code} updated successfully.`,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The program could not be saved. Please try again.",
    }
  }
}
