import type { Metadata } from 'next'

import { AdminCourses } from '@/components/admin/courses/courses-list'

export const metadata: Metadata = { title: 'Courses' }

export default function Page() {
  return <AdminCourses />
}
