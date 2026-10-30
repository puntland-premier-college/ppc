import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { InstructorExamDetails } from '@/components/instructor/exams/exam-details'
import {
  getInstructorExamDetail,
  listInstructorOfferingOptions,
} from '@/lib/exams/queries'

type Props = { params: Promise<{ examId: string }> }

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { examId } = await params
  const result = await getInstructorExamDetail(examId)
  if (!result.ok || !('exam' in result)) {
    return { title: 'Exam' }
  }
  return { title: result.exam.title }
}

export default async function Page({ params }: Props) {
  const { examId } = await params
  const [detail, offerings] = await Promise.all([
    getInstructorExamDetail(examId),
    listInstructorOfferingOptions(),
  ])

  if (!detail.ok) {
    if ('notFound' in detail && detail.notFound) notFound()
    return (
      <section className="dashboard-content assignment-details-page">
        <p className="modal-muted">
          {'message' in detail ? detail.message : 'Exam could not be loaded.'}
        </p>
      </section>
    )
  }

  return <InstructorExamDetails exam={detail.exam} offerings={offerings} />
}
