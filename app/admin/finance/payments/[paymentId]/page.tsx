import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import { AdminPaymentDetails } from '@/components/admin/finance/payments'
import { PortalContentSkeleton } from '@/components/shared/skeletons'
import { getAdminPaymentById } from '@/lib/admin/payments'

type Props = { params: Promise<{ paymentId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { paymentId } = await params
  const result = await getAdminPaymentById(paymentId)
  if (result.ok) return { title: result.payment.reference }
  return { title: 'Payment' }
}

async function AdminPaymentDetailLoader({ paymentId }: { paymentId: string }) {
  const result = await getAdminPaymentById(paymentId)
  if (!result.ok) {
    if ('notFound' in result && result.notFound) notFound()
    notFound()
  }
  return <AdminPaymentDetails payment={result.payment} />
}

export default async function Page({ params }: Props) {
  const { paymentId } = await params
  return (
    <Suspense
      fallback={
        <PortalContentSkeleton title="Payment" description="Loading payment details…" />
      }
    >
      <AdminPaymentDetailLoader paymentId={paymentId} />
    </Suspense>
  )
}
