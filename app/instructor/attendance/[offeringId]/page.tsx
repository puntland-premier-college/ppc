import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AttendanceCourse } from '@/components/attendance/attendance-course'
import { Notice } from '@/components/shared/notice'
import { getOfferingAttendance } from '@/lib/attendance/attendance'
import { eatTodayIsoDate } from '@/lib/timezone/somalia'

export const metadata: Metadata = { title: 'Course attendance' }
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ offeringId: string }> }

export default async function Page({ params }: Props) {
  const { offeringId } = await params
  const result = await getOfferingAttendance(offeringId)
  if (!result.ok && 'notFound' in result) notFound()
  if (!result.ok) return <section className="dashboard-content"><Notice tone="error">{result.message}</Notice></section>
  return (
    <AttendanceCourse
      data={result.data}
      basePath="/instructor/attendance"
      backHref="/instructor/attendance"
      backLabel="All courses"
      today={eatTodayIsoDate()}
    />
  )
}
