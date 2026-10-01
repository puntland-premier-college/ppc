import type { Metadata } from 'next'

import { AdminExams } from '@/components/admin/exams/exams-results'

export const metadata: Metadata = { title: 'Exams & Results' }

export default function Page() {
  return <AdminExams />
}
