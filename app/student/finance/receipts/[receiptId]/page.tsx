import { getCollegeSettings } from '@/lib/settings/settings'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { StudentReceipt } from '@/components/student/finance/student-receipt'
import { getAdminReceiptById } from '@/lib/admin/receipts'

export const metadata: Metadata = { title: 'Receipt' }
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ receiptId: string }> }

export default async function Page({ params }: Props) {
  const { receiptId } = await params
  // Session client: RLS (receipts_student_select) only returns the student's own receipts,
  // so another student's receipt id resolves to "not found".
  const result = await getAdminReceiptById(receiptId)
  if (!result.ok) notFound()
  return <StudentReceipt receipt={result.receipt} college={await getCollegeSettings()} />
}
