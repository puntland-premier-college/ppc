import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { InstructorAssignmentDetails } from '@/components/instructor/assignments/assignment-details'
import {
  getInstructorAssignmentDetail,
  listInstructorOfferingOptions,
} from '@/lib/assignments/queries'

type Props = { params: Promise<{ assignmentId: string }> }

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { assignmentId } = await params
  const result = await getInstructorAssignmentDetail(assignmentId)
  if (!result.ok || !('assignment' in result)) {
    return { title: 'Assignment' }
  }
  return { title: result.assignment.title }
}

export default async function Page({ params }: Props) {
  const { assignmentId } = await params
  const [detail, offerings] = await Promise.all([
    getInstructorAssignmentDetail(assignmentId),
    listInstructorOfferingOptions(),
  ])

  if (!detail.ok) {
    if ('notFound' in detail && detail.notFound) notFound()
    return (
      <section className="dashboard-content assignment-details-page">
        <p className="modal-muted">
          {'message' in detail ? detail.message : 'Assignment could not be loaded.'}
        </p>
      </section>
    )
  }

  return (
    <InstructorAssignmentDetails
      assignment={detail.assignment}
      roster={detail.roster}
      offerings={offerings}
    />
  )
}
