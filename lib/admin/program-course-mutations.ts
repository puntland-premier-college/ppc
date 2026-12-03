/**
 * Server-only program curriculum membership mutations.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type ProgramCourseMutationResult =
  | { ok: true; message: string; id?: string }
  | {
      ok: false
      code:
        | "forbidden"
        | "validation"
        | "not_found"
        | "duplicate"
        | "db_error"
        | "privilege"
        | "unavailable"
        | "referenced"
      message: string
    }

export type ProgramCourseMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

async function resolveClient(
  deps: ProgramCourseMutationDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function mapError(error: { code?: string; message?: string }): ProgramCourseMutationResult {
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
        "Program curriculum is not available yet. Apply the Phase 2 migrations, then retry.",
    }
  }
  if (pg === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
    return {
      ok: false,
      code: "duplicate",
      message: "This course is already assigned to the program.",
    }
  }
  if (pg === "23503" || msg.includes("foreign key")) {
    return {
      ok: false,
      code: "referenced",
      message: "Selected program or course is invalid or still referenced.",
    }
  }
  if (pg === "42501" || msg.includes("permission denied") || msg.includes("privilege")) {
    return {
      ok: false,
      code: "privilege",
      message: "Curriculum writes are not granted for this environment yet.",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: "The curriculum change could not be saved.",
  }
}

export async function runAddProgramCourse(
  formData: FormData,
  deps: ProgramCourseMutationDeps = {},
): Promise<ProgramCourseMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "academics", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const programId = str(formData, "programId").trim()
  const courseId = str(formData, "courseId").trim()
  const isRequired = str(formData, "isRequired").trim().toLowerCase() !== "false"
  const sortRaw = str(formData, "sortOrder").trim()
  const sortOrder = sortRaw ? Number(sortRaw) : 0

  if (!programId || !courseId) {
    return {
      ok: false,
      code: "validation",
      message: "Program and course are required.",
    }
  }
  if (!Number.isInteger(sortOrder) || sortOrder < 0) {
    return {
      ok: false,
      code: "validation",
      message: "Sort order must be a non-negative integer.",
    }
  }

  const client = await resolveClient(deps)
  const { data, error } = await client
    .from("program_courses")
    .insert({
      program_id: programId,
      course_id: courseId,
      is_required: isRequired,
      sort_order: sortOrder,
    })
    .select("id")
    .maybeSingle()

  if (error || !data?.id) return mapError(error ?? {})
  return { ok: true, id: String(data.id), message: "Course added to program curriculum." }
}

export async function runRemoveProgramCourse(
  formData: FormData,
  deps: ProgramCourseMutationDeps = {},
): Promise<ProgramCourseMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "academics", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const id = str(formData, "id").trim()
  if (!id) {
    return { ok: false, code: "validation", message: "Curriculum row id is required." }
  }

  const client = await resolveClient(deps)
  const { error, count } = await client
    .from("program_courses")
    .delete({ count: "exact" })
    .eq("id", id)

  if (error) return mapError(error)
  if (count === 0) {
    return { ok: false, code: "not_found", message: "Curriculum row was not found." }
  }
  return {
    ok: true,
    message: "Course removed from program curriculum. The global course was not deleted.",
  }
}
