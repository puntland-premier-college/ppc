import type { Metadata } from 'next'
import { Suspense } from 'react'

import {
  StudentCalendarBody,
  StudentCalendarShell,
} from '@/components/student/calendar'
import { listStudentScheduleEvents } from '@/lib/live-classes/queries'

export const metadata: Metadata = { title: 'Calendar' }
export const dynamic = 'force-dynamic'

async function StudentCalendarLoader() {
  const result = await listStudentScheduleEvents()
  return (
    <StudentCalendarBody
      events={result.ok ? result.events : []}
      loadError={result.ok ? null : result.message}
    />
  )
}

export default function Page() {
  return (
    <StudentCalendarShell>
      <Suspense
        fallback={
          <p className="modal-muted" style={{ padding: 24 }}>
            Loading calendar…
          </p>
        }
      >
        <StudentCalendarLoader />
      </Suspense>
    </StudentCalendarShell>
  )
}
