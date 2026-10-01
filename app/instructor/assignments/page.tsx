import type { Metadata } from 'next'

import { InstructorAssignments } from '@/components/instructor/assignments/assignments-list'

export const metadata: Metadata = { title: 'Assignments' }

export default function Page() {
  return <InstructorAssignments />
}
