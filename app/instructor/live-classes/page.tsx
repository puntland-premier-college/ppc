import type { Metadata } from 'next'
import { Suspense } from 'react'

import {
  InstructorLiveClassesBody,
  InstructorLiveClassesShell,
} from '@/components/instructor/live-classes/live-classes-list'
import {
  listInstructorLiveClasses,
  listInstructorOfferingOptions,
} from '@/lib/live-classes/queries'

export const metadata: Metadata = { title: 'Live Classes' }
export const dynamic = 'force-dynamic'

async function InstructorLiveClassesLoader() {
  const [list, offerings] = await Promise.all([
    listInstructorLiveClasses(),
    listInstructorOfferingOptions(),
  ])
  return (
    <InstructorLiveClassesBody
      items={list.ok ? list.items : []}
      offerings={offerings}
      loadError={list.ok ? null : list.message}
    />
  )
}

export default function Page() {
  return (
    <InstructorLiveClassesShell>
      <Suspense
        fallback={
          <p className="modal-muted" style={{ padding: 24 }}>
            Loading live classes…
          </p>
        }
      >
        <InstructorLiveClassesLoader />
      </Suspense>
    </InstructorLiveClassesShell>
  )
}
