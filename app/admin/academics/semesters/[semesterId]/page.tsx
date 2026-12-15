import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound } from "next/navigation"

import { AdminSemesterDetails } from "@/components/admin/academic/semester-details"
import { AdminProgramDetailSkeleton } from "@/components/shared/skeletons"
import { getAdminSemesterById } from "@/lib/admin/academic"
import { getSemesterOverview } from "@/lib/admin/semester-overview"

type Props = { params: Promise<{ semesterId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { semesterId } = await params
  const result = await getAdminSemesterById(semesterId)
  if (!result.ok || !("semester" in result)) return { title: "Not found" }
  return { title: result.semester.name }
}

async function Loader({ semesterId }: { semesterId: string }) {
  const [result, overview] = await Promise.all([getAdminSemesterById(semesterId), getSemesterOverview(semesterId)])
  if (!result.ok) {
    if ("notFound" in result && result.notFound) notFound()
    notFound()
  }
  return (
    <AdminSemesterDetails
      semester={result.semester}
      years={result.years}
      semesters={result.semesters}
      overview={overview}
    />
  )
}

export default async function Page({ params }: Props) {
  const { semesterId } = await params
  return (
    <Suspense fallback={<AdminProgramDetailSkeleton />}>
      <Loader semesterId={semesterId} />
    </Suspense>
  )
}
