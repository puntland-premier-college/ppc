import type { SupabaseClient } from "@supabase/supabase-js"

import {
  isDbEnrollmentStatus,
  type AcademicYearRef,
  type EnrollmentFact,
  type ProgramRef,
  type ProgramTypeCode,
  type ReadFailure,
  type ReadResult,
  type ReportsReader,
  type SemesterRef,
} from "@/lib/admin/reports/types"

/** Upper bound on enrollment rows read for one report. Larger sets report an error instead of a partial count. */
export const MAX_REPORT_ROWS = 20000

function failure(error: { code?: string; message?: string }, what: string): ReadFailure {
  const msg = (error.message ?? "").toLowerCase()
  if (error.code === "42501" || msg.includes("permission denied")) {
    return {
      ok: false,
      state: "unavailable",
      message: `${what} are not readable for this account. Confirm you are signed in as an admin.`,
    }
  }
  return { ok: false, state: "error", message: `${what} could not be loaded. Please try again.` }
}

function str(value: unknown): string {
  return typeof value === "string" ? value : ""
}

function programType(value: unknown): ProgramTypeCode | null {
  return value === "bachelor" || value === "diploma" || value === "short_course" ? value : null
}

/** Reads report data with the signed-in session client, so RLS decides what is visible. */
export function createReportsReader(client: SupabaseClient): ReportsReader {
  return {
    async fetchEnrollmentFacts(filters) {
      // Same conditions as applyEnrollmentFilters, written out because its generic
      // signature is too deep for TypeScript against the Supabase builder type.
      let query = client
        .from("enrollments")
        .select("id, program_id, status, enrollment_date, academic_year_id, semester_id", {
          count: "exact",
        })
      if (filters.programId) query = query.eq("program_id", filters.programId)
      if (filters.academicYearId) query = query.eq("academic_year_id", filters.academicYearId)
      if (filters.semesterId) query = query.eq("semester_id", filters.semesterId)
      if (filters.status) query = query.eq("status", filters.status)
      if (filters.dateFrom) query = query.gte("enrollment_date", filters.dateFrom)
      if (filters.dateTo) query = query.lte("enrollment_date", filters.dateTo)
      const { data, error, count } = await query
        .order("enrollment_date", { ascending: true })
        .range(0, MAX_REPORT_ROWS - 1)
      if (error) return failure(error, "Enrollment records")
      if ((count ?? 0) > MAX_REPORT_ROWS) {
        return {
          ok: false,
          state: "error",
          message: `This report matches more than ${MAX_REPORT_ROWS.toLocaleString("en-US")} enrollment rows. Narrow the filters and try again.`,
        }
      }
      const rows: EnrollmentFact[] = []
      for (const raw of data ?? []) {
        const row = raw as Record<string, unknown>
        const status = str(row.status)
        if (!isDbEnrollmentStatus(status)) continue
        rows.push({
          id: str(row.id),
          programId: str(row.program_id),
          status,
          enrollmentDate: str(row.enrollment_date),
          academicYearId: str(row.academic_year_id) || null,
          semesterId: str(row.semester_id) || null,
        })
      }
      return { ok: true, rows, total: count ?? rows.length }
    },

    async fetchPrograms() {
      const { data, error } = await client
        .from("programs")
        .select("id, code, name, program_type")
        .order("code", { ascending: true })
      if (error) return failure(error, "Programs")
      const rows: ProgramRef[] = []
      for (const raw of data ?? []) {
        const row = raw as Record<string, unknown>
        const type = programType(row.program_type)
        if (!type) continue
        rows.push({ id: str(row.id), code: str(row.code), name: str(row.name), programType: type })
      }
      return { ok: true, rows, total: rows.length } satisfies ReadResult<ProgramRef>
    },

    async fetchAcademicYears() {
      const { data, error } = await client
        .from("academic_years")
        .select("id, name, start_date")
        .order("start_date", { ascending: false, nullsFirst: false })
      if (error) return failure(error, "Academic years")
      const rows: AcademicYearRef[] = (data ?? []).map((raw) => {
        const row = raw as Record<string, unknown>
        return { id: str(row.id), name: str(row.name), startDate: str(row.start_date) || null }
      })
      return { ok: true, rows, total: rows.length }
    },

    async fetchSemesters() {
      const { data, error } = await client
        .from("semesters")
        .select("id, academic_year_id, name, semester_number")
        .order("semester_number", { ascending: true })
      if (error) return failure(error, "Semesters")
      const rows: SemesterRef[] = (data ?? []).map((raw) => {
        const row = raw as Record<string, unknown>
        return {
          id: str(row.id),
          academicYearId: str(row.academic_year_id),
          name: str(row.name),
          semesterNumber: typeof row.semester_number === "number" ? row.semester_number : 0,
        }
      })
      return { ok: true, rows, total: rows.length }
    },
  }
}
