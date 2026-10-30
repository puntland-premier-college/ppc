import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { InstructorLiveClassDetails } from '@/components/instructor/live-classes/live-class-details'
import {
  getInstructorLiveClassDetail,
  listInstructorOfferingOptions,
} from '@/lib/live-classes/queries'

type Props = { params: Promise<{ liveClassId: string }> }

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { liveClassId } = await params
  const result = await getInstructorLiveClassDetail(liveClassId)
  if (!result.ok || !('liveClass' in result)) return { title: 'Live Class' }
  return { title: result.liveClass.title }
}

export default async function Page({ params }: Props) {
  const { liveClassId } = await params
  const [detail, offerings] = await Promise.all([
    getInstructorLiveClassDetail(liveClassId),
    listInstructorOfferingOptions(),
  ])

  if (!detail.ok) {
    if ('notFound' in detail && detail.notFound) notFound()
    return (
      <section className="dashboard-content live-details-page">
        <p className="modal-muted">
          {'message' in detail ? detail.message : 'Live class could not be loaded.'}
        </p>
      </section>
    )
  }

  return (
    <InstructorLiveClassDetails
      liveClass={detail.liveClass}
      roster={detail.roster}
      offerings={offerings}
    />
  )
}
