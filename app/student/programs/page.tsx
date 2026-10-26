import type { Metadata } from 'next'
import { Suspense } from 'react'

import { StudentPrograms } from '@/components/student/programs'
import { PortalContentSkeleton } from '@/components/shared/skeletons'
import { listStudentPrograms } from '@/lib/student/programs'

export const metadata: Metadata = { title: 'My Programs' }

async function StudentProgramsLoader() {
  const result = await listStudentPrograms()
  if (!result.ok) {
    return <StudentPrograms programs={[]} loadError={result.message} />
  }
  return <StudentPrograms programs={result.programs} />
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <PortalContentSkeleton
          title="My Programs"
          description="Loading your program enrollments…"
        />
      }
    >
      <StudentProgramsLoader />
    </Suspense>
  )
}
