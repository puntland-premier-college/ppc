import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminExamDetails } from '@/components/admin/exams/exam-details'
import { getExam, exams } from '@/data/assessments'

type Props = { params: Promise<{ examId: string }> }

export function generateStaticParams() {
  return exams.map((item) => ({ examId: item.id }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { examId } = await params
  const exam = getExam(examId)
  return { title: exam ? exam.title : 'Not found' }
}

export default async function Page({ params }: Props) {
  const { examId } = await params
  const exam = getExam(examId)
  if (!exam) notFound()
  return <AdminExamDetails exam={exam} />
}
