/**
 * Server-only global academic year create/update against public.academic_years.
 * Enforces date order, unique label, and single active year.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { toDbGlobalYearStatus } from "@/lib/admin/global-academic-years"
import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

function isIsoDateOnly(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  )
}

export type GlobalYearMutationCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "duplicate"
  | "db_error"
  | "privilege"
  | "unavailable"

export type GlobalYearMutationResult =
  | { ok: true; message: string; id: string }
  | { ok: false; code: GlobalYearMutationCode; message: string }

export type GlobalYearMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

async function resolveClient(
  deps: GlobalYearMutationDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function mapWriteError(error: {
  code?: string
  message?: string
}): GlobalYearMutationResult {
  const pg = error.code ?? ""
  const msg = (error.message ?? "").toLowerCase()
  if (
    msg.includes("could not find the table") ||
    msg.includes("schema cache") ||
    pg === "42P01" ||
    pg === "PGRST205" ||
    (msg.includes("column") && msg.includes("does not exist"))
  ) {
    return {
      ok: false,
      code: "unavailable",
      message:
        "Global academic years are not available yet. Apply the Phase 2 migrations, then retry.",
    }
  }
  if (pg === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
    if (msg.includes("one_active") || msg.includes("status")) {
      return {
        ok: false,
        code: "duplicate",
        message:
          "Another academic year is already Active. Complete or set it to Upcoming first.",
      }
    }
    return {
      ok: false,
      code: "duplicate",
      message: "An academic year with this label already exists.",
    }
  }
  if (pg === "42501" || msg.includes("permission denied") || msg.includes("privilege")) {
    return {
      ok: false,
      code: "privilege",
      message:
        "Academic year writes are not granted for this environment yet. Apply the Phase 2 grants migration, then retry.",
    }
  }
  if (pg === "42P17" || msg.includes("infinite recursion detected in policy")) {
    return {
      ok: false,
      code: "unavailable",
      message:
        "Academic year could not be saved because of a database policy recursion. Apply migration 20261127110000_fix_academic_years_semesters_rls_recursion, then retry.",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: "The academic year could not be saved. Please try again.",
  }
}

function parseOptionalDate(raw: string, label: string) {
  const value = raw.trim()
  if (!value) return { ok: true as const, value: null }
  if (!isIsoDateOnly(value)) {
    return {
      ok: false as const,
      result: {
        ok: false as const,
        code: "validation" as const,
        message: `${label} must be a calendar date (YYYY-MM-DD).`,
      },
    }
  }
  return { ok: true as const, value }
}

function validateFields(formData: FormData) {
  const label = str(formData, "label").trim()
  const status = toDbGlobalYearStatus(str(formData, "status"))
  const start = parseOptionalDate(str(formData, "startDate"), "Start date")
  if (!start.ok) return start
  const end = parseOptionalDate(str(formData, "endDate"), "End date")
  if (!end.ok) return end

  if (!label) {
    return {
      ok: false as const,
      result: {
        ok: false as const,
        code: "validation" as const,
        message: "Academic year name is required.",
      },
    }
  }
  if (label.length < 2) {
    return {
      ok: false as const,
      result: {
        ok: false as const,
        code: "validation" as const,
        message: "Year label is required (e.g. 2026–2027).",
      },
    }
  }
  if (!status) {
    return {
      ok: false as const,
      result: {
        ok: false as const,
        code: "validation" as const,
        message: "Select Upcoming, Active, or Completed.",
      },
    }
  }
  if (start.value && end.value && start.value >= end.value) {
    return {
      ok: false as const,
      result: {
        ok: false as const,
        code: "validation" as const,
        message: "End date must be after the start date.",
      },
    }
  }

  return {
    ok: true as const,
    fields: {
      label,
      status,
      startDate: start.value,
      endDate: end.value,
    },
  }
}

async function clearOtherActiveYears(
  client: SupabaseClient,
  keepId: string | null,
): Promise<GlobalYearMutationResult | null> {
  let query = client
    .from("academic_years")
    .update({ status: "upcoming" })
    .eq("status", "active")
  if (keepId) query = query.neq("id", keepId)
  const { error } = await query
  if (error) return mapWriteError(error)
  return null
}

export async function runCreateGlobalAcademicYear(
  formData: FormData,
  deps: GlobalYearMutationDeps = {},
): Promise<GlobalYearMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "academics", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const validated = validateFields(formData)
  if (!validated.ok) return validated.result

  const client = await resolveClient(deps)
  if (validated.fields.status === "active") {
    const cleared = await clearOtherActiveYears(client, null)
    if (cleared) return cleared
  }

  const { data, error } = await client
    .from("academic_years")
    .insert({
      name: validated.fields.label,
      start_date: validated.fields.startDate,
      end_date: validated.fields.endDate,
      status: validated.fields.status,
    })
    .select("id")
    .maybeSingle()

  if (error || !data?.id) return mapWriteError(error ?? {})
  return { ok: true, message: "Academic year created.", id: String(data.id) }
}

export async function runUpdateGlobalAcademicYear(
  formData: FormData,
  deps: GlobalYearMutationDeps = {},
): Promise<GlobalYearMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "academics", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const id = str(formData, "id").trim()
  if (!id) {
    return { ok: false, code: "validation", message: "Academic year id is required." }
  }

  const validated = validateFields(formData)
  if (!validated.ok) return validated.result

  const client = await resolveClient(deps)
  const existing = await client
    .from("academic_years")
    .select("id")
    .eq("id", id)
    .maybeSingle()
  if (existing.error) return mapWriteError(existing.error)
  if (!existing.data) {
    return { ok: false, code: "not_found", message: "Academic year was not found." }
  }

  if (validated.fields.status === "active") {
    const cleared = await clearOtherActiveYears(client, id)
    if (cleared) return cleared
  }

  const { error, count } = await client
    .from("academic_years")
    .update(
      {
        name: validated.fields.label,
        start_date: validated.fields.startDate,
        end_date: validated.fields.endDate,
        status: validated.fields.status,
      },
      { count: "exact" },
    )
    .eq("id", id)

  if (error) return mapWriteError(error)
  if (count === 0) {
    return { ok: false, code: "not_found", message: "Academic year was not found." }
  }
  return { ok: true, message: "Academic year updated.", id }
}
