import type { Metadata } from 'next'
import { Suspense } from 'react'

import {
  InstructorAssignmentsBody,
  InstructorAssignmentsShell,
} from '@/components/instructor/assignments/assignments-list'
import {
  listInstructorAssignments,
  listInstructorOfferingOptions,
} from '@/lib/assignments/queries'

export const metadata: Metadata = { title: 'Assignments' }
export const dynamic = 'force-dynamic'

async function InstructorAssignmentsLoader() {
  const [list, offerings] = await Promise.all([
    listInstructorAssignments(),
    listInstructorOfferingOptions(),
  ])
  return (
    <InstructorAssignmentsBody
      items={list.ok ? list.items : []}
      offerings={offerings}
      loadError={list.ok ? null : list.message}
    />
  )
}

export default function Page() {
  return (
    <InstructorAssignmentsShell>
      <Suspense
        fallback={
          <p className="modal-muted" style={{ padding: 24 }}>
            Loading assignments…
          </p>
        }
      >
        <InstructorAssignmentsLoader />
      </Suspense>
    </InstructorAssignmentsShell>
  )
}
