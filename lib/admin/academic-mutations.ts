/**
 * Server-only admin academic year / semester create/update (session client + RLS).
 * Never import from Client Components. Never use a privileged admin client here.
 * Hard delete is not supported (no DELETE grants/policies).
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { toDbAcademicStatus } from "@/lib/admin/academic"
import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type AcademicMutationCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "duplicate"
  | "db_error"
  | "privilege"
  | "referenced"

export type AcademicMutationResult =
  | { ok: true; message: string; id: string }
  | { ok: false; code: AcademicMutationCode; message: string }

export type AcademicMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

async function resolveClient(
  deps: AcademicMutationDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function mapWriteError(
  error: { code?: string; message?: string },
  entity: "year" | "semester",
): AcademicMutationResult {
  const pg = error.code ?? ""
  const msg = (error.message ?? "").toLowerCase()
  if (pg === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
    return {
      ok: false,
      code: "duplicate",
      message:
        entity === "year"
          ? "This program already has an academic year with that year number."
          : "This academic year already has a semester with that semester number.",
    }
  }
  if (pg === "23503" || msg.includes("foreign key")) {
    return {
      ok: false,
      code: "validation",
      message:
        entity === "year"
          ? "Selected program is invalid."
          : "Selected academic year is invalid.",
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
        "Academic structure writes are not granted for this environment yet. Apply the academic structure admin write grants migration locally, then retry.",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: "The record could not be saved. Please try again.",
  }
}

function parsePositiveInt(raw: string, label: string): number | null | undefined {
  const t = raw.trim()
  if (!t) return null
  const n = Number(t)
  if (!Number.isInteger(n) || n <= 0) return undefined
  return n
}

export async function runCreateAcademicYear(
  formData: FormData,
  deps: AcademicMutationDeps = {},
): Promise<AcademicMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession)
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const programId = str(formData, "programId").trim()
  const name = str(formData, "name").trim()
  const yearNumber = parsePositiveInt(str(formData, "yearNumber"), "year")
  const status = toDbAcademicStatus(str(formData, "status"))

  if (!programId) {
    return { ok: false, code: "validation", message: "Program is required." }
  }
  if (name.length < 2) {
    return {
      ok: false,
      code: "validation",
      message: "Academic year name is required.",
    }
  }
  if (yearNumber === null || yearNumber === undefined) {
    return {
      ok: false,
      code: "validation",
      message: "Year number must be a positive integer (e.g. 1 for Year 1).",
    }
  }
  if (!status) {
    return {
      ok: false,
      code: "validation",
      message: "Status must be Draft, Active, or Archived.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data, error } = await supabase
      .from("academic_years")
      .insert({
        program_id: programId,
        name,
        year_number: yearNumber,
        status,
      })
      .select("id")
      .maybeSingle()

    if (error) return mapWriteError(error, "year")
    if (!data?.id) {
      return {
        ok: false,
        code: "db_error",
        message: "The academic year could not be saved.",
      }
    }
    return {
      ok: true,
      id: data.id as string,
      message: `Academic year “${name}” created successfully.`,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The academic year could not be saved.",
    }
  }
}

export async function runUpdateAcademicYear(
  formData: FormData,
  deps: AcademicMutationDeps = {},
): Promise<AcademicMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession)
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const id = str(formData, "id").trim()
  const programId = str(formData, "programId").trim()
  const name = str(formData, "name").trim()
  const yearNumber = parsePositiveInt(str(formData, "yearNumber"), "year")
  const status = toDbAcademicStatus(str(formData, "status"))

  if (!id) {
    return { ok: false, code: "validation", message: "Academic year id is required." }
  }
  if (!programId) {
    return { ok: false, code: "validation", message: "Program is required." }
  }
  if (name.length < 2) {
    return {
      ok: false,
      code: "validation",
      message: "Academic year name is required.",
    }
  }
  if (yearNumber === null || yearNumber === undefined) {
    return {
      ok: false,
      code: "validation",
      message: "Year number must be a positive integer.",
    }
  }
  if (!status) {
    return {
      ok: false,
      code: "validation",
      message: "Status must be Draft, Active, or Archived.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data: existing, error: lookupError } = await supabase
      .from("academic_years")
      .select("id")
      .eq("id", id)
      .maybeSingle()
    if (lookupError) return mapWriteError(lookupError, "year")
    if (!existing) {
      return { ok: false, code: "not_found", message: "Academic year not found." }
    }

    const { error, count } = await supabase
      .from("academic_years")
      .update(
        {
          program_id: programId,
          name,
          year_number: yearNumber,
          status,
        },
        { count: "exact" },
      )
      .eq("id", id)

    if (error) return mapWriteError(error, "year")
    if (count === 0) {
      return { ok: false, code: "not_found", message: "Academic year not found." }
    }
    return {
      ok: true,
      id,
      message: `Academic year “${name}” updated successfully.`,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The academic year could not be saved.",
    }
  }
}

export async function runCreateSemester(
  formData: FormData,
  deps: AcademicMutationDeps = {},
): Promise<AcademicMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession)
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const academicYearId = str(formData, "academicYearId").trim()
  const name = str(formData, "name").trim()
  const semesterNumber = parsePositiveInt(
    str(formData, "semesterNumber"),
    "semester",
  )
  const status = toDbAcademicStatus(str(formData, "status"))

  if (!academicYearId) {
    return {
      ok: false,
      code: "validation",
      message: "Academic year is required.",
    }
  }
  if (name.length < 2) {
    return {
      ok: false,
      code: "validation",
      message: "Semester name is required.",
    }
  }
  if (semesterNumber === null || semesterNumber === undefined) {
    return {
      ok: false,
      code: "validation",
      message: "Semester number must be a positive integer (e.g. 1 for Semester 1).",
    }
  }
  if (!status) {
    return {
      ok: false,
      code: "validation",
      message: "Status must be Draft, Active, or Archived.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data, error } = await supabase
      .from("semesters")
      .insert({
        academic_year_id: academicYearId,
        name,
        semester_number: semesterNumber,
        status,
      })
      .select("id")
      .maybeSingle()

    if (error) return mapWriteError(error, "semester")
    if (!data?.id) {
      return {
        ok: false,
        code: "db_error",
        message: "The semester could not be saved.",
      }
    }
    return {
      ok: true,
      id: data.id as string,
      message: `Semester “${name}” created successfully.`,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The semester could not be saved.",
    }
  }
}

export async function runUpdateSemester(
  formData: FormData,
  deps: AcademicMutationDeps = {},
): Promise<AcademicMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession)
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const id = str(formData, "id").trim()
  const academicYearId = str(formData, "academicYearId").trim()
  const name = str(formData, "name").trim()
  const semesterNumber = parsePositiveInt(
    str(formData, "semesterNumber"),
    "semester",
  )
  const status = toDbAcademicStatus(str(formData, "status"))

  if (!id) {
    return { ok: false, code: "validation", message: "Semester id is required." }
  }
  if (!academicYearId) {
    return {
      ok: false,
      code: "validation",
      message: "Academic year is required.",
    }
  }
  if (name.length < 2) {
    return {
      ok: false,
      code: "validation",
      message: "Semester name is required.",
    }
  }
  if (semesterNumber === null || semesterNumber === undefined) {
    return {
      ok: false,
      code: "validation",
      message: "Semester number must be a positive integer.",
    }
  }
  if (!status) {
    return {
      ok: false,
      code: "validation",
      message: "Status must be Draft, Active, or Archived.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { data: existing, error: lookupError } = await supabase
      .from("semesters")
      .select("id")
      .eq("id", id)
      .maybeSingle()
    if (lookupError) return mapWriteError(lookupError, "semester")
    if (!existing) {
      return { ok: false, code: "not_found", message: "Semester not found." }
    }

    const { error, count } = await supabase
      .from("semesters")
      .update(
        {
          academic_year_id: academicYearId,
          name,
          semester_number: semesterNumber,
          status,
        },
        { count: "exact" },
      )
      .eq("id", id)

    if (error) return mapWriteError(error, "semester")
    if (count === 0) {
      return { ok: false, code: "not_found", message: "Semester not found." }
    }
    return {
      ok: true,
      id,
      message: `Semester “${name}” updated successfully.`,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The semester could not be saved.",
    }
  }
}
