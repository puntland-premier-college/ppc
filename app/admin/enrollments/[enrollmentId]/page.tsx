import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminEnrollmentDetails } from '@/components/admin/enrollments/enrollment-details'
import { getEnrollment, enrollments } from '@/data/enrollments'

type Props = { params: Promise<{ enrollmentId: string }> }

export function generateStaticParams() {
  return enrollments.map((item) => ({ enrollmentId: item.id }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { enrollmentId } = await params
  const enrollment = getEnrollment(enrollmentId)
  return { title: enrollment ? enrollment.id : 'Not found' }
}

export default async function Page({ params }: Props) {
  const { enrollmentId } = await params
  const enrollment = getEnrollment(enrollmentId)
  if (!enrollment) notFound()
  return <AdminEnrollmentDetails enrollment={enrollment} />
}
