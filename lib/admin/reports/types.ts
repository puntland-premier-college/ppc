/**
 * Typed report metadata and enrollment-fact shapes for the admin Reports module.
 * Counts enrollment rows only. Display names are never used as identifiers.
 */

export const DB_ENROLLMENT_STATUSES = [
  "pending",
  "active",
  "suspended",
  "completed",
  "withdrawn",
  "cancelled",
] as const

export type DbEnrollmentStatus = (typeof DB_ENROLLMENT_STATUSES)[number]

export type StatusCounts = Record<DbEnrollmentStatus, number>

export const REPORT_FILTER_KEYS = [
  "program",
  "academicYear",
  "semester",
  "status",
  "dateFrom",
  "dateTo",
] as const

export type ReportFilterKey = (typeof REPORT_FILTER_KEYS)[number]

export type ReportCategoryId =
  | "students"
  | "academic"
  | "admissions"
  | "finance"
  | "instructors"
  | "courses"

export type ReportAvailability = "available" | "unavailable"

export type ReportDefinition = {
  id: string
  title: string
  description: string
  category: ReportCategoryId
  availability: ReportAvailability
  href?: string
  filters: readonly ReportFilterKey[]
  columns: readonly string[]
}

export type ReportCategory = {
  id: ReportCategoryId
  title: string
  description: string
}

export type ReportParamSource = Record<string, string | string[] | undefined>

export type ReportFilters = {
  programId: string | null
  academicYearId: string | null
  semesterId: string | null
  status: DbEnrollmentStatus | null
  dateFrom: string | null
  dateTo: string | null
}

/** One public.enrollments row. No student profile fields. */
export type EnrollmentFact = {
  id: string
  programId: string
  status: DbEnrollmentStatus
  /** YYYY-MM-DD from the date column enrollment_date. */
  enrollmentDate: string
  academicYearId: string | null
  semesterId: string | null
}

export type ProgramTypeCode = "bachelor" | "diploma" | "short_course"

export type ProgramRef = {
  id: string
  code: string
  name: string
  programType: ProgramTypeCode
}

/** Academic years are global (not program-scoped). */
export type AcademicYearRef = {
  id: string
  name: string
  /** YYYY-MM-DD or null when the year has no start date yet. */
  startDate: string | null
}

export type SemesterRef = {
  id: string
  academicYearId: string
  name: string
  semesterNumber: number
}

export type ReportFilterContext = {
  programs: ProgramRef[]
  academicYears: AcademicYearRef[]
  semesters: SemesterRef[]
}

export type ReadFailure = {
  ok: false
  state: "error" | "unavailable"
  message: string
}

export type ReadSuccess<T> = {
  ok: true
  rows: T[]
  total: number
}

export type ReadResult<T> = ReadSuccess<T> | ReadFailure

export type ReportsReader = {
  fetchEnrollmentFacts: (filters: ReportFilters) => Promise<ReadResult<EnrollmentFact>>
  fetchPrograms: () => Promise<ReadResult<ProgramRef>>
  fetchAcademicYears: () => Promise<ReadResult<AcademicYearRef>>
  fetchSemesters: () => Promise<ReadResult<SemesterRef>>
}

export type CensusProgramRow = {
  programId: string
  code: string
  name: string
  programType: ProgramTypeCode | "unknown"
  structure: "short_course" | "academic" | "unspecified"
  total: number
  statuses: StatusCounts
}

export type CensusReport = {
  id: "program-enrollment-census"
  total: number
  statuses: StatusCounts
  programs: CensusProgramRow[]
  filters: ReportFilters
  source: "enrollments"
}

export type ActivityMonthRow = {
  key: string
  label: string
  total: number
  statuses: StatusCounts
}

export type ActivityReport = {
  id: "enrollment-activity"
  total: number
  months: ActivityMonthRow[]
  filters: ReportFilters
  source: "enrollments.enrollment_date"
  dateFieldKind: "date"
  /** Timestamp grouping is not applied to this date column. */
  timestampTimezone: "Africa/Mogadishu"
  groupingNote: string
}

export function emptyStatusCounts(): StatusCounts {
  return {
    pending: 0,
    active: 0,
    suspended: 0,
    completed: 0,
    withdrawn: 0,
    cancelled: 0,
  }
}

export function enrollmentStatusLabel(status: DbEnrollmentStatus): string {
  switch (status) {
    case "pending":
      return "Pending"
    case "active":
      return "Active"
    case "suspended":
      return "Suspended"
    case "completed":
      return "Completed"
    case "withdrawn":
      return "Withdrawn"
    case "cancelled":
      return "Rejected"
  }
}

export function isDbEnrollmentStatus(value: string): value is DbEnrollmentStatus {
  return (DB_ENROLLMENT_STATUSES as readonly string[]).includes(value)
}
