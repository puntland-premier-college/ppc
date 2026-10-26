import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound } from "next/navigation"

import { AdminAcademicYearDetails } from "@/components/admin/academic/academic-year-details"
import { AdminProgramDetailSkeleton } from "@/components/shared/skeletons"
import { getAdminAcademicYearById } from "@/lib/admin/academic"

type Props = { params: Promise<{ yearId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { yearId } = await params
  const result = await getAdminAcademicYearById(yearId)
  if (!result.ok || !("year" in result)) return { title: "Not found" }
  return { title: result.year.name }
}

async function Loader({ yearId }: { yearId: string }) {
  const result = await getAdminAcademicYearById(yearId)
  if (!result.ok) {
    if ("notFound" in result && result.notFound) notFound()
    notFound()
  }
  return (
    <AdminAcademicYearDetails
      year={result.year}
      semesters={result.semesters}
      programs={result.programs}
    />
  )
}

export default async function Page({ params }: Props) {
  const { yearId } = await params
  return (
    <Suspense fallback={<AdminProgramDetailSkeleton />}>
      <Loader yearId={yearId} />
    </Suspense>
  )
}
