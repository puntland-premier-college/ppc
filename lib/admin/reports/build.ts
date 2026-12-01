import {
  ENROLLMENT_DATE_GROUPING_NOTE,
  monthKeyFromDateOnly,
  monthKeysBetween,
  monthLabel,
} from "@/lib/admin/reports/academic"
import {
  emptyStatusCounts,
  type ActivityMonthRow,
  type ActivityReport,
  type CensusProgramRow,
  type CensusReport,
  type EnrollmentFact,
  type ProgramRef,
  type ReportFilters,
  type StatusCounts,
} from "@/lib/admin/reports/types"

function addCounts(target: StatusCounts, source: StatusCounts): void {
  for (const key of Object.keys(target) as (keyof StatusCounts)[]) {
    target[key] += source[key]
  }
}

/** Enrollment rows per program and status. Programs with no rows are kept so gaps stay visible. */
export function buildCensusReport(
  facts: readonly EnrollmentFact[],
  programs: readonly ProgramRef[],
  filters: ReportFilters,
): CensusReport {
  const byProgram = new Map<string, CensusProgramRow>()
  const scoped = filters.programId
    ? programs.filter((program) => program.id === filters.programId)
    : programs

  for (const program of scoped) {
    byProgram.set(program.id, {
      programId: program.id,
      code: program.code,
      name: program.name,
      programType: program.programType,
      structure: program.programType === "short_course" ? "short_course" : "academic",
      total: 0,
      statuses: emptyStatusCounts(),
    })
  }

  const totals = emptyStatusCounts()
  for (const fact of facts) {
    let row = byProgram.get(fact.programId)
    if (!row) {
      row = {
        programId: fact.programId,
        code: "—",
        name: "Unknown program",
        programType: "unknown",
        structure: "unspecified",
        total: 0,
        statuses: emptyStatusCounts(),
      }
      byProgram.set(fact.programId, row)
    }
    row.statuses[fact.status] += 1
    row.total += 1
    totals[fact.status] += 1
  }

  const rows = [...byProgram.values()].sort(
    (a, b) => b.total - a.total || a.code.localeCompare(b.code),
  )

  return {
    id: "program-enrollment-census",
    total: facts.length,
    statuses: totals,
    programs: rows,
    filters,
    source: "enrollments",
  }
}

/** Enrollment rows per calendar month of enrollment_date, oldest first. */
export function buildActivityReport(
  facts: readonly EnrollmentFact[],
  filters: ReportFilters,
): ActivityReport {
  const byMonth = new Map<string, StatusCounts>()
  for (const fact of facts) {
    const key = monthKeyFromDateOnly(fact.enrollmentDate)
    if (!key) continue
    const counts = byMonth.get(key) ?? emptyStatusCounts()
    counts[fact.status] += 1
    byMonth.set(key, counts)
  }

  const factKeys = [...byMonth.keys()].sort()
  const start = filters.dateFrom ?? (factKeys[0] ? `${factKeys[0]}-01` : null)
  const end = filters.dateTo ?? (factKeys.at(-1) ? `${factKeys.at(-1)}-01` : null)
  const keys = (start && end ? monthKeysBetween(start, end) : null) ?? factKeys

  const months: ActivityMonthRow[] = keys.map((key) => {
    const statuses = emptyStatusCounts()
    const counts = byMonth.get(key)
    if (counts) addCounts(statuses, counts)
    const total = Object.values(statuses).reduce((sum, value) => sum + value, 0)
    return { key, label: monthLabel(key), total, statuses }
  })

  return {
    id: "enrollment-activity",
    total: facts.length,
    months,
    filters,
    source: "enrollments.enrollment_date",
    dateFieldKind: "date",
    timestampTimezone: "Africa/Mogadishu",
    groupingNote: ENROLLMENT_DATE_GROUPING_NOTE,
  }
}
