import type { Metadata } from 'next'

import { AdminStudents } from '@/components/admin/students/students-list'

export const metadata: Metadata = { title: 'Students' }

export default function Page() {
  return <AdminStudents />
}
