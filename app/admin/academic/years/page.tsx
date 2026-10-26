import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminAcademicYears } from "@/components/admin/academic/academic-years-list"
import { AdminManagedListSkeleton } from "@/components/shared/skeletons"
import { listAdminAcademicYears } from "@/lib/admin/academic"

export const metadata: Metadata = { title: "Academic Years" }

async function AdminAcademicYearsLoader() {
  const result = await listAdminAcademicYears()
  if (!result.ok) {
    return (
      <AdminAcademicYears years={[]} programs={[]} loadError={result.message} />
    )
  }
  return <AdminAcademicYears years={result.years} programs={result.programs} />
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="academic-years" />}>
      <AdminAcademicYearsLoader />
    </Suspense>
  )
}
