import { programStructureLabel, programTypeLabel } from '@/lib/admin/reports/academic'
import {
  DB_ENROLLMENT_STATUSES,
  enrollmentStatusLabel,
  type ActivityReport,
  type CensusReport,
} from '@/lib/admin/reports/types'

function formatCount(value: number): string {
  return value.toLocaleString('en-US')
}

function share(part: number, total: number): string {
  if (total === 0) return '—'
  return `${((part / total) * 100).toFixed(1)}%`
}

function Empty({ children }: { children: string }) {
  return <div className="managed-student-empty">{children}</div>
}

export function CensusTable({ report }: { report: CensusReport }) {
  if (report.programs.length === 0) {
    return <Empty>No programs or enrollment records match these filters.</Empty>
  }
  return (
    <div className="managed-student-table-wrap">
      <table className="managed-student-table reports-table">
        <caption className="sr-only">Program enrollment census</caption>
        <thead>
          <tr>
            <th>Program</th>
            <th>Type</th>
            <th>Structure</th>
            {DB_ENROLLMENT_STATUSES.map((status) => (
              <th key={status} className="num">
                {enrollmentStatusLabel(status)}
              </th>
            ))}
            <th className="num">Total</th>
            <th className="num">Share</th>
          </tr>
        </thead>
        <tbody>
          {report.programs.map((row) => (
            <tr key={row.programId}>
              <td>
                <strong>{row.name}</strong>
                <small className="reports-code">{row.code}</small>
              </td>
              <td>{programTypeLabel(row.programType)}</td>
              <td>{programStructureLabel(row.programType)}</td>
              {DB_ENROLLMENT_STATUSES.map((status) => (
                <td key={status} className="num">
                  {formatCount(row.statuses[status])}
                </td>
              ))}
              <td className="num">
                <strong>{formatCount(row.total)}</strong>
              </td>
              <td className="num">{share(row.total, report.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={3}>
              All programs
            </th>
            {DB_ENROLLMENT_STATUSES.map((status) => (
              <td key={status} className="num">
                {formatCount(report.statuses[status])}
              </td>
            ))}
            <td className="num">
              <strong>{formatCount(report.total)}</strong>
            </td>
            <td className="num">{report.total ? '100%' : '—'}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

export function ActivityTable({ report }: { report: ActivityReport }) {
  if (report.months.length === 0) {
    return <Empty>No enrollment records match these filters.</Empty>
  }
  const peak = Math.max(1, ...report.months.map((month) => month.total))
  return (
    <div className="managed-student-table-wrap">
      <table className="managed-student-table reports-table">
        <caption className="sr-only">Enrollment activity by month</caption>
        <thead>
          <tr>
            <th>Month</th>
            {DB_ENROLLMENT_STATUSES.map((status) => (
              <th key={status} className="num">
                {enrollmentStatusLabel(status)}
              </th>
            ))}
            <th className="num">Total</th>
            <th aria-hidden="true" />
          </tr>
        </thead>
        <tbody>
          {report.months.map((month) => (
            <tr key={month.key}>
              <td>
                <strong>{month.label}</strong>
              </td>
              {DB_ENROLLMENT_STATUSES.map((status) => (
                <td key={status} className="num">
                  {formatCount(month.statuses[status])}
                </td>
              ))}
              <td className="num">
                <strong>{formatCount(month.total)}</strong>
              </td>
              <td aria-hidden="true" className="reports-bar-cell">
                <span className="reports-bar" style={{ width: `${(month.total / peak) * 100}%` }} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={DB_ENROLLMENT_STATUSES.length + 1}>
              Total
            </th>
            <td className="num">
              <strong>{formatCount(report.total)}</strong>
            </td>
            <td aria-hidden="true" />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
