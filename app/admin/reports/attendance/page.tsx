import type { Metadata } from 'next'
import Link from 'next/link'

import { BarList, ChartCard, DataTable, KpiTiles } from '@/components/reports/charts'
import { ReportHeader } from '@/components/reports/report-header'
import { Notice } from '@/components/shared/notice'
import { loadAttendanceReport } from '@/lib/admin/reports/insights'
import { ATTENDANCE_THRESHOLD } from '@/lib/attendance/shared'

export const metadata: Metadata = { title: 'Attendance report' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const result = await loadAttendanceReport()
  if (!result.ok) {
    return (
      <section className="dashboard-content rpt-page">
        <ReportHeader eyebrow="Reports" title="Attendance" description="" />
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }
  const d = result.data
  return (
    <section className="dashboard-content rpt-page">
      <ReportHeader
        eyebrow="Reports"
        title="Attendance"
        description={`Attendance per course. Late counts as present, excused is not counted. Below ${ATTENDANCE_THRESHOLD}% is flagged.`}
        actions={
          <Link className="outline-button" href="/admin/attendance">
            Open attendance
          </Link>
        }
      />
      <KpiTiles
        items={[
          { label: 'Courses', value: String(d.courses.length) },
          { label: 'Sessions held', value: String(d.courses.reduce((t, c) => t + c.sessions, 0)) },
          {
            label: 'Average attendance',
            value: d.average === null ? '—' : `${d.average}%`,
            tone: d.average === null ? undefined : d.average >= ATTENDANCE_THRESHOLD ? 'good' : 'bad',
          },
          { label: `Students below ${ATTENDANCE_THRESHOLD}%`, value: String(d.lowStudents.length), tone: d.lowStudents.length ? 'bad' : 'good' },
        ]}
      />
      <div className="rpt-grid">
        <ChartCard
          title="Average attendance per course"
          empty={!d.courses.some((c) => c.average !== null)}
          table={{
            columns: ['Course', 'Instructor', 'Students', 'Sessions', 'Average %', `Below ${ATTENDANCE_THRESHOLD}%`],
            rows: d.courses.map((c) => [c.label, c.instructor, c.students, c.sessions, c.average ?? '', c.below]),
          }}
        >
          <BarList data={d.courses.filter((c) => c.average !== null).map((c) => ({ label: c.label, value: c.average ?? 0, hint: c.instructor }))} unit="%" max={100} />
        </ChartCard>
        <ChartCard title={`Students below ${ATTENDANCE_THRESHOLD}%`} subtitle="Lowest first" empty={!d.lowStudents.length}>
          <DataTable
            columns={['Student', 'ID', 'Course', 'Attendance', 'Absent']}
            rows={d.lowStudents.map((x) => [x.name, x.studentNumber, x.course, `${x.percent}%`, x.absent])}
          />
        </ChartCard>
      </div>
    </section>
  )
}
