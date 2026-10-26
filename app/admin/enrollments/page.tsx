import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminEnrollments } from "@/components/admin/enrollments/enrollments-list"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import {
  EMPTY_ENROLLMENT_FORM_OPTIONS,
  listAdminEnrollments,
  loadEnrollmentFormOptions,
} from "@/lib/admin/enrollments"

export const metadata: Metadata = { title: "Enrollment" }

async function AdminEnrollmentsLoader() {
  const [enrollmentsResult, optionsResult] = await Promise.all([
    listAdminEnrollments(),
    loadEnrollmentFormOptions(),
  ])

  const options = optionsResult.ok
    ? optionsResult.options
    : EMPTY_ENROLLMENT_FORM_OPTIONS

  if (!enrollmentsResult.ok) {
    return (
      <AdminEnrollments
        enrollments={[]}
        options={options}
        loadError={enrollmentsResult.message}
      />
    )
  }

  return (
    <AdminEnrollments
      enrollments={enrollmentsResult.enrollments}
      options={options}
    />
  )
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="enrollments" />}>
      <AdminEnrollmentsLoader />
    </Suspense>
  )
}
