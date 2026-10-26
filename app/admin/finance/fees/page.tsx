import type { Metadata } from 'next'
import { Suspense } from 'react'

import { AdminFeeStructures } from '@/components/admin/finance/fee-structures'
import { AdminManagedListSkeleton } from '@/components/shared/skeletons'
import {
  EMPTY_FEE_FORM_OPTIONS,
  listAdminFeeStructures,
  loadFeeFormOptions,
} from '@/lib/admin/fees'

export const metadata: Metadata = { title: 'Fee Structures' }

async function AdminFeesLoader() {
  const [feesResult, optionsResult] = await Promise.all([
    listAdminFeeStructures(),
    loadFeeFormOptions(),
  ])

  const options = optionsResult.ok ? optionsResult.options : EMPTY_FEE_FORM_OPTIONS

  if (!feesResult.ok) {
    return (
      <AdminFeeStructures
        fees={[]}
        options={options}
        loadError={feesResult.message}
      />
    )
  }

  return <AdminFeeStructures fees={feesResult.fees} options={options} />
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="fees" />}>
      <AdminFeesLoader />
    </Suspense>
  )
}
