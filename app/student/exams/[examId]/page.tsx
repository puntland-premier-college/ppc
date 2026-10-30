import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { StudentExamTake } from '@/components/student/exams/exam-take'
import { getStudentExamTakeView } from '@/lib/exams/queries'

type Props = { params: Promise<{ examId: string }> }

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { examId } = await params
  const result = await getStudentExamTakeView(examId)
  if (!result.ok || !('view' in result)) return { title: 'Exam' }
  return { title: result.view.exam.title }
}

export default async function Page({ params }: Props) {
  const { examId } = await params
  const result = await getStudentExamTakeView(examId)

  if (!result.ok) {
    if ('notFound' in result && result.notFound) notFound()
    return (
      <section className="dashboard-content assignment-details-page">
        <p className="modal-muted">
          {'message' in result ? result.message : 'Exam could not be loaded.'}
        </p>
      </section>
    )
  }

  return <StudentExamTake view={result.view} />
}
