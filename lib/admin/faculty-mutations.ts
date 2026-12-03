/**
 * Server-only admin faculty create/update. Session client + authorizeAdminCaller.
 * Never use service_role.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { toDbOrgStatus } from "@/lib/admin/faculties"
import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type FacultyMutationCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "duplicate"
  | "db_error"
  | "privilege"
  | "unavailable"

export type FacultyMutationResult =
  | { ok: true; message: string; id: string }
  | { ok: false; code: FacultyMutationCode; message: string }

export type FacultyMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

export const FACULTY_CODE_RE = /^[A-Z][A-Z0-9-]{1,15}$/

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function trimOrNull(value: string): string | null {
  const t = value.trim()
  return t.length === 0 ? null : t
}

async function resolveClient(deps: FacultyMutationDeps): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function mapWriteError(error: {
  code?: string
  message?: string
}): FacultyMutationResult {
  const pg = error.code ?? ""
  const msg = (error.message ?? "").toLowerCase()
  if (
    msg.includes("could not find the table") ||
    msg.includes("schema cache") ||
    pg === "42P01" ||
    pg === "PGRST205"
  ) {
    return {
      ok: false,
      code: "unavailable",
      message:
        "Faculty tables are not available yet. Apply the Phase 2 academic organization migrations, then retry.",
    }
  }
  if (pg === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
    return {
      ok: false,
      code: "duplicate",
      message: "A faculty with this code already exists.",
    }
  }
  if (pg === "42501" || msg.includes("permission denied") || msg.includes("privilege")) {
    return {
      ok: false,
      code: "privilege",
      message:
        "Faculty writes are not granted for this environment yet. Apply the Phase 2 grants migration, then retry.",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: "The faculty could not be saved. Please try again.",
  }
}

function validateFields(formData: FormData, requireCode: boolean) {
  const name = str(formData, "name").trim()
  const code = str(formData, "code").trim().toUpperCase()
  const description = trimOrNull(str(formData, "description"))
  const status = toDbOrgStatus(str(formData, "status"))

  if (name.length < 2) {
    return {
      ok: false as const,
      result: {
        ok: false as const,
        code: "validation" as const,
        message: "Faculty name is required.",
      },
    }
  }
  if (requireCode && !FACULTY_CODE_RE.test(code)) {
    return {
      ok: false as const,
      result: {
        ok: false as const,
        code: "validation" as const,
        message: "Faculty code must be 2–16 characters (letters, digits, hyphen).",
      },
    }
  }
  if (!status) {
    return {
      ok: false as const,
      result: {
        ok: false as const,
        code: "validation" as const,
        message: "Select Active or Inactive.",
      },
    }
  }
  return {
    ok: true as const,
    fields: { name, code, description, status },
  }
}

export async function runCreateFaculty(
  formData: FormData,
  deps: FacultyMutationDeps = {},
): Promise<FacultyMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "academics", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const validated = validateFields(formData, true)
  if (!validated.ok) return validated.result

  const client = await resolveClient(deps)
  const { data, error } = await client
    .from("faculties")
    .insert({
      code: validated.fields.code,
      name: validated.fields.name,
      description: validated.fields.description,
      status: validated.fields.status,
    })
    .select("id")
    .maybeSingle()

  if (error || !data?.id) return mapWriteError(error ?? {})
  return { ok: true, message: "Faculty created.", id: String(data.id) }
}

export async function runUpdateFaculty(
  formData: FormData,
  deps: FacultyMutationDeps = {},
): Promise<FacultyMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "academics", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const id = str(formData, "id").trim()
  if (!id) {
    return { ok: false, code: "validation", message: "Faculty id is required." }
  }

  const validated = validateFields(formData, true)
  if (!validated.ok) return validated.result

  const client = await resolveClient(deps)
  const existing = await client.from("faculties").select("id").eq("id", id).maybeSingle()
  if (existing.error) return mapWriteError(existing.error)
  if (!existing.data) {
    return { ok: false, code: "not_found", message: "Faculty was not found." }
  }

  const { error, count } = await client
    .from("faculties")
    .update(
      {
        code: validated.fields.code,
        name: validated.fields.name,
        description: validated.fields.description,
        status: validated.fields.status,
      },
      { count: "exact" },
    )
    .eq("id", id)

  if (error) return mapWriteError(error)
  if (count === 0) {
    return { ok: false, code: "not_found", message: "Faculty was not found." }
  }
  return { ok: true, message: "Faculty updated.", id }
}
