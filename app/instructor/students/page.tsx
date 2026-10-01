import type { Metadata } from 'next'

import { InstructorStudents } from '@/components/instructor/students/students-list'

export const metadata: Metadata = { title: 'Students' }

export default function Page() {
  return <InstructorStudents />
}
