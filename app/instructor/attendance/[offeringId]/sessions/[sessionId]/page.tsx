import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AttendanceRegister } from '@/components/attendance/attendance-register'
import { Notice } from '@/components/shared/notice'
import { getSessionRegister } from '@/lib/attendance/attendance'
import { eatTodayIsoDate } from '@/lib/timezone/somalia'

export const metadata: Metadata = { title: 'Register' }
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ offeringId: string; sessionId: string }> }

export default async function Page({ params }: Props) {
  const { offeringId, sessionId } = await params
  const result = await getSessionRegister(sessionId)
  if (!result.ok && 'notFound' in result) notFound()
  if (!result.ok) return <section className="dashboard-content"><Notice tone="error">{result.message}</Notice></section>
  if (result.data.offering.id !== offeringId) notFound()
  return <AttendanceRegister data={result.data} backHref={`/instructor/attendance/${offeringId}`} today={eatTodayIsoDate()} />
}
