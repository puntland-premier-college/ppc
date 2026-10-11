import type { Metadata } from 'next'

import { AdminInvoices } from '@/components/admin/finance/invoices'

export const metadata: Metadata = { title: 'Invoices' }

export default function Page() {
  return <AdminInvoices />
}
