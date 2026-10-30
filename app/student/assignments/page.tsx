import type { Metadata } from 'next'
import { Suspense } from 'react'

import {
  StudentAssignmentsBody,
  StudentAssignmentsShell,
} from '@/components/student/assignments/assignments-list'
import { listStudentAssignments } from '@/lib/assignments/queries'

export const metadata: Metadata = { title: 'Assignments' }
export const dynamic = 'force-dynamic'

async function StudentAssignmentsLoader() {
  const result = await listStudentAssignments()
  return (
    <StudentAssignmentsBody
      items={result.ok ? result.items : []}
      loadError={result.ok ? null : result.message}
    />
  )
}

export default function Page() {
  return (
    <StudentAssignmentsShell>
      <Suspense
        fallback={
          <p className="modal-muted" style={{ padding: 24 }}>
            Loading assignments…
          </p>
        }
      >
        <StudentAssignmentsLoader />
      </Suspense>
    </StudentAssignmentsShell>
  )
}
