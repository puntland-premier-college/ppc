import type { Metadata } from 'next'
import { Suspense } from 'react'

import {
  InstructorExamsBody,
  InstructorExamsShell,
} from '@/components/instructor/exams/exams-list'
import {
  listInstructorExams,
  listInstructorOfferingOptions,
} from '@/lib/exams/queries'

export const metadata: Metadata = { title: 'Exams' }
export const dynamic = 'force-dynamic'

async function InstructorExamsLoader() {
  const [list, offerings] = await Promise.all([
    listInstructorExams(),
    listInstructorOfferingOptions(),
  ])
  return (
    <InstructorExamsBody
      items={list.ok ? list.items : []}
      offerings={offerings}
      loadError={list.ok ? null : list.message}
    />
  )
}

export default function Page() {
  return (
    <InstructorExamsShell>
      <Suspense
        fallback={
          <p className="modal-muted" style={{ padding: 24 }}>
            Loading exams…
          </p>
        }
      >
        <InstructorExamsLoader />
      </Suspense>
    </InstructorExamsShell>
  )
}
