import type { Metadata } from 'next'

import { AdminReceipts } from '@/components/admin/finance/receipts'

export const metadata: Metadata = { title: 'Receipts' }

export default function Page() {
  return <AdminReceipts />
}
