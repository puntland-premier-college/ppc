import Link from 'next/link'

import {
  DB_ENROLLMENT_STATUSES,
  enrollmentStatusLabel,
  type ReportFilterContext,
  type ReportFilters,
} from '@/lib/admin/reports/types'

/** Plain GET form: filters live in the URL, so a report view can be bookmarked or shared. */
export function ReportFiltersForm({
  action,
  filters,
  context,
}: {
  action: string
  filters: ReportFilters
  context: ReportFilterContext
}) {
  const yearName = new Map(context.academicYears.map((year) => [year.id, year.name]))
  return (
    <form className="admin-student-filters reports-filters" action={action} method="get">
      <label>
        <span>Program</span>
        <select name="programId" defaultValue={filters.programId ?? ''}>
          <option value="">All programs</option>
          {context.programs.map((program) => (
            <option key={program.id} value={program.id}>
              {program.code} — {program.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Academic year</span>
        <select name="academicYearId" defaultValue={filters.academicYearId ?? ''}>
          <option value="">All academic years</option>
          {context.academicYears.map((year) => (
            <option key={year.id} value={year.id}>
              {year.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Semester</span>
        <select name="semesterId" defaultValue={filters.semesterId ?? ''}>
          <option value="">All semesters</option>
          {context.semesters.map((semester) => (
            <option key={semester.id} value={semester.id}>
              {yearName.get(semester.academicYearId) ?? 'Unknown year'} · {semester.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Status</span>
        <select name="status" defaultValue={filters.status ?? ''}>
          <option value="">All statuses</option>
          {DB_ENROLLMENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {enrollmentStatusLabel(status)}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Enrolled from</span>
        <input type="date" name="dateFrom" defaultValue={filters.dateFrom ?? ''} />
      </label>
      <label>
        <span>Enrolled to</span>
        <input type="date" name="dateTo" defaultValue={filters.dateTo ?? ''} />
      </label>
      <div className="reports-filter-actions">
        <button className="button" type="submit">
          Apply
        </button>
        <Link className="outline-button" href={action}>
          Clear
        </Link>
      </div>
    </form>
  )
}
