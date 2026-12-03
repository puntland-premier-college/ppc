import type { Metadata } from 'next'

import { ReportHeader } from '@/components/reports/report-header'
import { StudentPicker } from '@/components/reports/student-picker'
import { Notice } from '@/components/shared/notice'
import { listStudentsForReport } from '@/lib/admin/reports/student-report'

export const metadata: Metadata = { title: 'Student report' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const result = await listStudentsForReport()
  return (
    <section className="dashboard-content rpt-page">
      <ReportHeader
        eyebrow="Reports"
        title="Student report"
        description="Pick a student to see everything about them on one page: programs, courses, attendance, exam results, fees and certificates."
      />
      {result.ok ? <StudentPicker students={result.students} /> : <Notice tone="error">{result.message}</Notice>}
    </section>
  )
}
