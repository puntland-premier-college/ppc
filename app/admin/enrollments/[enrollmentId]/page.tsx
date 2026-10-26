import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound } from "next/navigation"

import { AdminEnrollmentDetails } from "@/components/admin/enrollments/enrollment-details"
import { AdminEnrollmentDetailSkeleton } from "@/components/shared/skeletons"
import {
  EMPTY_ENROLLMENT_FORM_OPTIONS,
  getAdminEnrollmentDetail,
  loadEnrollmentFormOptions,
} from "@/lib/admin/enrollments"

type Props = { params: Promise<{ enrollmentId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { enrollmentId } = await params
  const result = await getAdminEnrollmentDetail(enrollmentId)
  if (!result.ok || !("enrollment" in result)) {
    return { title: "Not found" }
  }
  return {
    title:
      result.enrollment.studentName ||
      result.enrollment.studentId ||
      "Enrollment",
  }
}

async function AdminEnrollmentDetailsLoader({
  enrollmentId,
}: {
  enrollmentId: string
}) {
  const [detailResult, optionsResult] = await Promise.all([
    getAdminEnrollmentDetail(enrollmentId),
    loadEnrollmentFormOptions(),
  ])

  if (!detailResult.ok) {
    if ("notFound" in detailResult && detailResult.notFound) notFound()
    notFound()
  }

  const options = optionsResult.ok
    ? optionsResult.options
    : EMPTY_ENROLLMENT_FORM_OPTIONS

  return (
    <AdminEnrollmentDetails
      enrollment={detailResult.enrollment}
      history={detailResult.history}
      courses={detailResult.courses}
      options={options}
    />
  )
}

export default async function Page({ params }: Props) {
  const { enrollmentId } = await params
  return (
    <Suspense fallback={<AdminEnrollmentDetailSkeleton />}>
      <AdminEnrollmentDetailsLoader enrollmentId={enrollmentId} />
    </Suspense>
  )
}
