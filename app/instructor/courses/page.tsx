import type { Metadata } from 'next'

import { InstructorCourses } from '@/components/instructor/courses/courses-list'

export const metadata: Metadata = { title: 'My Courses' }

export default function Page() {
  return <InstructorCourses />
}
