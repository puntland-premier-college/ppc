import type { Metadata } from 'next'
import { Suspense } from 'react'

import { StudentCoursesList } from '@/components/student/courses/courses-list'
import { PortalContentSkeleton } from '@/components/shared/skeletons'
import { listStudentCourses } from '@/lib/student/learning'

export const metadata: Metadata = { title: 'My Courses' }

async function StudentCoursesLoader() {
  const result = await listStudentCourses()
  if (!result.ok) {
    return <StudentCoursesList courses={[]} loadError={result.message} />
  }
  return <StudentCoursesList courses={result.courses} />
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <PortalContentSkeleton
          title="My Courses"
          description="Loading your course enrollments…"
        />
      }
    >
      <StudentCoursesLoader />
    </Suspense>
  )
}
