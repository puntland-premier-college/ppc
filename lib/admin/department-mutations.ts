/**
 * Server-only admin department create/update. Session client + authorizeAdminCaller.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { toDbOrgStatus } from "@/lib/admin/faculties"
import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type DepartmentMutationCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "duplicate"
  | "db_error"
  | "privilege"
  | "unavailable"

export type DepartmentMutationResult =
  | { ok: true; message: string; id: string }
  | { ok: false; code: DepartmentMutationCode; message: string }

export type DepartmentMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

export const DEPARTMENT_CODE_RE = /^[A-Z][A-Z0-9-]{1,15}$/

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function trimOrNull(value: string): string | null {
  const t = value.trim()
  return t.length === 0 ? null : t
}

async function resolveClient(
  deps: DepartmentMutationDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function mapWriteError(error: {
  code?: string
  message?: string
}): DepartmentMutationResult {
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
        "Department tables are not available yet. Apply the Phase 2 academic organization migrations, then retry.",
    }
  }
  if (pg === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
    return {
      ok: false,
      code: "duplicate",
      message: "A department with this code already exists.",
    }
  }
  if (pg === "23503" || msg.includes("foreign key")) {
    return {
      ok: false,
      code: "validation",
      message: "Selected faculty is invalid.",
    }
  }
  if (pg === "42501" || msg.includes("permission denied") || msg.includes("privilege")) {
    return {
      ok: false,
      code: "privilege",
      message:
        "Department writes are not granted for this environment yet. Apply the Phase 2 grants migration, then retry.",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: "The department could not be saved. Please try again.",
  }
}

async function assertActiveFaculty(
  client: SupabaseClient,
  facultyId: string,
): Promise<DepartmentMutationResult | null> {
  const { data, error } = await client
    .from("faculties")
    .select("id, status")
    .eq("id", facultyId)
    .maybeSingle()
  if (error) return mapWriteError(error)
  if (!data) {
    return { ok: false, code: "validation", message: "Selected faculty was not found." }
  }
  if (String(data.status) !== "active") {
    return {
      ok: false,
      code: "validation",
      message: "Assign departments only to an active faculty.",
    }
  }
  return null
}

function validateFields(formData: FormData) {
  const name = str(formData, "name").trim()
  const code = str(formData, "code").trim().toUpperCase()
  const facultyId = str(formData, "facultyId").trim()
  const description = trimOrNull(str(formData, "description"))
  const status = toDbOrgStatus(str(formData, "status"))

  if (name.length < 2) {
    return {
      ok: false as const,
      result: {
        ok: false as const,
        code: "validation" as const,
        message: "Department name is required.",
      },
    }
  }
  if (!DEPARTMENT_CODE_RE.test(code)) {
    return {
      ok: false as const,
      result: {
        ok: false as const,
        code: "validation" as const,
        message: "Department code must be 2–16 characters (letters, digits, hyphen).",
      },
    }
  }
  if (!facultyId) {
    return {
      ok: false as const,
      result: {
        ok: false as const,
        code: "validation" as const,
        message: "Select a faculty.",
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
    fields: { name, code, facultyId, description, status },
  }
}

export async function runCreateDepartment(
  formData: FormData,
  deps: DepartmentMutationDeps = {},
): Promise<DepartmentMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "academics", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const validated = validateFields(formData)
  if (!validated.ok) return validated.result

  const client = await resolveClient(deps)
  const facultyError = await assertActiveFaculty(client, validated.fields.facultyId)
  if (facultyError) return facultyError

  const { data, error } = await client
    .from("departments")
    .insert({
      faculty_id: validated.fields.facultyId,
      code: validated.fields.code,
      name: validated.fields.name,
      description: validated.fields.description,
      status: validated.fields.status,
    })
    .select("id")
    .maybeSingle()

  if (error || !data?.id) return mapWriteError(error ?? {})
  return { ok: true, message: "Department created.", id: String(data.id) }
}

export async function runUpdateDepartment(
  formData: FormData,
  deps: DepartmentMutationDeps = {},
): Promise<DepartmentMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "academics", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const id = str(formData, "id").trim()
  if (!id) {
    return { ok: false, code: "validation", message: "Department id is required." }
  }

  const validated = validateFields(formData)
  if (!validated.ok) return validated.result

  const client = await resolveClient(deps)
  const existing = await client.from("departments").select("id").eq("id", id).maybeSingle()
  if (existing.error) return mapWriteError(existing.error)
  if (!existing.data) {
    return { ok: false, code: "not_found", message: "Department was not found." }
  }

  const facultyError = await assertActiveFaculty(client, validated.fields.facultyId)
  if (facultyError) return facultyError

  const { error, count } = await client
    .from("departments")
    .update(
      {
        faculty_id: validated.fields.facultyId,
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
    return { ok: false, code: "not_found", message: "Department was not found." }
  }
  return { ok: true, message: "Department updated.", id }
}
