import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { InstructorAssignmentDetails } from '@/components/instructor/assignments/assignment-details'
import { getAssignment, assignments } from '@/data/assessments'

type Props = { params: Promise<{ assignmentId: string }> }

export function generateStaticParams() {
  return assignments.map((item) => ({ assignmentId: item.id }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { assignmentId } = await params
  const assignment = getAssignment(assignmentId)
  return { title: assignment ? assignment.title : 'Not found' }
}

export default async function Page({ params }: Props) {
  const { assignmentId } = await params
  const assignment = getAssignment(assignmentId)
  if (!assignment) notFound()
  return <InstructorAssignmentDetails assignment={assignment} />
}
