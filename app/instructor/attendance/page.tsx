import type { Metadata } from 'next'

import { AttendanceOverview } from '@/components/attendance/attendance-overview'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { listTeachingAttendance } from '@/lib/attendance/attendance'

export const metadata: Metadata = { title: 'Attendance' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const result = await listTeachingAttendance()
  return (
    <section className="dashboard-content attendance-page">
      <PageHeader
        className="assignments-header"
        eyebrow="Teaching"
        title="Attendance"
        description="Add a session for each class meeting and take the register. Students below 75% are flagged."
      />
      {result.ok ? (
        <AttendanceOverview offerings={result.data} basePath="/instructor/attendance" secondaryLabel="Semester" />
      ) : (
        <Notice tone="error">{result.message}</Notice>
      )}
    </section>
  )
}
