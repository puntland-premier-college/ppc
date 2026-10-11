import type { Metadata } from 'next'

import { AdminFeeStructures } from '@/components/admin/finance/fee-structures'

export const metadata: Metadata = { title: 'Fee Structures' }

export default function Page() {
  return <AdminFeeStructures />
}
