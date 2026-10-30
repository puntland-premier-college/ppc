import type { Metadata } from 'next'
import { Suspense } from 'react'

import {
  StudentExamsBody,
  StudentExamsShell,
} from '@/components/student/exams/exams-list'
import { listStudentExams } from '@/lib/exams/queries'

export const metadata: Metadata = { title: 'Exams' }
export const dynamic = 'force-dynamic'

async function StudentExamsLoader() {
  const result = await listStudentExams()
  return (
    <StudentExamsBody
      items={result.ok ? result.items : []}
      loadError={result.ok ? null : result.message}
    />
  )
}

export default function Page() {
  return (
    <StudentExamsShell>
      <Suspense
        fallback={
          <p className="modal-muted" style={{ padding: 24 }}>
            Loading exams…
          </p>
        }
      >
        <StudentExamsLoader />
      </Suspense>
    </StudentExamsShell>
  )
}
