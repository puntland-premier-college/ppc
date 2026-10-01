import type { Metadata } from 'next'

import { AdminEnrollments } from '@/components/admin/enrollments/enrollments-list'

export const metadata: Metadata = { title: 'Enrollment' }

export default function Page() {
  return <AdminEnrollments />
}
