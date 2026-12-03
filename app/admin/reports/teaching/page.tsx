import type { Metadata } from 'next'

import { BarList, ChartCard, DataTable, KpiTiles } from '@/components/reports/charts'
import { ReportHeader } from '@/components/reports/report-header'
import { Notice } from '@/components/shared/notice'
import { loadTeachingReport } from '@/lib/admin/reports/insights'

export const metadata: Metadata = { title: 'Instructors & courses report' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const result = await loadTeachingReport()
  if (!result.ok) {
    return (
      <section className="dashboard-content rpt-page">
        <ReportHeader eyebrow="Reports" title="Instructors & courses" description="" />
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }
  const d = result.data
  return (
    <section className="dashboard-content rpt-page">
      <ReportHeader eyebrow="Reports" title="Instructors & courses" description="Who teaches what, and how many students each course has." />
      <KpiTiles
        items={[
          { label: 'Instructors', value: String(d.instructors.length) },
          { label: 'Course offerings', value: String(d.courses.length) },
          { label: 'Course seats taken', value: String(d.courses.reduce((t, c) => t + c.students, 0)) },
          { label: 'Published lessons', value: String(d.courses.reduce((t, c) => t + c.lessons, 0)) },
        ]}
      />
      <div className="rpt-grid">
        <ChartCard
          title="Students per instructor"
          empty={!d.instructors.length}
          table={{
            columns: ['Instructor', 'ID', 'Department', 'Status', 'Courses', 'Students', 'Exams'],
            rows: d.instructors.map((i) => [i.name, i.number, i.department, i.status, i.courses, i.students, i.exams]),
          }}
        >
          <BarList data={d.instructors.map((i) => ({ label: i.name, value: i.students, hint: `${i.courses} courses` }))} />
        </ChartCard>
        <ChartCard
          title="Students per course"
          empty={!d.courses.length}
          table={{
            columns: ['Course', 'Instructor', 'Semester', 'Status', 'Students', 'Published lessons'],
            rows: d.courses.map((c) => [c.label, c.instructor, c.semester, c.status, c.students, c.lessons]),
          }}
        >
          <BarList data={d.courses.map((c) => ({ label: c.label, value: c.students, hint: c.instructor }))} />
        </ChartCard>
      </div>
      <ChartCard title="Instructors" empty={!d.instructors.length}>
        <DataTable
          columns={['Instructor', 'ID', 'Department', 'Status', 'Courses', 'Students', 'Exams']}
          rows={d.instructors.map((i) => [i.name, i.number, i.department, i.status, i.courses, i.students, i.exams])}
        />
      </ChartCard>
    </section>
  )
}
