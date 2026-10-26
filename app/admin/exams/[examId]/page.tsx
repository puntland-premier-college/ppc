import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound } from "next/navigation"

import { AdminExamDetails } from "@/components/admin/exams/exam-details"
import { AdminExamDetailSkeleton } from "@/components/shared/skeletons"
import {
  EMPTY_EXAM_FORM_OPTIONS,
  getAdminExamDetail,
  loadExamFormOptions,
} from "@/lib/admin/exams"

type Props = { params: Promise<{ examId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { examId } = await params
  const result = await getAdminExamDetail(examId)
  if (!result.ok || !("exam" in result)) {
    return { title: "Not found" }
  }
  return { title: result.exam.title }
}

async function AdminExamDetailsLoader({ examId }: { examId: string }) {
  const [detailResult, optionsResult] = await Promise.all([
    getAdminExamDetail(examId),
    loadExamFormOptions(),
  ])

  if (!detailResult.ok) {
    if ("notFound" in detailResult && detailResult.notFound) notFound()
    notFound()
  }

  const options = optionsResult.ok
    ? optionsResult.options
    : EMPTY_EXAM_FORM_OPTIONS

  return (
    <AdminExamDetails
      exam={detailResult.exam}
      results={detailResult.results}
      eligibleStudents={detailResult.eligibleStudents}
      options={options}
    />
  )
}

export default async function Page({ params }: Props) {
  const { examId } = await params
  return (
    <Suspense fallback={<AdminExamDetailSkeleton />}>
      <AdminExamDetailsLoader examId={examId} />
    </Suspense>
  )
}
