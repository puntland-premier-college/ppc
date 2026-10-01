import type { Metadata } from 'next'

import { AdminInstructors } from '@/components/admin/instructors/instructors-list'

export const metadata: Metadata = { title: 'Instructors' }

export default function Page() {
  return <AdminInstructors />
}
