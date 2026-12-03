import type { Metadata } from 'next'

import { AttendanceOverview } from '@/components/attendance/attendance-overview'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { getAdminAttendanceOverview } from '@/lib/attendance/attendance'

export const metadata: Metadata = { title: 'Attendance' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const result = await getAdminAttendanceOverview()
  return (
    <section className="dashboard-content attendance-page">
      <PageHeader
        className="admin-page-header"
        eyebrow="Academics"
        title="Attendance"
        description="Attendance for every course. Late counts as present, excused is not counted, and students below 75% are flagged."
      />
      {result.ok ? (
        <AttendanceOverview offerings={result.data} basePath="/admin/attendance" secondaryLabel="Instructor" />
      ) : (
        <Notice tone="error">{result.message}</Notice>
      )}
    </section>
  )
}
