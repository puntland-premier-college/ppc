import type { Metadata } from 'next'

import { StudentFinance } from '@/components/student/finance/finance-page'

export const metadata: Metadata = { title: 'Finance' }

export default function Page() {
  return <StudentFinance />
}
