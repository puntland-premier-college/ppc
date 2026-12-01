/**
 * Server-only admin global academic calendar reads.
 * academic_years is the single global calendar table (not program-scoped).
 */

import { createClient } from "@/lib/supabase/server"
import { formatCalendarDate } from "@/lib/timezone/somalia"

export type GlobalAcademicYearStatus = "Upcoming" | "Active" | "Completed"

export type AdminGlobalAcademicYear = {
  id: string
  label: string
  startDate: string | null
  endDate: string | null
  startDateLabel: string
  endDateLabel: string
  status: GlobalAcademicYearStatus
  semesterCount: number
}

export type AdminGlobalAcademicYearsLoadResult =
  | { ok: true; years: AdminGlobalAcademicYear[]; activeLabel: string | null }
  | { ok: false; message: string; unavailable?: boolean }

export function mapGlobalYearStatus(db: string): GlobalAcademicYearStatus {
  switch (db) {
    case "active":
      return "Active"
    case "completed":
      return "Completed"
    case "upcoming":
    default:
      return "Upcoming"
  }
}

export function toDbGlobalYearStatus(
  ui: string,
): "upcoming" | "active" | "completed" | null {
  const n = ui.trim().toLowerCase()
  if (n === "upcoming") return "upcoming"
  if (n === "active") return "active"
  if (n === "completed") return "completed"
  return null
}

function isMissingRelation(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false
  const msg = (error.message ?? "").toLowerCase()
  return (
    msg.includes("could not find the table") ||
    msg.includes("schema cache") ||
    msg.includes("does not exist") ||
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    (msg.includes("column") && msg.includes("does not exist"))
  )
}

function isRlsRecursion(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false
  const msg = (error.message ?? "").toLowerCase()
  return (
    error.code === "42P17" ||
    msg.includes("infinite recursion detected in policy")
  )
}

export async function listAdminGlobalAcademicYears(): Promise<AdminGlobalAcademicYearsLoadResult> {
  try {
    const supabase = await createClient()
    const [yearsResult, semestersResult] = await Promise.all([
      supabase
        .from("academic_years")
        .select("id, name, start_date, end_date, status")
        .order("name", { ascending: false }),
      supabase.from("semesters").select("academic_year_id"),
    ])

    if (yearsResult.error) {
      if (isMissingRelation(yearsResult.error)) {
        return {
          ok: false,
          unavailable: true,
          message:
            "Global academic years are not available yet. Apply the Phase 2 academic year migrations, then retry.",
        }
      }
      if (isRlsRecursion(yearsResult.error)) {
        return {
          ok: false,
          unavailable: true,
          message:
            "Academic years could not be loaded because of a database policy recursion. Apply migration 20261127110000_fix_academic_years_semesters_rls_recursion, then retry.",
        }
      }
      return {
        ok: false,
        message:
          "Academic years could not be loaded. Confirm you are signed in as an admin.",
      }
    }

    const semesterCounts = new Map<string, number>()
    if (!semestersResult.error && semestersResult.data) {
      for (const row of semestersResult.data as Array<{ academic_year_id: string }>) {
        semesterCounts.set(
          row.academic_year_id,
          (semesterCounts.get(row.academic_year_id) ?? 0) + 1,
        )
      }
    }

    const years: AdminGlobalAcademicYear[] = (yearsResult.data ?? []).map((row) => {
      const startDate = row.start_date ? String(row.start_date).slice(0, 10) : null
      const endDate = row.end_date ? String(row.end_date).slice(0, 10) : null
      return {
        id: String(row.id),
        label: String(row.name),
        startDate,
        endDate,
        startDateLabel: startDate ? formatCalendarDate(startDate) : "Not set",
        endDateLabel: endDate ? formatCalendarDate(endDate) : "Not set",
        status: mapGlobalYearStatus(String(row.status)),
        semesterCount: semesterCounts.get(String(row.id)) ?? 0,
      }
    })

    const activeLabel = years.find((year) => year.status === "Active")?.label ?? null
    return { ok: true, years, activeLabel }
  } catch {
    return { ok: false, message: "Academic years could not be loaded." }
  }
}
