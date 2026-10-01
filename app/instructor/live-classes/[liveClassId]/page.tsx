import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { InstructorLiveClassDetails } from '@/components/instructor/live-classes/live-class-details'
import { getLiveClass, liveClasses } from '@/data/schedule'

type Props = { params: Promise<{ liveClassId: string }> }

export function generateStaticParams() {
  return liveClasses.map((item) => ({ liveClassId: item.id }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { liveClassId } = await params
  const liveClass = getLiveClass(liveClassId)
  return { title: liveClass ? liveClass.title : 'Not found' }
}

export default async function Page({ params }: Props) {
  const { liveClassId } = await params
  const liveClass = getLiveClass(liveClassId)
  if (!liveClass) notFound()
  return <InstructorLiveClassDetails liveClass={liveClass} />
}
