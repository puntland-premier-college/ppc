import type { Metadata } from 'next'
import { Suspense } from 'react'

import {
  InstructorStudentsBody,
  InstructorStudentsBodySkeleton,
  InstructorStudentsShell,
} from '@/components/instructor/students/students-list'
import { listInstructorStudents } from '@/lib/instructor/students'

export const metadata: Metadata = { title: 'Students' }
export const dynamic = 'force-dynamic'

async function InstructorStudentsLoader() {
  const result = await listInstructorStudents()
  return (
    <InstructorStudentsBody
      students={result.ok ? result.students : []}
      stats={
        result.ok
          ? result.stats
          : {
              totalStudents: 0,
              activeStudents: 0,
              averageProgress: null,
              atRiskStudents: 0,
            }
      }
      emptyReason={result.ok ? result.emptyReason ?? null : null}
      loadError={result.ok ? null : result.message}
    />
  )
}

export default function Page() {
  return (
    <InstructorStudentsShell>
      <Suspense fallback={<InstructorStudentsBodySkeleton />}>
        <InstructorStudentsLoader />
      </Suspense>
    </InstructorStudentsShell>
  )
}
