import type { Metadata } from 'next'
import { Suspense } from 'react'

import { AdminPayments } from '@/components/admin/finance/payments'
import { AdminManagedListSkeleton } from '@/components/shared/skeletons'
import {
  EMPTY_PAYMENT_FORM_OPTIONS,
  listAdminPayments,
  loadPaymentFormOptions,
} from '@/lib/admin/payments'

export const metadata: Metadata = { title: 'Payments' }

async function AdminPaymentsLoader() {
  const [paymentsResult, optionsResult] = await Promise.all([
    listAdminPayments(),
    loadPaymentFormOptions(),
  ])

  const options = optionsResult.ok
    ? optionsResult.options
    : EMPTY_PAYMENT_FORM_OPTIONS

  if (!paymentsResult.ok) {
    return (
      <AdminPayments
        payments={[]}
        options={options}
        loadError={paymentsResult.message}
      />
    )
  }

  return <AdminPayments payments={paymentsResult.payments} options={options} />
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="payments" />}>
      <AdminPaymentsLoader />
    </Suspense>
  )
}
