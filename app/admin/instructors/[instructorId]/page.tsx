import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminInstructorDetails } from '@/components/admin/instructors/instructor-details'
import { Notice } from '@/components/shared/notice'
import { getAdminInstructorByNumber } from '@/lib/admin/identity'

type Props = { params: Promise<{ instructorId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { instructorId } = await params
  const result = await getAdminInstructorByNumber(decodeURIComponent(instructorId))
  if (result.ok) return { title: result.instructor.name }
  return { title: 'Instructor' }
}

export default async function Page({ params }: Props) {
  const { instructorId } = await params
  const result = await getAdminInstructorByNumber(decodeURIComponent(instructorId))

  if (!result.ok && 'notFound' in result && result.notFound) {
    notFound()
  }

  if (!result.ok && 'message' in result) {
    return (
      <section className="dashboard-content admin-student-details">
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }

  if (!result.ok) {
    notFound()
  }

  return <AdminInstructorDetails instructor={result.instructor} />
}
