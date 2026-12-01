import {
  isDbEnrollmentStatus,
  type ReportFilterContext,
  type ReportFilters,
  type ReportParamSource,
} from "@/lib/admin/reports/types"

export type { ReportParamSource }

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function emptyReportFilters(): ReportFilters {
  return {
    programId: null,
    academicYearId: null,
    semesterId: null,
    status: null,
    dateFrom: null,
    dateTo: null,
  }
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0]?.trim() ?? ""
  return value?.trim() ?? ""
}

/** Calendar validity using UTC Y-M-D components. This does not assign a timezone to the value. */
export function isIsoDateOnly(value: string): boolean {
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

function parseOptionalUuid(
  raw: string,
  label: string,
): { ok: true; value: string | null } | { ok: false; message: string } {
  if (!raw) return { ok: true, value: null }
  if (!UUID.test(raw)) {
    return { ok: false, message: `${label} must be a database id.` }
  }
  return { ok: true, value: raw.toLowerCase() }
}

function parseOptionalDate(
  raw: string,
  label: string,
): { ok: true; value: string | null } | { ok: false; message: string } {
  if (!raw) return { ok: true, value: null }
  if (!isIsoDateOnly(raw)) {
    return { ok: false, message: `${label} must be a calendar date (YYYY-MM-DD).` }
  }
  return { ok: true, value: raw }
}

export function parseReportFilters(
  params: ReportParamSource,
): { ok: true; filters: ReportFilters } | { ok: false; message: string } {
  const program = parseOptionalUuid(firstParam(params.programId), "Program")
  if (!program.ok) return program
  const year = parseOptionalUuid(firstParam(params.academicYearId), "Academic year")
  if (!year.ok) return year
  const semester = parseOptionalUuid(firstParam(params.semesterId), "Semester")
  if (!semester.ok) return semester

  const statusRaw = firstParam(params.status).toLowerCase()
  let status: ReportFilters["status"] = null
  if (statusRaw) {
    if (!isDbEnrollmentStatus(statusRaw)) {
      return { ok: false, message: "Enrollment status is not a recognized value." }
    }
    status = statusRaw
  }

  const dateFrom = parseOptionalDate(firstParam(params.dateFrom), "Date from")
  if (!dateFrom.ok) return dateFrom
  const dateTo = parseOptionalDate(firstParam(params.dateTo), "Date to")
  if (!dateTo.ok) return dateTo
  if (dateFrom.value && dateTo.value && dateFrom.value > dateTo.value) {
    return { ok: false, message: "Date from must be on or before date to." }
  }

  return {
    ok: true,
    filters: {
      programId: program.value,
      academicYearId: year.value,
      semesterId: semester.value,
      status,
      dateFrom: dateFrom.value,
      dateTo: dateTo.value,
    },
  }
}

export function enrollmentMatchesFilters(
  fact: {
    programId: string
    academicYearId: string | null
    semesterId: string | null
    status: string
    enrollmentDate: string
  },
  filters: ReportFilters,
): boolean {
  if (filters.programId && fact.programId !== filters.programId) return false
  if (filters.academicYearId && fact.academicYearId !== filters.academicYearId) return false
  if (filters.semesterId && fact.semesterId !== filters.semesterId) return false
  if (filters.status && fact.status !== filters.status) return false
  if (filters.dateFrom && fact.enrollmentDate < filters.dateFrom) return false
  if (filters.dateTo && fact.enrollmentDate > filters.dateTo) return false
  return true
}

export function applyEnrollmentFilters<
  Q extends {
    eq: (column: string, value: string) => Q
    gte: (column: string, value: string) => Q
    lte: (column: string, value: string) => Q
  },
>(query: Q, filters: ReportFilters): Q {
  let next = query
  if (filters.programId) next = next.eq("program_id", filters.programId)
  if (filters.academicYearId) next = next.eq("academic_year_id", filters.academicYearId)
  if (filters.semesterId) next = next.eq("semester_id", filters.semesterId)
  if (filters.status) next = next.eq("status", filters.status)
  if (filters.dateFrom) next = next.gte("enrollment_date", filters.dateFrom)
  if (filters.dateTo) next = next.lte("enrollment_date", filters.dateTo)
  return next
}

export function describeReportFilters(
  filters: ReportFilters,
  context: ReportFilterContext,
): string {
  const program = filters.programId
    ? context.programs.find((item) => item.id === filters.programId)
    : null
  const year = filters.academicYearId
    ? context.academicYears.find((item) => item.id === filters.academicYearId)
    : null
  const semester = filters.semesterId
    ? context.semesters.find((item) => item.id === filters.semesterId)
    : null
  const parts = [
    program ? program.code : "All programs",
    year ? year.name : "All academic years",
    semester ? semester.name : "All semesters",
    filters.status ?? "All statuses",
    filters.dateFrom || filters.dateTo
      ? `${filters.dateFrom ?? "…"} to ${filters.dateTo ?? "…"}`
      : "All enrollment dates",
  ]
  return parts.join(" · ")
}
