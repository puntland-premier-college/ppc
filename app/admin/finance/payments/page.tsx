import type { Metadata } from 'next'

import { AdminPayments } from '@/components/admin/finance/payments'

export const metadata: Metadata = { title: 'Payments' }

export default function Page() {
  return <AdminPayments />
}
