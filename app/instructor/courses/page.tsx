import type { Metadata } from 'next'
import { Suspense } from 'react'

import {
  InstructorCoursesBody,
  InstructorCoursesBodySkeleton,
  InstructorCoursesShell,
} from '@/components/instructor/courses/courses-list'
import { listInstructorCourses } from '@/lib/instructor/courses'

export const metadata: Metadata = { title: 'My Courses' }
export const dynamic = 'force-dynamic'

async function InstructorCoursesLoader() {
  const result = await listInstructorCourses()
  return (
    <InstructorCoursesBody
      courses={result.ok ? result.courses : []}
      loadError={result.ok ? null : result.message}
    />
  )
}

export default function Page() {
  return (
    <InstructorCoursesShell>
      <Suspense fallback={<InstructorCoursesBodySkeleton />}>
        <InstructorCoursesLoader />
      </Suspense>
    </InstructorCoursesShell>
  )
}
