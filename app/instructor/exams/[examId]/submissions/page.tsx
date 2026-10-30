import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { InstructorExamSubmissionsList } from '@/components/instructor/exams/exam-submissions'
import { listInstructorExamAttempts } from '@/lib/exams/queries'

type Props = { params: Promise<{ examId: string }> }

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { examId } = await params
  const result = await listInstructorExamAttempts(examId)
  if (!result.ok || !('examTitle' in result)) return { title: 'Submissions' }
  return { title: `${result.examTitle} · Submissions` }
}

export default async function Page({ params }: Props) {
  const { examId } = await params
  const result = await listInstructorExamAttempts(examId)

  if (!result.ok) {
    if ('notFound' in result && result.notFound) notFound()
    return (
      <section className="dashboard-content assignments-page">
        <p className="modal-muted">
          {'message' in result ? result.message : 'Submissions could not be loaded.'}
        </p>
      </section>
    )
  }

  return (
    <InstructorExamSubmissionsList
      examId={examId}
      examTitle={result.examTitle}
      maxScore={result.maxScore}
      stats={result.stats}
      items={result.items}
    />
  )
}
