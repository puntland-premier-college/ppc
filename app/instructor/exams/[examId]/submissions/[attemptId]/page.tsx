import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { InstructorAttemptGrading } from '@/components/instructor/exams/exam-submissions'
import { getInstructorAttemptDetail } from '@/lib/exams/queries'

type Props = {
  params: Promise<{ examId: string; attemptId: string }>
}

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { examId, attemptId } = await params
  const result = await getInstructorAttemptDetail(examId, attemptId)
  if (!result.ok || !('detail' in result)) return { title: 'Attempt' }
  return {
    title: `${result.detail.attempt.studentName} · ${result.detail.examTitle}`,
  }
}

export default async function Page({ params }: Props) {
  const { examId, attemptId } = await params
  const result = await getInstructorAttemptDetail(examId, attemptId)

  if (!result.ok) {
    if ('notFound' in result && result.notFound) notFound()
    return (
      <section className="dashboard-content assignment-details-page">
        <p className="modal-muted">
          {'message' in result ? result.message : 'Attempt could not be loaded.'}
        </p>
      </section>
    )
  }

  return <InstructorAttemptGrading detail={result.detail} />
}
