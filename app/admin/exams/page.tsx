import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminExams } from "@/components/admin/exams/exams-results"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import {
  EMPTY_EXAM_FORM_OPTIONS,
  EMPTY_RESULT_STATS,
  listAdminExams,
  loadExamFormOptions,
} from "@/lib/admin/exams"

export const metadata: Metadata = { title: "Exams & Results" }

async function AdminExamsLoader() {
  const [examsResult, optionsResult] = await Promise.all([
    listAdminExams(),
    loadExamFormOptions(),
  ])

  const options = optionsResult.ok
    ? optionsResult.options
    : EMPTY_EXAM_FORM_OPTIONS

  if (!examsResult.ok) {
    return (
      <AdminExams
        exams={[]}
        options={options}
        resultStats={EMPTY_RESULT_STATS}
        loadError={examsResult.message}
      />
    )
  }

  return (
    <AdminExams
      exams={examsResult.exams}
      options={options}
      resultStats={examsResult.resultStats}
    />
  )
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="exams" />}>
      <AdminExamsLoader />
    </Suspense>
  )
}
