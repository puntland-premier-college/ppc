import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminInstructorDetails } from '@/components/admin/instructors/instructor-details'
import { getInstructor, instructors } from '@/data/instructors'

type Props = { params: Promise<{ instructorId: string }> }

export function generateStaticParams() {
  return instructors.map((item) => ({ instructorId: item.id }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { instructorId } = await params
  const instructor = getInstructor(instructorId)
  return { title: instructor ? instructor.name : 'Not found' }
}

export default async function Page({ params }: Props) {
  const { instructorId } = await params
  const instructor = getInstructor(instructorId)
  if (!instructor) notFound()
  return <AdminInstructorDetails instructor={instructor} />
}
