import type { Metadata } from 'next'
import { Suspense } from 'react'

import { AdminReceipts } from '@/components/admin/finance/receipts'
import { AdminManagedListSkeleton } from '@/components/shared/skeletons'
import { listAdminReceipts } from '@/lib/admin/receipts'

export const metadata: Metadata = { title: 'Receipts' }

/** Always load live Supabase rows — never statically cache mock/demo receipts. */
export const dynamic = 'force-dynamic'

async function AdminReceiptsLoader() {
  const result = await listAdminReceipts()

  if (!result.ok) {
    return <AdminReceipts receipts={[]} loadError={result.message} />
  }

  return <AdminReceipts receipts={result.receipts} />
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="payments" />}>
      <AdminReceiptsLoader />
    </Suspense>
  )
}
