import { getCollegeSettings } from '@/lib/settings/settings'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import { AdminReceiptDetails } from '@/components/admin/finance/receipts'
import { PortalContentSkeleton } from '@/components/shared/skeletons'
import { getAdminReceiptById } from '@/lib/admin/receipts'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ receiptId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { receiptId } = await params
  const result = await getAdminReceiptById(receiptId)
  if (result.ok) {
    return { title: result.receipt.receiptNumber || result.receipt.id }
  }
  return { title: 'Receipt' }
}

async function AdminReceiptDetailLoader({ receiptId }: { receiptId: string }) {
  const result = await getAdminReceiptById(receiptId)
  if (!result.ok) {
    if ('notFound' in result && result.notFound) notFound()
    notFound()
  }
  return <AdminReceiptDetails receipt={result.receipt} college={await getCollegeSettings()} />
}

export default async function Page({ params }: Props) {
  const { receiptId } = await params
  return (
    <Suspense
      fallback={
        <PortalContentSkeleton title="Receipt" description="Loading receipt…" />
      }
    >
      <AdminReceiptDetailLoader receiptId={receiptId} />
    </Suspense>
  )
}
