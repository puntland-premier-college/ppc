/**
 * Server-only admin academic year / semester create/update (session client + RLS).
 * Never import from Client Components. Never use a privileged admin client here.
 * Hard delete is not supported (no DELETE grants/policies).
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { toDbAcademicStatus } from "@/lib/admin/academic"
import {
  runCreateGlobalAcademicYear,
  runUpdateGlobalAcademicYear,
} from "@/lib/admin/global-academic-year-mutations"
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

function normalizeSemesterName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ")
}

async function findDuplicateSemesterName(
  client: SupabaseClient,
  academicYearId: string,
  name: string,
  excludeId: string | null,
): Promise<AcademicMutationResult | null> {
  const { data, error } = await client
    .from("semesters")
    .select("id, name")
    .eq("academic_year_id", academicYearId)
  if (error) return mapWriteError(error, "semester")
  const normalized = normalizeSemesterName(name)
  const clash = (data ?? []).find((row) => {
    const rowId = String((row as { id?: string }).id ?? "")
    if (excludeId && rowId === excludeId) return false
    return normalizeSemesterName(String((row as { name?: string }).name ?? "")) === normalized
  })
  if (!clash) return null
  return {
    ok: false,
    code: "duplicate",
    message: "This academic year already has a semester with that name.",
  }
}

/**
 * Compatibility wrapper: academic years are global.
 * Prefer /admin/academics/academic-years and runCreateGlobalAcademicYear.
 */
export async function runCreateAcademicYear(
  formData: FormData,
  deps: AcademicMutationDeps = {},
): Promise<AcademicMutationResult> {
  const bridged = new FormData()
  const label =
    str(formData, "label").trim() || str(formData, "name").trim()
  bridged.set("label", label)
  bridged.set("startDate", str(formData, "startDate"))
  bridged.set("endDate", str(formData, "endDate"))
  const statusRaw = str(formData, "status").trim().toLowerCase()
  const status =
    statusRaw === "draft" || statusRaw === "inactive"
      ? "upcoming"
      : statusRaw === "archived"
        ? "completed"
        : statusRaw || "upcoming"
  bridged.set("status", status)

  const result = await runCreateGlobalAcademicYear(bridged, deps)
  if (!result.ok) {
    return {
      ok: false,
      code: result.code === "unavailable" ? "db_error" : result.code,
      message: result.message,
    }
  }
  return {
    ok: true,
    id: result.id,
    message: `Academic year “${label}” created successfully.`,
  }
}

export async function runUpdateAcademicYear(
  formData: FormData,
  deps: AcademicMutationDeps = {},
): Promise<AcademicMutationResult> {
  const bridged = new FormData()
  bridged.set("id", str(formData, "id"))
  const label =
    str(formData, "label").trim() || str(formData, "name").trim()
  bridged.set("label", label)
  bridged.set("startDate", str(formData, "startDate"))
  bridged.set("endDate", str(formData, "endDate"))
  const statusRaw = str(formData, "status").trim().toLowerCase()
  const status =
    statusRaw === "draft" || statusRaw === "inactive"
      ? "upcoming"
      : statusRaw === "archived"
        ? "completed"
        : statusRaw || "upcoming"
  bridged.set("status", status)

  const result = await runUpdateGlobalAcademicYear(bridged, deps)
  if (!result.ok) {
    return {
      ok: false,
      code: result.code === "unavailable" ? "db_error" : result.code,
      message: result.message,
    }
  }
  return {
    ok: true,
    id: result.id,
    message: `Academic year “${label}” updated successfully.`,
  }
}

export async function runCreateSemester(
  formData: FormData,
  deps: AcademicMutationDeps = {},
): Promise<AcademicMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "academics", level: "manage" })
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

  const startDate = str(formData, "startDate").trim()
  const endDate = str(formData, "endDate").trim()
  if (startDate && endDate && startDate >= endDate) {
    return {
      ok: false,
      code: "validation",
      message: "End date must be after the start date.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const duplicateName = await findDuplicateSemesterName(
      supabase,
      academicYearId,
      name,
      null,
    )
    if (duplicateName) return duplicateName

    const { data, error } = await supabase
      .from("semesters")
      .insert({
        academic_year_id: academicYearId,
        name,
        semester_number: semesterNumber,
        status,
        start_date: startDate || null,
        end_date: endDate || null,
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
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "academics", level: "manage" })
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

  const startDate = str(formData, "startDate").trim()
  const endDate = str(formData, "endDate").trim()
  if (startDate && endDate && startDate >= endDate) {
    return {
      ok: false,
      code: "validation",
      message: "End date must be after the start date.",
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

    const duplicateName = await findDuplicateSemesterName(
      supabase,
      academicYearId,
      name,
      id,
    )
    if (duplicateName) return duplicateName

    const { error, count } = await supabase
      .from("semesters")
      .update(
        {
          academic_year_id: academicYearId,
          name,
          semester_number: semesterNumber,
          status,
          // Only change dates when the form sent them (Archive and other callers omit them).
          ...(formData.has("startDate") ? { start_date: startDate || null } : {}),
          ...(formData.has("endDate") ? { end_date: endDate || null } : {}),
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
