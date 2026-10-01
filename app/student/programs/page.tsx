import type { Metadata } from 'next'

import { StudentPrograms } from '@/components/student/programs'

export const metadata: Metadata = { title: 'My Programs' }

export default function Page() {
  return <StudentPrograms />
}
