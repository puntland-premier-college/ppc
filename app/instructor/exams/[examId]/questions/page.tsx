import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { InstructorQuestionManager } from '@/components/instructor/exams/question-editor'
import { PageHeader } from '@/components/shared/page-header'
import { getInstructorExamDetail } from '@/lib/exams/queries'

type Props = { params: Promise<{ examId: string }> }

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { examId } = await params
  const result = await getInstructorExamDetail(examId)
  if (!result.ok || !('exam' in result)) return { title: 'Questions' }
  return { title: `${result.exam.title} · Questions` }
}

export default async function Page({ params }: Props) {
  const { examId } = await params
  const detail = await getInstructorExamDetail(examId)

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

  return (
    <section className="dashboard-content assignment-details-page">
      <Link className="back-course-link" href={`/instructor/exams/${examId}`}>
        ← Back to exam
      </Link>
      <PageHeader
        className="assignments-header"
        eyebrow={detail.exam.courseCode}
        title={`${detail.exam.title} · Questions`}
        description="Write multiple choice, true/false, direct and essay questions. Objective questions are marked automatically."
      />
      <InstructorQuestionManager exam={detail.exam} />
    </section>
  )
}
