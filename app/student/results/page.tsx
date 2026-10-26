import type { Metadata } from "next"
import { Suspense } from "react"

import { StudentResults } from "@/components/student/results"
import { PortalContentSkeleton } from "@/components/shared/skeletons"
import { listStudentPublishedExamResults } from "@/lib/student/exam-results"

export const metadata: Metadata = { title: "Results" }

async function StudentResultsLoader() {
  const result = await listStudentPublishedExamResults()
  if (!result.ok) {
    return <StudentResults results={[]} loadError={result.message} />
  }
  return <StudentResults results={result.results} />
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <PortalContentSkeleton
          title="Results"
          description="Loading your published exam results…"
        />
      }
    >
      <StudentResultsLoader />
    </Suspense>
  )
}
